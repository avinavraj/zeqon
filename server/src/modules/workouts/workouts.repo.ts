import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, query } from '../../lib/db';
import type { workoutSchema } from './workouts.schema';
import {
  EPOCH_START_KEY,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import { tomorrowDateKey } from '../../../../shared/dateUtils';
import { assertIdOwnedOrAvailable } from '../../lib/repoHelpers';

export type WorkoutInput = z.infer<typeof workoutSchema>;

export async function createWorkoutEntity(
  uid: string,
  w: WorkoutInput
): Promise<{ status: 200 | 201 } | { status: 400 | 409; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('workouts', w.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }

  const maxDate = tomorrowDateKey();
  if (w.dateISO < EPOCH_START_KEY || w.dateISO > maxDate) {
    return { status: 400, error: 'Workout date outside allowed range.' };
  }

  const insertRes = await query<{ id: string }>(
    `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [
      w.id,
      uid,
      w.title,
      w.category,
      w.pillar,
      w.dateISO,
      w.durationMin,
      w.intensity,
      getFixedWorkoutXp(w.intensity),
      JSON.stringify(w.exercises),
      w.notes || null,
    ]
  );
  if ((insertRes.rowCount ?? 0) === 0) {
    const existing = await query<{ user_id: string }>(
      'SELECT user_id FROM workouts WHERE id = $1 LIMIT 1',
      [w.id]
    );
    if (existing.rows[0]?.user_id === uid) {
      return { status: 200 };
    }
    return { status: 409, error: 'Resource identifier conflict.' };
  }

  // Auto-check any habits in the same month linked to this workout category
  const woMonth = w.dateISO.slice(0, 7);
  await query(
    `DELETE FROM habit_misses hm
     USING habits h
     WHERE hm.habit_id = h.id
       AND hm.user_id = $1
       AND h.user_id = $1
       AND h.month_key = $2
       AND h.linked_workout_category = $3
       AND hm.missed_date = $4`,
    [uid, woMonth, w.category, w.dateISO]
  );
  await query(
    `DELETE FROM habit_floor_logs hf
     USING habits h
     WHERE hf.habit_id = h.id
       AND hf.user_id = $1
       AND h.user_id = $1
       AND h.month_key = $2
       AND h.linked_workout_category = $3
       AND hf.completed_date = $4`,
    [uid, woMonth, w.category, w.dateISO]
  );
  await query(
    `DELETE FROM habit_shield_logs hs
     USING habits h
     WHERE hs.habit_id = h.id
       AND hs.user_id = $1
       AND h.user_id = $1
       AND h.month_key = $2
       AND h.linked_workout_category = $3
       AND hs.shield_date = $4`,
    [uid, woMonth, w.category, w.dateISO]
  );
  await query(
    `INSERT INTO habit_logs (habit_id, user_id, completed_date)
     SELECT id, $1, $4::date
     FROM habits
     WHERE user_id = $1
       AND month_key = $2
       AND linked_workout_category = $3
     ON CONFLICT DO NOTHING`,
    [uid, woMonth, w.category, w.dateISO]
  );

  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 };
}

export async function deleteWorkoutEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM workouts WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}
