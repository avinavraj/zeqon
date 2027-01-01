import type { z } from 'zod';
import { EPOCH_START_KEY } from '../../../../shared/constants';
import { utcTomorrowDateKey } from '../../../../shared/dateUtils';
import { ensureSchema, query } from '../../lib/db';
import { isEntityOwnedByUser } from '../../lib/repoHelpers';
import type { calibrationUpsertSchema } from './calibration.schema';

export type CalibrationInput = z.infer<typeof calibrationUpsertSchema>;

export async function upsertCalibrationEntity(
  uid: string,
  input: CalibrationInput
): Promise<
  | {
      status: 200;
      calibration: {
        dateKey: string;
        morningIntention: string | undefined;
        nonNegotiableTodoId: string | undefined;
        eveningEnergy: number | undefined;
        eveningMood: number | undefined;
        eveningReflection: string | undefined;
        sleepHours: number | undefined;
        updatedAt: string;
      };
    }
  | { status: 400; error: string }
> {
  await ensureSchema();
  const maxDate = utcTomorrowDateKey();
  if (input.dateKey < EPOCH_START_KEY || input.dateKey > maxDate) {
    return { status: 400, error: 'Calibration date outside allowed range.' };
  }
  if (
    input.nonNegotiableTodoId &&
    !(await isEntityOwnedByUser('todos', input.nonNegotiableTodoId, uid))
  ) {
    return { status: 400, error: 'Referenced task not found.' };
  }
  const hasIntention = input.morningIntention !== undefined;
  const hasNonNeg = input.nonNegotiableTodoId !== undefined;
  const hasEnergy = input.eveningEnergy !== undefined;
  const hasMood = input.eveningMood !== undefined;
  const hasReflection = input.eveningReflection !== undefined;
  const hasSleep = input.sleepHours !== undefined;

  const res = await query<{
    morning_intention: string | null;
    non_negotiable_todo_id: string | null;
    evening_energy: number | null;
    evening_mood: number | null;
    evening_reflection: string | null;
    sleep_hours: number | null;
    updated_at: string;
  }>(
    `INSERT INTO daily_calibrations (
       user_id, date_key, morning_intention, non_negotiable_todo_id,
       evening_energy, evening_mood, evening_reflection, sleep_hours, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (user_id, date_key) DO UPDATE SET
       morning_intention = CASE WHEN $9::boolean THEN EXCLUDED.morning_intention ELSE daily_calibrations.morning_intention END,
       non_negotiable_todo_id = CASE WHEN $10::boolean THEN EXCLUDED.non_negotiable_todo_id ELSE daily_calibrations.non_negotiable_todo_id END,
       evening_energy = CASE WHEN $11::boolean THEN EXCLUDED.evening_energy ELSE daily_calibrations.evening_energy END,
       evening_mood = CASE WHEN $12::boolean THEN EXCLUDED.evening_mood ELSE daily_calibrations.evening_mood END,
       evening_reflection = CASE WHEN $13::boolean THEN EXCLUDED.evening_reflection ELSE daily_calibrations.evening_reflection END,
       sleep_hours = CASE WHEN $14::boolean THEN EXCLUDED.sleep_hours ELSE daily_calibrations.sleep_hours END,
       updated_at = NOW()
     RETURNING morning_intention, non_negotiable_todo_id, evening_energy,
               evening_mood, evening_reflection, sleep_hours, updated_at`,
    [
      uid,
      input.dateKey,
      input.morningIntention || null,
      input.nonNegotiableTodoId || null,
      input.eveningEnergy ?? null,
      input.eveningMood ?? null,
      input.eveningReflection || null,
      input.sleepHours ?? null,
      hasIntention,
      hasNonNeg,
      hasEnergy,
      hasMood,
      hasReflection,
      hasSleep,
    ]
  );

  const row = res.rows[0];
  return {
    status: 200,
    calibration: {
      dateKey: input.dateKey,
      morningIntention: row?.morning_intention ?? undefined,
      nonNegotiableTodoId: row?.non_negotiable_todo_id ?? undefined,
      eveningEnergy: row?.evening_energy ?? undefined,
      eveningMood: row?.evening_mood ?? undefined,
      eveningReflection: row?.evening_reflection ?? undefined,
      sleepHours: row?.sleep_hours ?? undefined,
      updatedAt: row?.updated_at ?? new Date().toISOString(),
    },
  };
}

export async function listCalibrationsEntity(uid: string) {
  await ensureSchema();
  const res = await query<{
    date_key: string;
    morning_intention: string | null;
    non_negotiable_todo_id: string | null;
    evening_energy: number | null;
    evening_mood: number | null;
    evening_reflection: string | null;
    sleep_hours: number | null;
    updated_at: string;
  }>(
    `SELECT TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key,
            morning_intention, non_negotiable_todo_id,
            evening_energy, evening_mood, evening_reflection,
            sleep_hours, updated_at
     FROM daily_calibrations
     WHERE user_id = $1
     ORDER BY date_key DESC
     LIMIT 60`,
    [uid]
  );
  return res.rows.map((r) => ({
    dateKey: r.date_key,
    morningIntention: r.morning_intention ?? undefined,
    nonNegotiableTodoId: r.non_negotiable_todo_id ?? undefined,
    eveningEnergy: r.evening_energy ?? undefined,
    eveningMood: r.evening_mood ?? undefined,
    eveningReflection: r.evening_reflection ?? undefined,
    sleepHours: r.sleep_hours ?? undefined,
    updatedAt: r.updated_at,
  }));
}
