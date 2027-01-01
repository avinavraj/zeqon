import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type {
  workoutPatchSchema,
  workoutSchema,
  workoutTemplateSchema,
} from './workouts.schema';
import {
  EPOCH_START_KEY,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import { utcTomorrowDateKey } from '../../../../shared/dateUtils';
import { assertIdOwnedOrAvailable } from '../../lib/repoHelpers';

export type WorkoutInput = z.infer<typeof workoutSchema>;
export type WorkoutPatchInput = z.infer<typeof workoutPatchSchema>;
export type WorkoutTemplateInput = z.infer<typeof workoutTemplateSchema>;

const MAX_WORKOUTS_PER_DAY = 6;

async function autoCheckLinkedHabitsForWorkout(
  client: PoolClient,
  uid: string,
  category: string,
  dateISO: string
): Promise<void> {
  const woMonth = dateISO.slice(0, 7);
  await client.query(
    `DELETE FROM habit_misses hm
     USING habits h
     WHERE hm.habit_id = h.id
       AND hm.user_id = $1
       AND h.user_id = $1
       AND h.month_key = $2
       AND h.linked_workout_category = $3
       AND hm.missed_date = $4::date
       AND (h.created_date IS NULL OR $4::date >= h.created_date)`,
    [uid, woMonth, category, dateISO]
  );
  await client.query(
    `DELETE FROM habit_floor_logs hf
     USING habits h
     WHERE hf.habit_id = h.id
       AND hf.user_id = $1
       AND h.user_id = $1
       AND h.month_key = $2
       AND h.linked_workout_category = $3
       AND hf.completed_date = $4::date
       AND (h.created_date IS NULL OR $4::date >= h.created_date)`,
    [uid, woMonth, category, dateISO]
  );
  await client.query(
    `DELETE FROM habit_shield_logs hs
     USING habits h
     WHERE hs.habit_id = h.id
       AND hs.user_id = $1
       AND h.user_id = $1
       AND h.month_key = $2
       AND h.linked_workout_category = $3
       AND hs.shield_date = $4::date
       AND (h.created_date IS NULL OR $4::date >= h.created_date)`,
    [uid, woMonth, category, dateISO]
  );
  await client.query(
    `INSERT INTO habit_logs (habit_id, user_id, completed_date)
     SELECT id, $1, $4::date
     FROM habits
     WHERE user_id = $1
       AND month_key = $2
       AND linked_workout_category = $3
       AND (created_date IS NULL OR $4::date >= created_date)
     ON CONFLICT DO NOTHING`,
    [uid, woMonth, category, dateISO]
  );
}

export async function createWorkoutEntity(
  uid: string,
  w: WorkoutInput
): Promise<{ status: 200 | 201 } | { status: 400 | 409 | 429; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('workouts', w.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }

  const maxDate = utcTomorrowDateKey();
  if (w.dateISO < EPOCH_START_KEY || w.dateISO > maxDate) {
    return { status: 400, error: 'Workout date outside allowed range.' };
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    // Check idempotent retry BEFORE enforcing daily cap
    const existing = await client.query<{ user_id: string }>(
      'SELECT user_id FROM workouts WHERE id = $1 LIMIT 1',
      [w.id]
    );
    if (existing.rows.length > 0) {
      await client.query('COMMIT');
      if (existing.rows[0].user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
    }

    const dayCount = await client.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM workouts WHERE user_id = $1 AND date_iso = $2::date`,
      [uid, w.dateISO]
    );
    if ((dayCount.rows[0]?.cnt ?? 0) >= MAX_WORKOUTS_PER_DAY) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 429, error: 'Daily workout logging limit reached.' };
    }

    const insertRes = await client.query<{ id: string }>(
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
      const owner = await client.query<{ user_id: string }>(
        'SELECT user_id FROM workouts WHERE id = $1 LIMIT 1',
        [w.id]
      );
      await client.query('COMMIT');
      if (owner.rows[0]?.user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
    }

    await autoCheckLinkedHabitsForWorkout(client, uid, w.category, w.dateISO);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 };
}

export async function patchWorkoutEntity(
  uid: string,
  id: string,
  patch: WorkoutPatchInput
): Promise<{ status: 200; xpEarned: number } | { status: 400 | 404 | 429; error: string }> {
  await ensureSchema();
  const client = await getPool().connect();
  let nextXp = 0;
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const res = await client.query<{
      title: string;
      category: string;
      pillar: string;
      date_iso: string;
      duration_min: number;
      intensity: string;
      exercises: unknown[];
      notes: string | null;
    }>(
      `SELECT title, category, pillar, TO_CHAR(date_iso, 'YYYY-MM-DD') AS date_iso,
              duration_min, intensity, exercises, notes
       FROM workouts
       WHERE id = $1 AND user_id = $2
       LIMIT 1
       FOR UPDATE`,
      [id, uid]
    );
    const row = res.rows[0];
    if (!row) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 404, error: 'Workout not found.' };
    }

    const nextDate = patch.dateISO ?? row.date_iso;
    const maxDate = utcTomorrowDateKey();
    if (nextDate < EPOCH_START_KEY || nextDate > maxDate) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 400, error: 'Workout date outside allowed range.' };
    }
    if (nextDate !== row.date_iso) {
      const dayCount = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM workouts
         WHERE user_id = $1 AND date_iso = $2::date AND id <> $3`,
        [uid, nextDate, id]
      );
      if ((dayCount.rows[0]?.cnt ?? 0) >= MAX_WORKOUTS_PER_DAY) {
        await client.query('ROLLBACK').catch(() => {});
        return { status: 429, error: 'Daily workout logging limit reached for target date.' };
      }
    }

    const nextCategory = patch.category ?? row.category;
    const nextIntensity = patch.intensity ?? row.intensity;
    nextXp = getFixedWorkoutXp(nextIntensity);
    const nextNotes =
      patch.notes === undefined
        ? row.notes
        : patch.notes === null || patch.notes === ''
          ? null
          : patch.notes;

    await client.query(
      `UPDATE workouts
       SET title = $3,
           category = $4,
           pillar = $5,
           date_iso = $6,
           duration_min = $7,
           intensity = $8,
           xp_earned = $9,
           exercises = $10::jsonb,
           notes = $11
       WHERE id = $1 AND user_id = $2`,
      [
        id,
        uid,
        patch.title ?? row.title,
        nextCategory,
        patch.pillar ?? row.pillar,
        nextDate,
        patch.durationMin ?? row.duration_min,
        nextIntensity,
        nextXp,
        JSON.stringify(patch.exercises ?? row.exercises ?? []),
        nextNotes,
      ]
    );

    // Only auto-check linked habits when the date/category actually matches a creation or unchanged session;
    // prevent sliding one workout across past dates to retroactively erase misses.
    if (nextDate === row.date_iso) {
      await autoCheckLinkedHabitsForWorkout(client, uid, nextCategory, nextDate);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 200, xpEarned: nextXp };
}

export async function deleteWorkoutEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM workouts WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}

export async function listWorkoutTemplatesEntity(uid: string) {
  await ensureSchema();
  const res = await query<{
    id: string;
    name: string;
    category: 'calisthenics' | 'yoga';
    pillar: string;
    duration_min: number;
    intensity: 'moderate' | 'high' | 'max';
    exercises: unknown[];
    notes: string | null;
    created_at: string;
  }>(
    `SELECT id, name, category, pillar, duration_min, intensity, exercises, notes, created_at
     FROM workout_templates
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 30`,
    [uid]
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    pillar: r.pillar,
    durationMin: r.duration_min,
    intensity: r.intensity,
    exercises: Array.isArray(r.exercises) ? r.exercises : [],
    notes: r.notes || undefined,
    createdAt: r.created_at,
  }));
}

export async function createWorkoutTemplateEntity(
  uid: string,
  tpl: WorkoutTemplateInput
): Promise<{ status: 200 | 201 } | { status: 409 | 429; error: string }> {
  await ensureSchema();
  const normalizedIntensity =
    tpl.intensity === 'max' || tpl.intensity === 'peak'
      ? 'max'
      : tpl.intensity === 'high'
        ? 'high'
        : 'moderate';
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const existing = await client.query<{ user_id: string }>(
      'SELECT user_id FROM workout_templates WHERE id = $1 LIMIT 1',
      [tpl.id]
    );
    if (existing.rows.length > 0) {
      await client.query('COMMIT');
      if (existing.rows[0].user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
    }
    const countRes = await client.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM workout_templates WHERE user_id = $1',
      [uid]
    );
    if ((countRes.rows[0]?.cnt ?? 0) >= 30) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 429, error: 'Maximum saved workout templates (30) reached.' };
    }
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO workout_templates (id, user_id, name, category, pillar, duration_min, intensity, exercises, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        tpl.id,
        uid,
        tpl.name,
        tpl.category,
        tpl.pillar,
        tpl.durationMin,
        normalizedIntensity,
        JSON.stringify(tpl.exercises),
        tpl.notes || null,
      ]
    );
    if ((insertRes.rowCount ?? 0) === 0) {
      const owner = await client.query<{ user_id: string }>(
        'SELECT user_id FROM workout_templates WHERE id = $1 LIMIT 1',
        [tpl.id]
      );
      await client.query('COMMIT');
      if (owner.rows[0]?.user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
    }
    await client.query('COMMIT');
    return { status: 201 };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteWorkoutTemplateEntity(
  uid: string,
  id: string
): Promise<void> {
  await ensureSchema();
  await query('DELETE FROM workout_templates WHERE id = $1 AND user_id = $2', [
    id,
    uid,
  ]);
}
