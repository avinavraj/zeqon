import crypto from 'node:crypto';
import { serverCache } from '../lib/cache';
import { getPool, query } from '../lib/db';
import { getFixedWorkoutXp } from '../../../shared/constants';
import {
  buildMemberStatsForUsers,
  type LeaderboardUserRow,
} from './leaderboardService';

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
  const sqRes = await query<{ id: string; name: string; invite_code: string }>(
    'SELECT id, name, invite_code FROM squads WHERE invite_code = $1',
    [inviteCode]
  );
  const targetSquad = sqRes.rows[0];
  if (!targetSquad) {
    return { status: 404 as const, error: 'Squad invite code not found.' };
  }

  const alreadyMember = await query<{ ok: number }>(
    'SELECT 1 AS ok FROM squad_members WHERE squad_id = $1 AND user_id = $2',
    [targetSquad.id, userId]
  );
  if (alreadyMember.rows.length > 0) {
    const squadData = await buildSquadFriends(userId);
    return { status: 200 as const, data: squadData };
  }

  const countRes = await query<{ cnt: number }>(
    'SELECT COUNT(*)::int AS cnt FROM squad_members WHERE squad_id = $1',
    [targetSquad.id]
  );
  if (countRes.rows[0].cnt >= 4) {
    return { status: 409 as const, error: 'Squad already has 4 members.' };
  }

  await query('DELETE FROM squad_members WHERE user_id = $1', [userId]);
  await query(
    `INSERT INTO squad_members (squad_id, user_id, role)
     VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
    [targetSquad.id, userId]
  );

  const squadData = await buildSquadFriends(userId);
  serverCache.invalidatePrefix('leaderboard:');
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

    await client.query('DELETE FROM squad_members WHERE user_id = $1', [userId]);
    await client.query(
      `INSERT INTO squad_members (squad_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [createdSquadId, userId]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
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
    const existing = await client.query<{ squad_id: string }>(
      'DELETE FROM squad_members WHERE user_id = $1 RETURNING squad_id',
      [userId]
    );
    for (const row of existing.rows) {
      await client.query(
        `DELETE FROM squads
         WHERE id = $1
           AND NOT EXISTS (SELECT 1 FROM squad_members WHERE squad_id = $1)`,
        [row.squad_id]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  serverCache.invalidatePrefix('leaderboard:');
  return buildSquadFriends(userId);
}
