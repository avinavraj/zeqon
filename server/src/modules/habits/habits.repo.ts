import crypto from 'node:crypto';
import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type { habitPatchSchema, habitSchema } from './habits.schema';
import {
  EPOCH_START_KEY,
  FIXED_HABIT_XP,
  FIXED_URGE_SURF_XP,
  MAX_STREAK_SHIELDS_PER_MONTH,
  SHIELD_EARN_STREAK_DAYS,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  dateFromKey,
  getMonthBounds,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
  utcTomorrowDateKey,
} from '../../../../shared/dateUtils';
import { clampEpochDate } from '../leaderboard/leaderboard.service';
import {
  assertIdOwnedOrAvailable,
  getUserTimeZone,
  isEntityOwnedByUser,
  resolveMonthKey,
} from '../../lib/repoHelpers';

export type HabitInput = z.infer<typeof habitSchema>;
export type HabitPatchInput = z.infer<typeof habitPatchSchema>;

export async function createHabitEntity(
  uid: string,
  habit: HabitInput
): Promise<{ status: 200 | 201 } | { status: 400 | 409; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('habits', habit.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }

  const now = new Date();
  const userTz = await getUserTimeZone(uid);
  const todayKey = toDateKeyInTimeZone(now, userTz ?? 'UTC');
  const currentMonth = toMonthKeyInTimeZone(now, userTz ?? 'UTC');
  const maxDate = utcTomorrowDateKey(now);
  const monthKey = resolveMonthKey(habit.monthKey, habit.createdAt, userTz);
  const bounds = getMonthBounds(monthKey);
  const defaultCreated = currentMonth === monthKey ? todayKey : bounds.start;
  const createdDate = clampEpochDate(
    habit.createdAt,
    defaultCreated,
    bounds.end < maxDate ? bounds.end : maxDate
  );

  if (habit.anchorHabitId) {
    if (habit.anchorHabitId === habit.id) {
      return { status: 400, error: 'A habit cannot anchor to itself.' };
    }
    if (!(await isEntityOwnedByUser('habits', habit.anchorHabitId, uid))) {
      return { status: 400, error: 'Referenced anchor habit not found.' };
    }
  }
  if (habit.goalId && !(await isEntityOwnedByUser('goals', habit.goalId, uid))) {
    return { status: 400, error: 'Referenced goal not found.' };
  }

  let lineageId = habit.id;
  if (habit.lineageId && habit.lineageId !== habit.id) {
    const linRes = await query<{ ok: number }>(
      `SELECT 1 AS ok FROM habits WHERE user_id = $1 AND (id = $2 OR lineage_id = $2) LIMIT 1`,
      [uid, habit.lineageId]
    );
    if (linRes.rows.length > 0) {
      lineageId = habit.lineageId;
    }
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const existingRes = await client.query<{ user_id: string }>(
      'SELECT user_id FROM habits WHERE id = $1 LIMIT 1',
      [habit.id]
    );
    if (existingRes.rows.length > 0) {
      await client.query('COMMIT');
      if (existingRes.rows[0].user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
    }
    const countRes = await client.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM habits WHERE user_id = $1 AND month_key = $2',
      [uid, monthKey]
    );
    if ((countRes.rows[0]?.cnt ?? 0) >= 60) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 409, error: 'Maximum habits per month (60) reached.' };
    }

    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO habits (
         id, user_id, title, pillar, xp, target_days_per_week, cue,
         sort_order, created_date, month_key, lineage_id,
         habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         COALESCE((SELECT MIN(sort_order) - 1 FROM habits WHERE user_id = $2 AND month_key = $9), 0),
         $8, $9, $10,
         $11, $12, $13, $14, $15, $16
       )
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        habit.id,
        uid,
        habit.title,
        habit.pillar,
        FIXED_HABIT_XP,
        habit.targetDaysPerWeek,
        habit.cue || null,
        createdDate,
        monthKey,
        lineageId,
        habit.habitType ?? 'build',
        habit.floorVersion || null,
        habit.phase ?? 'anytime',
        habit.anchorHabitId || null,
        habit.goalId || null,
        habit.linkedWorkoutCategory || null,
      ]
    );

    if ((insertRes.rowCount ?? 0) === 0) {
      const existing = await client.query<{ user_id: string }>(
        'SELECT user_id FROM habits WHERE id = $1 LIMIT 1',
        [habit.id]
      );
      await client.query('COMMIT');
      if (existing.rows[0]?.user_id === uid) {
        return { status: 200 };
      }
      return { status: 409, error: 'Resource identifier conflict.' };
    }

    // New habits start with zero completions server-side to prevent instant backdated XP farming;
    // clients record completions via POST /api/habits/:id/toggle-date.
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 201 };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function patchHabitEntity(
  uid: string,
  id: string,
  patch: HabitPatchInput
): Promise<{ status: 200 } | { status: 400 | 404; error: string }> {
  await ensureSchema();
  const res = await query<{
    title: string;
    pillar: string;
    target_days_per_week: number;
    cue: string | null;
    habit_type: string;
    floor_version: string | null;
    phase: string;
    anchor_habit_id: string | null;
    goal_id: string | null;
    linked_workout_category: string | null;
  }>(
    `SELECT title, pillar, target_days_per_week, cue,
            habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
     FROM habits WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, uid]
  );
  const row = res.rows[0];
  if (!row) return { status: 404, error: 'Habit not found.' };

  const normalizeOpt = (val: string | null | undefined, prev: string | null) =>
    val === undefined ? prev : val === null || val === '' ? null : val;

  const nextAnchor = normalizeOpt(patch.anchorHabitId, row.anchor_habit_id);
  const nextGoal = normalizeOpt(patch.goalId, row.goal_id);
  if (patch.anchorHabitId !== undefined && nextAnchor) {
    if (nextAnchor === id) {
      return { status: 400, error: 'A habit cannot anchor to itself.' };
    }
    if (!(await isEntityOwnedByUser('habits', nextAnchor, uid))) {
      return { status: 400, error: 'Referenced anchor habit not found.' };
    }
  }
  if (patch.goalId !== undefined && nextGoal) {
    if (!(await isEntityOwnedByUser('goals', nextGoal, uid))) {
      return { status: 400, error: 'Referenced goal not found.' };
    }
  }

  await query(
    `UPDATE habits
     SET title = $3,
         pillar = $4,
         target_days_per_week = $5,
         cue = $6,
         habit_type = $7,
         floor_version = $8,
         phase = $9,
         anchor_habit_id = $10,
         goal_id = $11,
         linked_workout_category = $12
     WHERE id = $1 AND user_id = $2`,
    [
      id,
      uid,
      patch.title ?? row.title,
      patch.pillar ?? row.pillar,
      patch.targetDaysPerWeek ?? row.target_days_per_week,
      normalizeOpt(patch.cue, row.cue),
      patch.habitType ?? row.habit_type ?? 'build',
      normalizeOpt(patch.floorVersion, row.floor_version),
      patch.phase ?? row.phase ?? 'anytime',
      nextAnchor,
      nextGoal,
      normalizeOpt(patch.linkedWorkoutCategory, row.linked_workout_category),
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 200 };
}

export async function deleteHabitEntity(uid: string, id: string): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE habits SET anchor_habit_id = NULL WHERE user_id = $1 AND anchor_habit_id = $2',
      [uid, id]
    );
    await client.query(
      'UPDATE focus_sessions SET linked_habit_id = NULL WHERE user_id = $1 AND linked_habit_id = $2',
      [uid, id]
    );
    await client.query('DELETE FROM habits WHERE id = $1 AND user_id = $2', [id, uid]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  serverCache.invalidatePrefix('leaderboard:');
}

export async function toggleHabitDateEntity(
  uid: string,
  habitId: string,
  dateKey: string,
  mode: 'complete' | 'miss' | 'floor' | 'shield',
  active: boolean
): Promise<{ status: 200 } | { status: 400 | 404 | 409; error: string }> {
  await ensureSchema();
  const now = new Date();
  const userTz = await getUserTimeZone(uid);
  const todayKey = toDateKeyInTimeZone(now, userTz ?? 'UTC');
  const currentMonth = toMonthKeyInTimeZone(now, userTz ?? 'UTC');
  const habRes = await query<{ created_dt: string; month_key: string }>(
    `SELECT COALESCE(
              TO_CHAR(created_date, 'YYYY-MM-DD'),
              TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
            ) AS created_dt,
            COALESCE(month_key, $3) AS month_key
     FROM habits WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [habitId, uid, currentMonth]
  );
  const row = habRes.rows[0];
  if (!row) return { status: 404, error: 'Habit not found.' };

  const maxDate = utcTomorrowDateKey(now);
  const bounds = getMonthBounds(row.month_key);
  const floor =
    row.created_dt > EPOCH_START_KEY ? row.created_dt : EPOCH_START_KEY;
  if (dateKey < EPOCH_START_KEY || dateKey > maxDate) {
    return { status: 400, error: 'Date outside allowed logging range.' };
  }
  if (dateKey < bounds.start || dateKey > bounds.end) {
    return { status: 400, error: 'Date does not belong to this habit month.' };
  }
  if ((mode === 'miss' || mode === 'shield') && dateKey < floor) {
    return { status: 400, error: 'Cannot mark misses or shields prior to habit creation.' };
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    if (mode === 'complete') {
      if (active) {
        await client.query(
          'DELETE FROM habit_misses WHERE habit_id = $1 AND user_id = $2 AND missed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          'DELETE FROM habit_floor_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          'DELETE FROM habit_shield_logs WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          `INSERT INTO habit_logs (habit_id, user_id, completed_date)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [habitId, uid, dateKey]
        );
      } else {
        await client.query(
          'DELETE FROM habit_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
          [habitId, uid, dateKey]
        );
      }
    } else if (mode === 'floor') {
      if (active) {
        await client.query(
          'DELETE FROM habit_misses WHERE habit_id = $1 AND user_id = $2 AND missed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          'DELETE FROM habit_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          'DELETE FROM habit_shield_logs WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          `INSERT INTO habit_floor_logs (habit_id, user_id, completed_date)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [habitId, uid, dateKey]
        );
      } else {
        await client.query(
          'DELETE FROM habit_floor_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
          [habitId, uid, dateKey]
        );
      }
    } else if (mode === 'shield') {
      if (active) {
        // Serialize concurrent shield activations per user to enforce earned & monthly caps atomically
        await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
        const alreadyShielded = await client.query<{ ok: number }>(
          `SELECT 1 AS ok FROM habit_shield_logs
           WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3::date LIMIT 1`,
          [habitId, uid, dateKey]
        );
        if (alreadyShielded.rows.length > 0) {
          await client.query('COMMIT');
          return { status: 200 };
        }
        const usedRes = await client.query<{ cnt: number }>(
          `SELECT COUNT(*)::int AS cnt
           FROM habit_shield_logs
           WHERE user_id = $1
             AND shield_date >= $2::date
             AND shield_date <= $3::date`,
          [uid, bounds.start, bounds.end]
        );
        const usedCount = usedRes.rows[0]?.cnt ?? 0;
        if (usedCount >= MAX_STREAK_SHIELDS_PER_MONTH) {
          await client.query('ROLLBACK');
          return {
            status: 409,
            error: `Monthly streak shield cap (${MAX_STREAK_SHIELDS_PER_MONTH}) reached.`,
          };
        }
        // Verify user has actually earned enough shields via a lineage streak
        const lineageRows = await client.query<{ lineage_id: string; dt: string }>(
          `SELECT COALESCE(h.lineage_id, h.id) AS lineage_id, TO_CHAR(x.dt, 'YYYY-MM-DD') AS dt
           FROM habits h
           JOIN (
             SELECT habit_id, completed_date AS dt FROM habit_logs WHERE user_id = $1
             UNION
             SELECT habit_id, completed_date AS dt FROM habit_floor_logs WHERE user_id = $1
             UNION
             SELECT habit_id, shield_date AS dt FROM habit_shield_logs WHERE user_id = $1
           ) x ON x.habit_id = h.id
           WHERE h.user_id = $1 AND x.dt <= $2::date`,
          [uid, bounds.end]
        );
        const byLineage = new Map<string, Set<string>>();
        for (const r of lineageRows.rows) {
          let set = byLineage.get(r.lineage_id);
          if (!set) {
            set = new Set<string>();
            byLineage.set(r.lineage_id, set);
          }
          set.add(r.dt);
        }
        const refToday = dateFromKey(todayKey < bounds.end ? todayKey : bounds.end);
        let bestStreak = 0;
        for (const dates of byLineage.values()) {
          const streak = computeStreakFromDates(Array.from(dates), refToday);
          if (streak > bestStreak) bestStreak = streak;
        }
        const earned = Math.min(
          MAX_STREAK_SHIELDS_PER_MONTH,
          Math.floor(bestStreak / SHIELD_EARN_STREAK_DAYS)
        );
        if (usedCount >= earned) {
          await client.query('ROLLBACK');
          return {
            status: 409,
            error: `No earned streak shields available. Build a ${SHIELD_EARN_STREAK_DAYS}-day streak to earn one.`,
          };
        }
        await client.query(
          'DELETE FROM habit_misses WHERE habit_id = $1 AND user_id = $2 AND missed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          'DELETE FROM habit_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          'DELETE FROM habit_floor_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
          [habitId, uid, dateKey]
        );
        await client.query(
          `INSERT INTO habit_shield_logs (habit_id, user_id, shield_date)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [habitId, uid, dateKey]
        );
      } else {
        await client.query(
          'DELETE FROM habit_shield_logs WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3',
          [habitId, uid, dateKey]
        );
      }
    } else if (active) {
      await client.query(
        'DELETE FROM habit_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
        [habitId, uid, dateKey]
      );
      await client.query(
        'DELETE FROM habit_floor_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
        [habitId, uid, dateKey]
      );
      await client.query(
        'DELETE FROM habit_shield_logs WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3',
        [habitId, uid, dateKey]
      );
      await client.query(
        `INSERT INTO habit_misses (habit_id, user_id, missed_date)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [habitId, uid, dateKey]
      );
    } else {
      await client.query(
        'DELETE FROM habit_misses WHERE habit_id = $1 AND user_id = $2 AND missed_date = $3',
        [habitId, uid, dateKey]
      );
    }
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200 };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function logHabitTriggerEntity(
  uid: string,
  habitId: string,
  input: { id: string; dateKey: string; mood: string; cueNote?: string }
): Promise<{ status: 201 | 200 } | { status: 400 | 404 | 409; error: string }> {
  await ensureSchema();
  const now = new Date();
  const maxDate = utcTomorrowDateKey(now);
  if (input.dateKey < EPOCH_START_KEY || input.dateKey > maxDate) {
    return { status: 400, error: 'Date outside allowed logging range.' };
  }
  const userTz = await getUserTimeZone(uid);
  const currentMonth = toMonthKeyInTimeZone(now, userTz ?? 'UTC');
  const hab = await query<{ created_dt: string; month_key: string }>(
    `SELECT COALESCE(
              TO_CHAR(created_date, 'YYYY-MM-DD'),
              TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
            ) AS created_dt,
            COALESCE(month_key, $3) AS month_key
     FROM habits WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [habitId, uid, currentMonth]
  );
  const habRow = hab.rows[0];
  if (!habRow) return { status: 404, error: 'Habit not found.' };
  const trigBounds = getMonthBounds(habRow.month_key);
  const trigFloor =
    habRow.created_dt > EPOCH_START_KEY ? habRow.created_dt : EPOCH_START_KEY;
  if (
    input.dateKey < trigBounds.start ||
    input.dateKey > trigBounds.end ||
    input.dateKey < trigFloor
  ) {
    return { status: 400, error: 'Date outside this habit month or before creation.' };
  }
  if (!(await assertIdOwnedOrAvailable('habit_triggers', input.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }
  const ins = await query<{ id: string }>(
    `INSERT INTO habit_triggers (id, habit_id, user_id, date_key, mood, cue_note)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [input.id, habitId, uid, input.dateKey, input.mood, input.cueNote || null]
  );
  if ((ins.rowCount ?? 0) === 0) {
    const owner = await query<{ user_id: string }>(
      'SELECT user_id FROM habit_triggers WHERE id = $1 LIMIT 1',
      [input.id]
    );
    if (owner.rows[0]?.user_id !== uid) {
      return { status: 409, error: 'Resource identifier conflict.' };
    }
    return { status: 200 };
  }
  return { status: 201 };
}

const MAX_URGE_SURFS_PER_DAY = 10;

export async function logUrgeSurfEntity(
  uid: string,
  habitId: string,
  input: { id: string; dateKey: string; durationSec: number }
): Promise<{ status: 201 | 200; xpEarned: number } | { status: 400 | 404 | 409 | 429; error: string }> {
  await ensureSchema();
  const now = new Date();
  const maxDate = utcTomorrowDateKey(now);
  if (input.dateKey < EPOCH_START_KEY || input.dateKey > maxDate) {
    return { status: 400, error: 'Date outside allowed logging range.' };
  }
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    const userTz = await getUserTimeZone(uid, client);
    const currentMonth = toMonthKeyInTimeZone(now, userTz ?? 'UTC');
    const hab = await client.query<{ created_dt: string; month_key: string }>(
      `SELECT COALESCE(
                TO_CHAR(created_date, 'YYYY-MM-DD'),
                TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
              ) AS created_dt,
              COALESCE(month_key, $3) AS month_key
       FROM habits WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [habitId, uid, currentMonth]
    );
    const habRow = hab.rows[0];
    if (!habRow) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 404, error: 'Habit not found.' };
    }
    const surfBounds = getMonthBounds(habRow.month_key);
    const surfFloor =
      habRow.created_dt > EPOCH_START_KEY ? habRow.created_dt : EPOCH_START_KEY;
    if (
      input.dateKey < surfBounds.start ||
      input.dateKey > surfBounds.end ||
      input.dateKey < surfFloor
    ) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 400, error: 'Date outside this habit month or before creation.' };
    }

    // Check idempotent retry BEFORE enforcing daily cap
    const existing = await client.query<{ user_id: string; xp_earned: number }>(
      'SELECT user_id, xp_earned FROM urge_surfs WHERE id = $1 LIMIT 1',
      [input.id]
    );
    if (existing.rows.length > 0) {
      await client.query('COMMIT');
      if (existing.rows[0].user_id !== uid) {
        return { status: 409, error: 'Resource identifier conflict.' };
      }
      return { status: 200, xpEarned: existing.rows[0].xp_earned ?? FIXED_URGE_SURF_XP };
    }

    const dayCount = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM urge_surfs WHERE user_id = $1 AND date_key = $2`,
      [uid, input.dateKey]
    );
    if ((dayCount.rows[0]?.cnt ?? 0) >= MAX_URGE_SURFS_PER_DAY) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 429, error: 'Daily urge surf logging limit reached.' };
    }

    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO urge_surfs (id, habit_id, user_id, duration_sec, date_key, xp_earned)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        input.id,
        habitId,
        uid,
        input.durationSec,
        input.dateKey,
        FIXED_URGE_SURF_XP,
      ]
    );
    if ((insertRes.rowCount ?? 0) === 0) {
      const owner = await client.query<{ user_id: string; xp_earned: number }>(
        'SELECT user_id, xp_earned FROM urge_surfs WHERE id = $1 LIMIT 1',
        [input.id]
      );
      await client.query('COMMIT');
      if (owner.rows[0]?.user_id !== uid) {
        return { status: 409, error: 'Resource identifier conflict.' };
      }
      return { status: 200, xpEarned: owner.rows[0].xp_earned ?? FIXED_URGE_SURF_XP };
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  serverCache.invalidatePrefix('leaderboard:');
  return {
    status: 201,
    xpEarned: FIXED_URGE_SURF_XP,
  };
}

export async function checkAllHabitsDateEntity(
  uid: string,
  dateKey: string,
  monthKey?: string
): Promise<{ status: 200 } | { status: 400; error: string }> {
  await ensureSchema();
  const now = new Date();
  const maxDate = utcTomorrowDateKey(now);
  if (dateKey < EPOCH_START_KEY || dateKey > maxDate) {
    return { status: 400, error: 'Date outside allowed logging range.' };
  }
  const userTz = await getUserTimeZone(uid);
  const targetMonth = resolveMonthKey(monthKey, dateKey, userTz);
  const bounds = getMonthBounds(targetMonth);
  if (dateKey < bounds.start || dateKey > bounds.end) {
    return { status: 400, error: 'Date does not belong to the target month.' };
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `DELETE FROM habit_misses hm
       USING habits h
       WHERE hm.habit_id = h.id
         AND hm.user_id = $1
         AND h.user_id = $1
         AND hm.missed_date = $2
         AND h.month_key = $3`,
      [uid, dateKey, targetMonth]
    );
    await client.query(
      `DELETE FROM habit_floor_logs hf
       USING habits h
       WHERE hf.habit_id = h.id
         AND hf.user_id = $1
         AND h.user_id = $1
         AND hf.completed_date = $2
         AND h.month_key = $3`,
      [uid, dateKey, targetMonth]
    );
    await client.query(
      `DELETE FROM habit_shield_logs hs
       USING habits h
       WHERE hs.habit_id = h.id
         AND hs.user_id = $1
         AND h.user_id = $1
         AND hs.shield_date = $2
         AND h.month_key = $3`,
      [uid, dateKey, targetMonth]
    );
    await client.query(
      `INSERT INTO habit_logs (habit_id, user_id, completed_date)
       SELECT id, $1, $2::date
       FROM habits
       WHERE user_id = $1 AND month_key = $3
         AND (created_date IS NULL OR $2::date >= created_date)
       ON CONFLICT DO NOTHING`,
      [uid, dateKey, targetMonth]
    );
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200 };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function copyHabitsMonthEntity(
  uid: string,
  fromMonth: string,
  toMonth: string,
  items?: Array<{ sourceId: string; newId: string }>
): Promise<{ status: 200; copiedCount: number } | { status: 400; error: string }> {
  await ensureSchema();
  if (fromMonth === toMonth) {
    return { status: 400, error: 'Source and target months must differ.' };
  }
  const now = new Date();
  const userTz = await getUserTimeZone(uid);
  const todayKey = toDateKeyInTimeZone(now, userTz ?? 'UTC');
  const currentMonth = toMonthKeyInTimeZone(now, userTz ?? 'UTC');
  const targetMonth = resolveMonthKey(toMonth, undefined, userTz);
  const bounds = getMonthBounds(targetMonth);
  const createdDate = currentMonth === targetMonth ? todayKey : bounds.start;
  const clampedCreated =
    createdDate < EPOCH_START_KEY ? EPOCH_START_KEY : createdDate;

  const idMap = new Map<string, string>();
  for (const pair of items ?? []) {
    idMap.set(pair.sourceId, pair.newId);
  }

  const client = await getPool().connect();
  let copiedCount = 0;
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const sourceRes = await client.query<{
      id: string;
      title: string;
      pillar: string;
      target_days_per_week: number;
      cue: string | null;
      sort_order: number;
      lineage_id: string | null;
      habit_type: string;
      floor_version: string | null;
      phase: string;
      linked_workout_category: string | null;
    }>(
      `SELECT id, title, pillar, target_days_per_week, cue, sort_order, lineage_id,
              habit_type, floor_version, phase, linked_workout_category
       FROM habits
       WHERE user_id = $1 AND month_key = $2
       ORDER BY sort_order ASC, created_at DESC`,
      [uid, fromMonth]
    );

    if (sourceRes.rows.length === 0) {
      await client.query('COMMIT');
      return { status: 200, copiedCount: 0 };
    }

    const existingLinRes = await client.query<{ lineage_id: string }>(
      `SELECT COALESCE(lineage_id, id) AS lineage_id
       FROM habits WHERE user_id = $1 AND month_key = $2`,
      [uid, targetMonth]
    );
    const existingLineages = new Set(existingLinRes.rows.map((r) => r.lineage_id));

    for (const src of sourceRes.rows) {
      const lineageId = src.lineage_id || src.id;
      if (existingLineages.has(lineageId)) continue;
      const newId = idMap.get(src.id) || `hab-${crypto.randomUUID()}`;
      const inserted = await client.query(
        `INSERT INTO habits (
           id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order,
           created_date, month_key, lineage_id, habit_type, floor_version, phase, linked_workout_category
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (id) DO NOTHING`,
        [
          newId,
          uid,
          src.title,
          src.pillar,
          FIXED_HABIT_XP,
          src.target_days_per_week,
          src.cue,
          src.sort_order,
          clampedCreated,
          targetMonth,
          lineageId,
          src.habit_type || 'build',
          src.floor_version || null,
          src.phase || 'anytime',
          src.linked_workout_category || null,
        ]
      );
      if ((inserted.rowCount ?? 0) > 0) {
        copiedCount += inserted.rowCount ?? 0;
        existingLineages.add(lineageId);
      }
    }
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200, copiedCount };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function reorderHabitEntities(
  uid: string,
  orderedIds: string[]
): Promise<void> {
  await ensureSchema();
  if (orderedIds.length === 0) return;
  await query(
    `UPDATE habits AS h
     SET sort_order = v.ord
     FROM UNNEST($2::text[], $3::int[]) AS v(id, ord)
     WHERE h.id = v.id AND h.user_id = $1`,
    [uid, orderedIds, orderedIds.map((_, idx) => idx)]
  );
}
