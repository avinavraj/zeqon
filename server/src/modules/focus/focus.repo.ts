import type { z } from 'zod';
import { EPOCH_START_KEY, getFixedFocusXp } from '../../../../shared/constants';
import { tomorrowDateKey } from '../../../../shared/dateUtils';
import { serverCache } from '../../lib/cache';
import { ensureSchema, query } from '../../lib/db';
import { assertIdOwnedOrAvailable } from '../../lib/repoHelpers';
import type { focusCreateSchema } from './focus.schema';

export type FocusCreateInput = z.infer<typeof focusCreateSchema>;

export async function createFocusSessionEntity(
  uid: string,
  input: FocusCreateInput
): Promise<
  | { status: 200 | 201; xpEarned: number }
  | { status: 400 | 409; error: string }
> {
  await ensureSchema();
  const maxDate = tomorrowDateKey();
  if (input.dateKey < EPOCH_START_KEY || input.dateKey > maxDate) {
    return { status: 400, error: 'Focus date outside allowed range.' };
  }
  if (!(await assertIdOwnedOrAvailable('focus_sessions', input.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }

  const xpEarned = getFixedFocusXp(input.durationMin);
  const ins = await query<{ id: string }>(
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

  if (input.markLinkedComplete) {
    if (input.linkedTodoId) {
      await query(
        'UPDATE todos SET done = TRUE WHERE id = $1 AND user_id = $2',
        [input.linkedTodoId, uid]
      );
    }
    if (input.linkedHabitId) {
      await query(
        `DELETE FROM habit_misses WHERE habit_id = $1 AND user_id = $2 AND missed_date = $3`,
        [input.linkedHabitId, uid, input.dateKey]
      );
      await query(
        `DELETE FROM habit_floor_logs WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3`,
        [input.linkedHabitId, uid, input.dateKey]
      );
      await query(
        `DELETE FROM habit_shield_logs WHERE habit_id = $1 AND user_id = $2 AND shield_date = $3`,
        [input.linkedHabitId, uid, input.dateKey]
      );
      await query(
        `INSERT INTO habit_logs (habit_id, user_id, completed_date)
         SELECT id, $2, $3::date FROM habits WHERE id = $1 AND user_id = $2
         ON CONFLICT DO NOTHING`,
        [input.linkedHabitId, uid, input.dateKey]
      );
    }
  }

  serverCache.invalidatePrefix('leaderboard:');
  return {
    status: (ins.rowCount ?? 0) > 0 ? (201 as const) : (200 as const),
    xpEarned,
  };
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
