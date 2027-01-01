import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  addDaysToKey,
  dateFromKey,
  toDateKeyInTimeZone,
} from '../../../../shared/dateUtils';
import { serverCache } from '../../lib/cache';
import { getPool, query } from '../../lib/db';
import { getUserTimeZone } from '../../lib/repoHelpers';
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
     ORDER BY sm.joined_at ASC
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
    // Serialize membership changes per user so concurrent joins can't create multi-squad rows
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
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
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    let createdSquadId: string | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const inviteCode = crypto.randomBytes(6).toString('hex').toUpperCase();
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

    const oldSquads = await client.query<{ squad_id: string }>(
      'SELECT squad_id FROM squad_members WHERE user_id = $1 ORDER BY squad_id ASC',
      [userId]
    );
    if (oldSquads.rows.length > 0) {
      await client.query(
        'SELECT id FROM squads WHERE id = ANY($1::uuid[]) ORDER BY id ASC FOR UPDATE',
        [oldSquads.rows.map((r) => r.squad_id)]
      );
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
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const oldSquads = await client.query<{ squad_id: string }>(
      'SELECT squad_id FROM squad_members WHERE user_id = $1 ORDER BY squad_id ASC',
      [userId]
    );
    if (oldSquads.rows.length > 0) {
      await client.query(
        'SELECT id FROM squads WHERE id = ANY($1::uuid[]) ORDER BY id ASC FOR UPDATE',
        [oldSquads.rows.map((r) => r.squad_id)]
      );
    }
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
       LIMIT 1
       FOR UPDATE`,
      [userId]
    );
    const membership = memRes.rows[0];
    if (!membership) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 404 as const, error: 'You are not currently in a squad.' };
    }
    if (membership.role !== 'owner') {
      await client.query('ROLLBACK').catch(() => {});
      return {
        status: 403 as const,
        error: 'Only the squad owner can rotate the invite code.',
      };
    }

    let rotated = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const nextCode = crypto.randomBytes(6).toString('hex').toUpperCase();
      // Single atomic update avoids aborting the Postgres transaction (25P02) on collision
      const upd = await client.query(
        `UPDATE squads
         SET invite_code = $1
         WHERE id = $2
           AND NOT EXISTS (SELECT 1 FROM squads WHERE invite_code = $1)
         RETURNING id`,
        [nextCode, membership.squad_id]
      );
      if ((upd.rowCount ?? 0) > 0) {
        rotated = true;
        break;
      }
    }

    if (!rotated) {
      await client.query('ROLLBACK').catch(() => {});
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

function currentWeekStartKey(timeZone?: string | null): string {
  const todayKey = toDateKeyInTimeZone(new Date(), timeZone ?? 'UTC');
  const dt = dateFromKey(todayKey);
  const day = dt.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysToKey(todayKey, diff);
}

export async function listSquadQuestsAndActivity(userId: string) {
  const sqRes = await query<{ id: string }>(
    `SELECT squad_id AS id FROM squad_members WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  const squadId = sqRes.rows[0]?.id;
  if (!squadId) return { quests: [], activity: [] };

  const memberIdsRes = await query<{ user_id: string; display_name: string; handle: string }>(
    `SELECT u.id AS user_id, u.display_name, u.handle
     FROM squad_members sm
     JOIN users u ON u.id = sm.user_id
     WHERE sm.squad_id = $1`,
    [squadId]
  );
  const memberIds = memberIdsRes.rows.map((r) => r.user_id);
  const memberMap = new Map(memberIdsRes.rows.map((r) => [r.user_id, r]));
  const userTz = await getUserTimeZone(userId);
  const weekStart = currentWeekStartKey(userTz);

  const [questRes, woRes, habLogRes, nudgeRes] = await Promise.all([
    query<{
      id: string;
      squad_id: string;
      title: string;
      metric_type: 'habit_rate' | 'workout_count' | 'xp_total' | 'active_days';
      target_value: number;
      week_start: string;
      created_by: string | null;
    }>(
      `SELECT id, squad_id, title, metric_type, target_value,
              TO_CHAR(week_start, 'YYYY-MM-DD') AS week_start, created_by
       FROM squad_quests
       WHERE squad_id = $1
       ORDER BY created_at DESC
       LIMIT 12`,
      [squadId]
    ),
    query<{ id: string; user_id: string; title: string; dt: string; created_at: string }>(
      `SELECT id, user_id, title, TO_CHAR(date_iso, 'YYYY-MM-DD') AS dt, created_at
       FROM workouts
       WHERE user_id = ANY($1::uuid[])
       ORDER BY created_at DESC
       LIMIT 12`,
      [memberIds]
    ),
    query<{ user_id: string; dt: string; cnt: number }>(
      `SELECT user_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt, COUNT(*)::int AS cnt
       FROM habit_logs
       WHERE user_id = ANY($1::uuid[]) AND completed_date >= $2::date
       GROUP BY user_id, completed_date
       ORDER BY completed_date DESC
       LIMIT 60`,
      [memberIds, weekStart]
    ),
    query<{ id: string; from_user_id: string; to_user_id: string; created_at: string }>(
      `SELECT id, from_user_id, to_user_id, created_at
       FROM squad_nudges
       WHERE from_user_id = ANY($1::uuid[]) AND to_user_id = ANY($1::uuid[])
       ORDER BY created_at DESC
       LIMIT 8`,
      [memberIds]
    ),
  ]);

  const members = await buildMemberStatsForUsers(
    memberIdsRes.rows.map((r) => ({
      id: r.user_id,
      display_name: r.display_name,
      handle: r.handle,
      avatar_key: null,
    })),
    userId,
    () => ''
  );

  const avgHabitRate =
    members.length > 0
      ? Math.round(
          members.reduce((s, m) => s + m.habitRatePct, 0) / members.length
        )
      : 0;
  const totalWorkouts = members.reduce((s, m) => s + m.workoutsThisWeek, 0);
  const totalWeeklyXp = members.reduce((s, m) => s + Math.max(0, m.weeklyXp), 0);
  const activeDaysSet = new Set(habLogRes.rows.map((r) => `${r.user_id}:${r.dt}`));

  const quests = questRes.rows.map((q) => {
    let currentValue = 0;
    if (q.metric_type === 'habit_rate') currentValue = avgHabitRate;
    else if (q.metric_type === 'workout_count') currentValue = totalWorkouts;
    else if (q.metric_type === 'xp_total') currentValue = totalWeeklyXp;
    else if (q.metric_type === 'active_days') currentValue = activeDaysSet.size;
    return {
      id: q.id,
      squadId: q.squad_id,
      title: q.title,
      metricType: q.metric_type,
      targetValue: q.target_value,
      currentValue,
      weekStart: q.week_start,
      createdBy: q.created_by,
    };
  });

  const activity: Array<{
    id: string;
    userId: string;
    userName: string;
    handle: string;
    kind: 'workout' | 'habit' | 'nudge' | 'quest';
    summary: string;
    createdAt: string;
  }> = [];

  for (const w of woRes.rows) {
    const u = memberMap.get(w.user_id);
    if (!u) continue;
    activity.push({
      id: `act-wo-${w.id}`,
      userId: w.user_id,
      userName: u.display_name,
      handle: u.handle,
      kind: 'workout',
      summary: `Logged "${w.title}"`,
      createdAt: w.created_at,
    });
  }
  for (const h of habLogRes.rows.slice(0, 6)) {
    const u = memberMap.get(h.user_id);
    if (!u) continue;
    activity.push({
      id: `act-hab-${h.user_id}-${h.dt}`,
      userId: h.user_id,
      userName: u.display_name,
      handle: u.handle,
      kind: 'habit',
      summary: `Checked ${h.cnt} ${h.cnt === 1 ? 'habit' : 'habits'} on ${h.dt}`,
      createdAt: `${h.dt}T12:00:00.000Z`,
    });
  }
  for (const n of nudgeRes.rows) {
    const from = memberMap.get(n.from_user_id);
    const to = memberMap.get(n.to_user_id);
    if (!from || !to) continue;
    activity.push({
      id: `act-ndg-${n.id}`,
      userId: n.from_user_id,
      userName: from.display_name,
      handle: from.handle,
      kind: 'nudge',
      summary: `Nudged ${to.display_name}`,
      createdAt: n.created_at,
    });
  }

  activity.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return { quests, activity: activity.slice(0, 12) };
}

export async function createSquadQuest(
  userId: string,
  input: {
    id: string;
    title: string;
    metricType: 'habit_rate' | 'workout_count' | 'xp_total' | 'active_days';
    targetValue: number;
  }
) {
  const sqRes = await query<{ squad_id: string }>(
    `SELECT squad_id FROM squad_members WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  const squadId = sqRes.rows[0]?.squad_id;
  if (!squadId) {
    return { status: 400 as const, error: 'Join or create a squad first.' };
  }
  const userTz = await getUserTimeZone(userId);
  const weekStart = currentWeekStartKey(userTz);
  const existing = await query<{ squad_id: string }>(
    `SELECT squad_id FROM squad_quests WHERE id = $1 LIMIT 1`,
    [input.id]
  );
  if (existing.rows[0] && existing.rows[0].squad_id !== squadId) {
    return { status: 409 as const, error: 'Resource identifier conflict.' };
  }
  const ins = await query<{ id: string }>(
    `INSERT INTO squad_quests (id, squad_id, title, metric_type, target_value, week_start, created_by)
     VALUES ($1, $2, $3, $4, $5, $6::date, $7)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [input.id, squadId, input.title, input.metricType, input.targetValue, weekStart, userId]
  );
  const isReplay = (ins.rowCount ?? 0) === 0;
  if (isReplay) {
    const ownerCheck = await query<{ squad_id: string }>(
      `SELECT squad_id FROM squad_quests WHERE id = $1 LIMIT 1`,
      [input.id]
    );
    if (ownerCheck.rows[0]?.squad_id !== squadId) {
      return { status: 409 as const, error: 'Resource identifier conflict.' };
    }
  }
  return {
    status: (isReplay ? 200 : 201) as 200 | 201,
    data: await listSquadQuestsAndActivity(userId),
  };
}

export async function deleteSquadQuest(
  userId: string,
  questId: string
): Promise<{ status: 200 } | { status: 403 | 404; error: string }> {
  const existing = await query<{ squad_id: string; created_by: string | null }>(
    `SELECT squad_id, created_by FROM squad_quests WHERE id = $1 LIMIT 1`,
    [questId]
  );
  const quest = existing.rows[0];
  if (!quest) {
    return { status: 404, error: 'Quest not found.' };
  }
  const mem = await query<{ role: string }>(
    `SELECT role FROM squad_members WHERE squad_id = $1 AND user_id = $2 LIMIT 1`,
    [quest.squad_id, userId]
  );
  const member = mem.rows[0];
  if (!member || (quest.created_by !== userId && member.role !== 'owner')) {
    return { status: 403, error: 'Only the quest creator or squad owner can delete this quest.' };
  }
  await query('DELETE FROM squad_quests WHERE id = $1 AND squad_id = $2', [
    questId,
    quest.squad_id,
  ]);
  return { status: 200 };
}
