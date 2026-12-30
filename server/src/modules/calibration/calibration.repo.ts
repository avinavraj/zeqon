import type { z } from 'zod';
import { ensureSchema, query } from '../../lib/db';
import type { calibrationUpsertSchema } from './calibration.schema';

export type CalibrationInput = z.infer<typeof calibrationUpsertSchema>;

export async function upsertCalibrationEntity(
  uid: string,
  input: CalibrationInput
) {
  await ensureSchema();
  const prevRes = await query<{
    morning_intention: string | null;
    non_negotiable_todo_id: string | null;
    evening_energy: number | null;
    evening_mood: number | null;
    evening_reflection: string | null;
    sleep_hours: number | null;
  }>(
    `SELECT morning_intention, non_negotiable_todo_id, evening_energy,
            evening_mood, evening_reflection, sleep_hours
     FROM daily_calibrations
     WHERE user_id = $1 AND date_key = $2
     LIMIT 1`,
    [uid, input.dateKey]
  );
  const prev = prevRes.rows[0];
  const pickStr = (v: string | null | undefined, p: string | null | undefined) =>
    v === undefined ? (p ?? null) : v === null || v === '' ? null : v;
  const pickNum = (v: number | null | undefined, p: number | null | undefined) =>
    v === undefined ? (p ?? null) : v;

  const row = {
    morningIntention: pickStr(input.morningIntention, prev?.morning_intention),
    nonNegotiableTodoId: pickStr(input.nonNegotiableTodoId, prev?.non_negotiable_todo_id),
    eveningEnergy: pickNum(input.eveningEnergy, prev?.evening_energy),
    eveningMood: pickNum(input.eveningMood, prev?.evening_mood),
    eveningReflection: pickStr(input.eveningReflection, prev?.evening_reflection),
    sleepHours: pickNum(input.sleepHours, prev?.sleep_hours),
  };

  await query(
    `INSERT INTO daily_calibrations (
       user_id, date_key, morning_intention, non_negotiable_todo_id,
       evening_energy, evening_mood, evening_reflection, sleep_hours, updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     ON CONFLICT (user_id, date_key) DO UPDATE SET
       morning_intention = EXCLUDED.morning_intention,
       non_negotiable_todo_id = EXCLUDED.non_negotiable_todo_id,
       evening_energy = EXCLUDED.evening_energy,
       evening_mood = EXCLUDED.evening_mood,
       evening_reflection = EXCLUDED.evening_reflection,
       sleep_hours = EXCLUDED.sleep_hours,
       updated_at = NOW()`,
    [
      uid,
      input.dateKey,
      row.morningIntention,
      row.nonNegotiableTodoId,
      row.eveningEnergy,
      row.eveningMood,
      row.eveningReflection,
      row.sleepHours,
    ]
  );

  return {
    dateKey: input.dateKey,
    morningIntention: row.morningIntention ?? undefined,
    nonNegotiableTodoId: row.nonNegotiableTodoId ?? undefined,
    eveningEnergy: row.eveningEnergy ?? undefined,
    eveningMood: row.eveningMood ?? undefined,
    eveningReflection: row.eveningReflection ?? undefined,
    sleepHours: row.sleepHours ?? undefined,
    updatedAt: new Date().toISOString(),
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
