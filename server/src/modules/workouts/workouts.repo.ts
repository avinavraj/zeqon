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
): Promise<{ status: 201 } | { status: 400 | 403; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('workouts', w.id, uid))) {
    return { status: 403, error: 'Resource identifier conflict.' };
  }

  const maxDate = tomorrowDateKey();
  if (w.dateISO < EPOCH_START_KEY || w.dateISO > maxDate) {
    return { status: 400, error: 'Workout date outside allowed range.' };
  }

  await query(
    `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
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
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 };
}

export async function deleteWorkoutEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM workouts WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}
