import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import { serverCache } from '../../lib/cache';
import { getPool, query } from '../../lib/db';
import { getFixedWorkoutXp } from '../../../../shared/constants';
import {
  buildMemberStatsForUsers,
  type LeaderboardUserRow,
} from '../leaderboard/leaderboard.service';

export async function reconcileDepartedSquads(
  client: PoolClient,
  departed: Array<{ squad_id: string; role: string }>
): Promise<void> {
  // Process in deterministic squad_id order to prevent AB/BA lock deadlocks
  const sorted = [...departed].sort((a, b) =>
    a.squad_id.localeCompare(b.squad_id)
  );
  for (const row of sorted) {
    const delEmpty = await client.query(
      `DELETE FROM squads
       WHERE id = $1
         AND NOT EXISTS (SELECT 1 FROM squad_members WHERE squad_id = $1)`,
      [row.squad_id]
    );
    if ((delEmpty.rowCount ?? 0) === 0 && row.role === 'owner') {
      // Promote oldest remaining member so squads never become permanently ownerless
      await client.query(
        `UPDATE squad_members
         SET role = 'owner'
         WHERE squad_id = $1
           AND user_id = (
             SELECT user_id FROM squad_members
             WHERE squad_id = $1
             ORDER BY joined_at ASC
             LIMIT 1
           )`,
        [row.squad_id]
      );
    }
  }
}

export async function buildSquadFriends(currentUserId: string) {
  const sqRes = await query<{ id: string; name: string; invite_code: string }>(
    `SELECT s.id, s.name, s.invite_code
     FROM squads s
     JOIN squad_members sm ON sm.squad_id = s.id
     WHERE sm.user_id = $1
     LIMIT 1`,
    [currentUserId]
  );
  const squad = sqRes.rows[0] || null;
  if (!squad) return { squad: null, friends: [] };

  const membersRes = await query<LeaderboardUserRow>(
    `SELECT u.id, u.display_name, u.handle, u.avatar_key
     FROM users u
     JOIN squad_members sm ON sm.user_id = u.id
     WHERE sm.squad_id = $1
     ORDER BY sm.joined_at ASC
     LIMIT 4`,
    [squad.id]
  );

  const allSquadMembers = await buildMemberStatsForUsers(
    membersRes.rows,
    currentUserId,
    ({ lastWorkout, totalXp }) =>
      lastWorkout
        ? `Logged "${lastWorkout.title}" (+${getFixedWorkoutXp(lastWorkout.intensity)} XP)`
        : totalXp !== 0
          ? `Active in ${squad.name}`
          : 'Ready to start logging'
  );

  const friends = allSquadMembers.filter((m) => !m.isCurrentUser);

  return {
    squad: {
      id: squad.id,
      name: squad.name,
      inviteCode: squad.invite_code,
    },
    friends,
  };
}

export async function joinSquadByInvite(userId: string, inviteCode: string) {
  const client = await getPool().connect();
  let alreadyJoined = false;
  try {
    await client.query('BEGIN');
    // Read target + current squad IDs first, then lock all affected squads in sorted ID order
    const targetLookup = await client.query<{
      id: string;
      name: string;
      invite_code: string;
    }>('SELECT id, name, invite_code FROM squads WHERE invite_code = $1', [
      inviteCode,
    ]);
    const targetSquad = targetLookup.rows[0];
    if (!targetSquad) {
      await client.query('ROLLBACK');
      return { status: 404 as const, error: 'Squad invite code not found.' };
    }

    const currentLookup = await client.query<{ squad_id: string }>(
      'SELECT squad_id FROM squad_members WHERE user_id = $1',
      [userId]
    );
    const squadIdsToLock = Array.from(
      new Set([
        targetSquad.id,
        ...currentLookup.rows.map((r) => r.squad_id),
      ])
    ).sort();

    await client.query(
      `SELECT id FROM squads WHERE id = ANY($1::uuid[]) ORDER BY id ASC FOR UPDATE`,
      [squadIdsToLock]
    );

    const lockedTarget = await client.query<{ id: string }>(
      'SELECT id FROM squads WHERE id = $1 AND invite_code = $2',
      [targetSquad.id, inviteCode]
    );
    if (!lockedTarget.rows[0]) {
      await client.query('ROLLBACK');
      return { status: 404 as const, error: 'Squad invite code not found.' };
    }

    const alreadyMember = await client.query<{ ok: number }>(
      'SELECT 1 AS ok FROM squad_members WHERE squad_id = $1 AND user_id = $2',
      [targetSquad.id, userId]
    );
    if (alreadyMember.rows.length > 0) {
      await client.query('COMMIT');
      alreadyJoined = true;
    } else {
      const countRes = await client.query<{ cnt: number }>(
        'SELECT COUNT(*)::int AS cnt FROM squad_members WHERE squad_id = $1',
        [targetSquad.id]
      );
      if (countRes.rows[0].cnt >= 4) {
        await client.query('ROLLBACK');
        return { status: 409 as const, error: 'Squad already has 4 members.' };
      }

      const departed = await client.query<{ squad_id: string; role: string }>(
        'DELETE FROM squad_members WHERE user_id = $1 RETURNING squad_id, role',
        [userId]
      );
      await reconcileDepartedSquads(client, departed.rows);

      await client.query(
        `INSERT INTO squad_members (squad_id, user_id, role)
         VALUES ($1, $2, 'member')`,
        [targetSquad.id, userId]
      );
      await client.query('COMMIT');
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const squadData = await buildSquadFriends(userId);
  if (!alreadyJoined) {
    serverCache.invalidatePrefix('leaderboard:');
  }
  return { status: 200 as const, data: squadData };
}

export async function createNewSquad(userId: string, name: string) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    let createdSquadId: string | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
      const ins = await client.query<{ id: string }>(
        `INSERT INTO squads (name, invite_code, created_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (invite_code) DO NOTHING
         RETURNING id`,
        [name, inviteCode, userId]
      );
      if (ins.rows[0]?.id) {
        createdSquadId = ins.rows[0].id;
        break;
      }
    }
    if (!createdSquadId) {
      await client.query('ROLLBACK');
      return {
        status: 500 as const,
        error: 'Could not allocate squad invite code.',
      };
    }

    const departed = await client.query<{ squad_id: string; role: string }>(
      'DELETE FROM squad_members WHERE user_id = $1 RETURNING squad_id, role',
      [userId]
    );
    await reconcileDepartedSquads(client, departed.rows);

    await client.query(
      `INSERT INTO squad_members (squad_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [createdSquadId, userId]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const squadData = await buildSquadFriends(userId);
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 as const, data: squadData };
}

export async function leaveCurrentSquad(userId: string) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ squad_id: string; role: string }>(
      'DELETE FROM squad_members WHERE user_id = $1 RETURNING squad_id, role',
      [userId]
    );
    await reconcileDepartedSquads(client, existing.rows);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  serverCache.invalidatePrefix('leaderboard:');
  return buildSquadFriends(userId);
}

export async function rotateSquadInviteCode(userId: string) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const memRes = await client.query<{ squad_id: string; role: string }>(
      `SELECT squad_id, role
       FROM squad_members
       WHERE user_id = $1
       LIMIT 1`,
      [userId]
    );
    const membership = memRes.rows[0];
    if (!membership) {
      await client.query('ROLLBACK');
      return { status: 404 as const, error: 'You are not currently in a squad.' };
    }
    if (membership.role !== 'owner') {
      await client.query('ROLLBACK');
      return {
        status: 403 as const,
        error: 'Only the squad owner can rotate the invite code.',
      };
    }

    let rotated = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const nextCode = crypto.randomBytes(4).toString('hex').toUpperCase();
      try {
        const upd = await client.query(
          `UPDATE squads SET invite_code = $1 WHERE id = $2`,
          [nextCode, membership.squad_id]
        );
        if ((upd.rowCount ?? 0) > 0) {
          rotated = true;
          break;
        }
      } catch (err) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === '23505') continue;
        throw err;
      }
    }

    if (!rotated) {
      await client.query('ROLLBACK');
      return {
        status: 500 as const,
        error: 'Could not generate a unique invite code.',
      };
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  const squadData = await buildSquadFriends(userId);
  return { status: 200 as const, data: squadData };
}
