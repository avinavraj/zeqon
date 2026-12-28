import crypto from 'node:crypto';
import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type { habitPatchSchema, habitSchema } from './habits.schema';
import { EPOCH_START_KEY, FIXED_HABIT_XP } from '../../../../shared/constants';
import {
  getMonthBounds,
  toDateKey,
  toMonthKey,
  tomorrowDateKey,
} from '../../../../shared/dateUtils';
import { clampEpochDate } from '../leaderboard/leaderboard.service';
import { assertIdOwnedOrAvailable, resolveMonthKey } from '../../lib/repoHelpers';

export type HabitInput = z.infer<typeof habitSchema>;
export type HabitPatchInput = z.infer<typeof habitPatchSchema>;

export async function createHabitEntity(
  uid: string,
  habit: HabitInput
): Promise<{ status: 200 | 201 } | { status: 409; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('habits', habit.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }

  const maxDate = tomorrowDateKey();
  const monthKey = resolveMonthKey(habit.monthKey, habit.createdAt);
  const bounds = getMonthBounds(monthKey);
  const defaultCreated = toMonthKey() === monthKey ? toDateKey() : bounds.start;
  const createdDate = clampEpochDate(
    habit.createdAt,
    defaultCreated,
    bounds.end < maxDate ? bounds.end : maxDate
  );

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
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO habits (id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order, created_date, month_key, lineage_id)
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         COALESCE((SELECT MIN(sort_order) - 1 FROM habits WHERE user_id = $2 AND month_key = $9), 0),
         $8, $9, $10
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

    const validDates = Array.from(
      new Set(
        (habit.completedDates ?? []).filter(
          (dt) =>
            dt >= EPOCH_START_KEY &&
            dt <= maxDate &&
            dt >= bounds.start &&
            dt <= bounds.end
        )
      )
    );
    if (validDates.length > 0) {
      await client.query(
        `INSERT INTO habit_logs (habit_id, user_id, completed_date)
         SELECT $1, $2, dt
         FROM UNNEST($3::date[]) AS dt
         ON CONFLICT DO NOTHING`,
        [habit.id, uid, validDates]
      );
    }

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
): Promise<{ status: 200 } | { status: 404; error: string }> {
  await ensureSchema();
  const res = await query<{
    title: string;
    pillar: string;
    target_days_per_week: number;
    cue: string | null;
  }>(
    `SELECT title, pillar, target_days_per_week, cue
     FROM habits WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, uid]
  );
  const row = res.rows[0];
  if (!row) return { status: 404, error: 'Habit not found.' };

  const nextCue =
    patch.cue === undefined
      ? row.cue
      : patch.cue === null || patch.cue === ''
        ? null
        : patch.cue;

  await query(
    `UPDATE habits
     SET title = $3, pillar = $4, target_days_per_week = $5, cue = $6
     WHERE id = $1 AND user_id = $2`,
    [
      id,
      uid,
      patch.title ?? row.title,
      patch.pillar ?? row.pillar,
      patch.targetDaysPerWeek ?? row.target_days_per_week,
      nextCue,
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 200 };
}

export async function deleteHabitEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM habits WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}

export async function toggleHabitDateEntity(
  uid: string,
  habitId: string,
  dateKey: string,
  mode: 'complete' | 'miss',
  active: boolean
): Promise<{ status: 200 } | { status: 400 | 404; error: string }> {
  await ensureSchema();
  const habRes = await query<{ created_dt: string; month_key: string }>(
    `SELECT COALESCE(
              TO_CHAR(created_date, 'YYYY-MM-DD'),
              TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
            ) AS created_dt,
            COALESCE(month_key, $3) AS month_key
     FROM habits WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [habitId, uid, toMonthKey()]
  );
  const row = habRes.rows[0];
  if (!row) return { status: 404, error: 'Habit not found.' };

  const maxDate = tomorrowDateKey();
  const bounds = getMonthBounds(row.month_key);
  const floor =
    row.created_dt > EPOCH_START_KEY ? row.created_dt : EPOCH_START_KEY;
  if (dateKey < EPOCH_START_KEY || dateKey > maxDate) {
    return { status: 400, error: 'Date outside allowed logging range.' };
  }
  if (dateKey < bounds.start || dateKey > bounds.end) {
    return { status: 400, error: 'Date does not belong to this habit month.' };
  }
  if (mode === 'miss' && dateKey < floor) {
    return { status: 400, error: 'Cannot mark misses prior to habit creation.' };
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
    } else if (active) {
      await client.query(
        'DELETE FROM habit_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3',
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

export async function checkAllHabitsDateEntity(
  uid: string,
  dateKey: string,
  monthKey?: string
): Promise<{ status: 200 } | { status: 400; error: string }> {
  await ensureSchema();
  const maxDate = tomorrowDateKey();
  if (dateKey < EPOCH_START_KEY || dateKey > maxDate) {
    return { status: 400, error: 'Date outside allowed logging range.' };
  }
  const targetMonth = resolveMonthKey(monthKey, dateKey);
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
      `INSERT INTO habit_logs (habit_id, user_id, completed_date)
       SELECT id, $1, $2::date
       FROM habits
       WHERE user_id = $1 AND month_key = $3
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
  const targetMonth = resolveMonthKey(toMonth);
  const bounds = getMonthBounds(targetMonth);
  const createdDate = toMonthKey() === targetMonth ? toDateKey() : bounds.start;
  const clampedCreated =
    createdDate < EPOCH_START_KEY ? EPOCH_START_KEY : createdDate;

  const sourceRes = await query<{
    id: string;
    title: string;
    pillar: string;
    target_days_per_week: number;
    cue: string | null;
    sort_order: number;
    lineage_id: string | null;
  }>(
    `SELECT id, title, pillar, target_days_per_week, cue, sort_order, lineage_id
     FROM habits
     WHERE user_id = $1 AND month_key = $2
     ORDER BY sort_order ASC, created_at DESC`,
    [uid, fromMonth]
  );

  if (sourceRes.rows.length === 0) {
    return { status: 200, copiedCount: 0 };
  }

  const idMap = new Map<string, string>();
  for (const pair of items ?? []) {
    idMap.set(pair.sourceId, pair.newId);
  }

  const client = await getPool().connect();
  let copiedCount = 0;
  try {
    await client.query('BEGIN');
    for (const src of sourceRes.rows) {
      const newId = idMap.get(src.id) || `hab-${crypto.randomUUID()}`;
      const lineageId = src.lineage_id || src.id;
      const inserted = await client.query(
        `INSERT INTO habits (id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order, created_date, month_key, lineage_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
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
        ]
      );
      copiedCount += inserted.rowCount ?? 0;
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
