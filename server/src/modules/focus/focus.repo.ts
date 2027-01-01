import type { z } from 'zod';
import { EPOCH_START_KEY, getFixedFocusXp } from '../../../../shared/constants';
import { utcTomorrowDateKey } from '../../../../shared/dateUtils';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import {
  assertIdOwnedOrAvailable,
  isEntityOwnedByUser,
} from '../../lib/repoHelpers';
import type { focusCreateSchema } from './focus.schema';

export type FocusCreateInput = z.infer<typeof focusCreateSchema>;

const MAX_FOCUS_MIN_PER_DAY = 600;

export async function createFocusSessionEntity(
  uid: string,
  input: FocusCreateInput
): Promise<
  | { status: 200 | 201; xpEarned: number }
  | { status: 400 | 409 | 429; error: string }
> {
  await ensureSchema();
  const maxDate = utcTomorrowDateKey();
  if (input.dateKey < EPOCH_START_KEY || input.dateKey > maxDate) {
    return { status: 400, error: 'Focus date outside allowed range.' };
  }
  if (!(await assertIdOwnedOrAvailable('focus_sessions', input.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }
  if (
    input.linkedTodoId &&
    !(await isEntityOwnedByUser('todos', input.linkedTodoId, uid))
  ) {
    return { status: 400, error: 'Referenced task not found.' };
  }
  if (
    input.linkedHabitId &&
    !(await isEntityOwnedByUser('habits', input.linkedHabitId, uid))
  ) {
    return { status: 400, error: 'Referenced habit not found.' };
  }

  const xpEarned = getFixedFocusXp(input.durationMin);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    // Check idempotent retry BEFORE enforcing daily cap
    const existing = await client.query<{ user_id: string; xp_earned: number }>(
      'SELECT user_id, xp_earned FROM focus_sessions WHERE id = $1 LIMIT 1',
      [input.id]
    );
    if (existing.rows.length > 0) {
      await client.query('COMMIT');
      if (existing.rows[0].user_id === uid) {
        return { status: 200 as const, xpEarned: existing.rows[0].xp_earned };
      }
      return { status: 409, error: 'Resource identifier conflict.' };
    }

    const dayMin = await client.query<{ total_min: number }>(
      `SELECT COALESCE(SUM(duration_min), 0)::int AS total_min
       FROM focus_sessions WHERE user_id = $1 AND date_key = $2::date`,
      [uid, input.dateKey]
    );
    if ((dayMin.rows[0]?.total_min ?? 0) + input.durationMin > MAX_FOCUS_MIN_PER_DAY) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 429, error: 'Daily focus session limit reached.' };
    }

    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO focus_sessions (
         id, user_id, title, mode, duration_min, linked_todo_id, linked_habit_id,
         pillar, date_key, xp_earned
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        input.id,
        uid,
        input.title,
        input.mode,
        input.durationMin,
        input.linkedTodoId || null,
        input.linkedHabitId || null,
        input.pillar,
        input.dateKey,
        xpEarned,
      ]
    );
    if ((insertRes.rowCount ?? 0) === 0) {
      const owner = await client.query<{ user_id: string; xp_earned: number }>(
        'SELECT user_id, xp_earned FROM focus_sessions WHERE id = $1 LIMIT 1',
        [input.id]
      );
      await client.query('COMMIT');
      if (owner.rows[0]?.user_id === uid) {
        return { status: 200 as const, xpEarned: owner.rows[0].xp_earned };
      }
      return { status: 409, error: 'Resource identifier conflict.' };
    }

    if (input.markLinkedComplete) {
      if (input.linkedTodoId) {
        await client.query(
          'UPDATE todos SET done = TRUE WHERE id = $1 AND user_id = $2',
          [input.linkedTodoId, uid]
        );
      }
      if (input.linkedHabitId) {
        const focusMonth = input.dateKey.slice(0, 7);
        const validHab = await client.query<{ id: string }>(
          `SELECT id FROM habits
           WHERE id = $1 AND user_id = $2 AND month_key = $3
             AND (created_date IS NULL OR $4::date >= created_date)
           LIMIT 1`,
          [input.linkedHabitId, uid, focusMonth, input.dateKey]
        );
        if (validHab.rows.length > 0) {
          await client.query(
            `DELETE FROM habit_misses WHERE habit_id = $1 AND user_id = $2 AND missed_date = $3::date`,
            [input.linkedHabitId, uid, input.dateKey]
          );
          await client.query(
            `DELETE FROM habit_floor_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3::date`,
            [input.linkedHabitId, uid, input.dateKey]
          );
          await client.query(
            `DELETE FROM habit_shield_logs WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3::date`,
            [input.linkedHabitId, uid, input.dateKey]
          );
          await client.query(
            `INSERT INTO habit_logs (habit_id, user_id, completed_date)
             VALUES ($1, $2, $3::date)
             ON CONFLICT DO NOTHING`,
            [input.linkedHabitId, uid, input.dateKey]
          );
        }
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 as const, xpEarned };
}

export async function listFocusSessionsEntity(uid: string) {
  await ensureSchema();
  const res = await query<{
    id: string;
    title: string;
    mode: 'pomodoro' | 'deep' | 'custom';
    duration_min: number;
    linked_todo_id: string | null;
    linked_habit_id: string | null;
    pillar: string;
    date_key: string;
    xp_earned: number;
    completed_at: string;
  }>(
    `SELECT id, title, mode, duration_min, linked_todo_id, linked_habit_id,
            pillar, TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key, xp_earned, completed_at
     FROM focus_sessions
     WHERE user_id = $1
     ORDER BY completed_at DESC
     LIMIT 100`,
    [uid]
  );
  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    mode: r.mode,
    durationMin: r.duration_min,
    linkedTodoId: r.linked_todo_id ?? undefined,
    linkedHabitId: r.linked_habit_id ?? undefined,
    pillar: r.pillar,
    dateKey: r.date_key,
    xpEarned: r.xp_earned,
    completedAt: r.completed_at,
  }));
}
