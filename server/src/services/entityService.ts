import crypto from 'node:crypto';
import type { z } from 'zod';
import { serverCache } from '../lib/cache';
import { ensureSchema, getPool, query } from '../lib/db';
import type {
  benchmarkPatchSchema,
  benchmarkSchema,
  deletePillarSchema,
  goalPatchSchema,
  goalSchema,
  habitPatchSchema,
  habitSchema,
  settingsPatchSchema,
  todoPatchSchema,
  todoSchema,
  workoutSchema,
} from '../lib/validation';
import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_XP,
  getFixedWorkoutXp,
} from '../../../shared/constants';
import {
  getMonthBounds,
  monthKeyFromDate,
  shiftMonthKey,
  toDateKey,
  toMonthKey,
  tomorrowDateKey,
} from '../../../shared/dateUtils';
import { clampEpochDate } from './leaderboardService';

function resolveMonthKey(raw?: string | null, fallbackDate?: string | null): string {
  const candidate =
    raw && /^\d{4}-\d{2}$/.test(raw)
      ? raw
      : fallbackDate && /^\d{4}-\d{2}-\d{2}/.test(fallbackDate)
        ? monthKeyFromDate(fallbackDate)
        : toMonthKey();
  const maxMonth = shiftMonthKey(toMonthKey(), 1);
  if (candidate < EPOCH_MONTH_KEY) return EPOCH_MONTH_KEY;
  if (candidate > maxMonth) return maxMonth;
  return candidate;
}

export type TodoInput = z.infer<typeof todoSchema>;
export type TodoPatchInput = z.infer<typeof todoPatchSchema>;
export type HabitInput = z.infer<typeof habitSchema>;
export type HabitPatchInput = z.infer<typeof habitPatchSchema>;
export type WorkoutInput = z.infer<typeof workoutSchema>;
export type GoalInput = z.infer<typeof goalSchema>;
export type GoalPatchInput = z.infer<typeof goalPatchSchema>;
export type BenchmarkInput = z.infer<typeof benchmarkSchema>;
export type BenchmarkPatchInput = z.infer<typeof benchmarkPatchSchema>;
export type SettingsPatchInput = z.infer<typeof settingsPatchSchema>;
export type DeletePillarInput = z.infer<typeof deletePillarSchema>;

async function assertIdOwnedOrAvailable(
  table: 'todos' | 'habits' | 'workouts' | 'goals' | 'benchmarks',
  id: string,
  uid: string
): Promise<boolean> {
  const res = await query<{ user_id: string }>(
    `SELECT user_id FROM ${table} WHERE id = $1 LIMIT 1`,
    [id]
  );
  const owner = res.rows[0]?.user_id;
  return !owner || owner === uid;
}

// ---------- Todos ----------

export async function createTodoEntity(
  uid: string,
  todo: TodoInput
): Promise<{ status: 201 } | { status: 403; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('todos', todo.id, uid))) {
    return { status: 403, error: 'Resource identifier conflict.' };
  }

  const resolvedMonthKey =
    todo.horizon === 'daily'
      ? todo.dueDate
        ? resolveMonthKey(todo.monthKey, todo.dueDate)
        : resolveMonthKey(todo.monthKey)
      : todo.horizon === 'weekly' || todo.horizon === 'monthly'
        ? resolveMonthKey(todo.monthKey, todo.dueDate)
        : null;

  const upsertRes = await query(
    `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, scheduled_time, notes, month_key, sort_order)
     VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11,
       COALESCE((SELECT MIN(sort_order) - 1 FROM todos WHERE user_id = $2), 0)
     )
     ON CONFLICT (id) DO UPDATE SET
       title = EXCLUDED.title,
       horizon = EXCLUDED.horizon,
       pillar = EXCLUDED.pillar,
       priority = EXCLUDED.priority,
       done = EXCLUDED.done,
       due_date = EXCLUDED.due_date,
       scheduled_time = EXCLUDED.scheduled_time,
       notes = EXCLUDED.notes,
       month_key = EXCLUDED.month_key
     WHERE todos.user_id = EXCLUDED.user_id`,
    [
      todo.id,
      uid,
      todo.title,
      todo.horizon,
      todo.pillar,
      todo.priority,
      todo.done,
      todo.dueDate || null,
      todo.scheduledTime || null,
      todo.notes || null,
      resolvedMonthKey,
    ]
  );
  if ((upsertRes.rowCount ?? 0) === 0) {
    return { status: 403, error: 'Resource identifier conflict.' };
  }
  return { status: 201 };
}

export async function patchTodoEntity(
  uid: string,
  id: string,
  patch: TodoPatchInput
): Promise<{ status: 200 } | { status: 404; error: string }> {
  await ensureSchema();
  const existing = await query<{
    title: string;
    horizon: string;
    pillar: string;
    priority: string;
    done: boolean;
    due_date: string | null;
    scheduled_time: string | null;
    notes: string | null;
    month_key: string | null;
  }>(
    `SELECT title, horizon, pillar, priority, done,
            TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
            scheduled_time, notes, month_key
     FROM todos WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, uid]
  );
  const row = existing.rows[0];
  if (!row) return { status: 404, error: 'Task not found.' };

  const nextHorizon = patch.horizon ?? row.horizon;
  const nextDue =
    patch.dueDate === undefined
      ? row.due_date
      : patch.dueDate === null || patch.dueDate === ''
        ? null
        : patch.dueDate;
  const nextTime =
    patch.scheduledTime === undefined
      ? row.scheduled_time
      : patch.scheduledTime === null || patch.scheduledTime === ''
        ? null
        : patch.scheduledTime;
  const nextNotes =
    patch.notes === undefined
      ? row.notes
      : patch.notes === null || patch.notes === ''
        ? null
        : patch.notes;
  const nextMonthKey =
    patch.monthKey === undefined
      ? nextDue && (nextHorizon === 'daily' || nextHorizon === 'weekly' || nextHorizon === 'monthly')
        ? resolveMonthKey(row.month_key, nextDue)
        : nextHorizon === 'yearly' || nextHorizon === 'lifetime'
          ? null
          : row.month_key
      : patch.monthKey === null || patch.monthKey === ''
        ? null
        : resolveMonthKey(patch.monthKey, nextDue);

  await query(
    `UPDATE todos
     SET title = $3,
         horizon = $4,
         pillar = $5,
         priority = $6,
         done = $7,
         due_date = $8,
         scheduled_time = $9,
         notes = $10,
         month_key = $11
     WHERE id = $1 AND user_id = $2`,
    [
      id,
      uid,
      patch.title ?? row.title,
      nextHorizon,
      patch.pillar ?? row.pillar,
      patch.priority ?? row.priority,
      patch.done ?? row.done,
      nextDue,
      nextTime,
      nextNotes,
      nextMonthKey,
    ]
  );
  return { status: 200 };
}

export async function deleteTodoEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM todos WHERE id = $1 AND user_id = $2', [id, uid]);
}

export async function reorderTodoEntities(
  uid: string,
  orderedIds: string[]
): Promise<void> {
  await ensureSchema();
  if (orderedIds.length === 0) return;
  await query(
    `UPDATE todos AS t
     SET sort_order = v.ord
     FROM UNNEST($2::text[], $3::int[]) AS v(id, ord)
     WHERE t.id = v.id AND t.user_id = $1`,
    [uid, orderedIds, orderedIds.map((_, idx) => idx)]
  );
}

export async function carryForwardTodoEntities(
  uid: string,
  fromDate: string,
  toDate: string
): Promise<number> {
  const res = await query(
    `UPDATE todos
     SET horizon = 'daily', due_date = $3
     WHERE user_id = $1 AND done = FALSE AND due_date = $2`,
    [uid, fromDate, toDate]
  );
  return res.rowCount ?? 0;
}

export async function clearCompletedTodoEntities(
  uid: string,
  opts: { horizon?: string; dateKey?: string }
): Promise<number> {
  if (opts.dateKey) {
    const res = await query(
      `DELETE FROM todos WHERE user_id = $1 AND done = TRUE AND due_date = $2`,
      [uid, opts.dateKey]
    );
    return res.rowCount ?? 0;
  }
  if (opts.horizon) {
    const res = await query(
      `DELETE FROM todos WHERE user_id = $1 AND done = TRUE AND horizon = $2`,
      [uid, opts.horizon]
    );
    return res.rowCount ?? 0;
  }
  const res = await query(
    `DELETE FROM todos WHERE user_id = $1 AND done = TRUE`,
    [uid]
  );
  return res.rowCount ?? 0;
}

// ---------- Habits ----------

export async function createHabitEntity(
  uid: string,
  habit: HabitInput
): Promise<{ status: 201 } | { status: 403; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('habits', habit.id, uid))) {
    return { status: 403, error: 'Resource identifier conflict.' };
  }

  const maxDate = tomorrowDateKey();
  const monthKey = resolveMonthKey(habit.monthKey, habit.createdAt);
  const bounds = getMonthBounds(monthKey);
  const defaultCreated =
    toMonthKey() === monthKey ? toDateKey() : bounds.start;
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
    await client.query(
      `INSERT INTO habits (id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order, created_date, month_key, lineage_id)
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         COALESCE((SELECT MIN(sort_order) - 1 FROM habits WHERE user_id = $2 AND month_key = $9), 0),
         $8, $9, $10
       )`,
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
    await client.query('ROLLBACK');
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
    await client.query('ROLLBACK');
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
    await client.query('ROLLBACK');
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
    for (let i = 0; i < sourceRes.rows.length; i++) {
      const src = sourceRes.rows[i];
      const newId =
        idMap.get(src.id) || `hab-${crypto.randomUUID()}`;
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
    await client.query('ROLLBACK');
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

// ---------- Workouts ----------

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

// ---------- Goals ----------

export async function createGoalEntity(
  uid: string,
  g: GoalInput
): Promise<{ status: 201 } | { status: 403; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('goals', g.id, uid))) {
    return { status: 403, error: 'Resource identifier conflict.' };
  }
  const status =
    g.milestones.length > 0 && g.milestones.every((m) => m.done)
      ? 'completed'
      : 'active';
  const monthKey = resolveMonthKey(g.monthKey);

  await query(
    `INSERT INTO goals (id, user_id, title, pillar, target_date, xp_reward, milestones, status, month_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
    [
      g.id,
      uid,
      g.title,
      g.pillar,
      g.targetDate,
      FIXED_GOAL_XP,
      JSON.stringify(g.milestones),
      status,
      monthKey,
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 };
}

export async function patchGoalEntity(
  uid: string,
  id: string,
  patch: GoalPatchInput
): Promise<{ status: 200 } | { status: 404; error: string }> {
  await ensureSchema();
  const res = await query<{
    title: string;
    pillar: string;
    target_date: string;
    milestones: unknown[];
  }>(
    `SELECT title, pillar, TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date, milestones
     FROM goals WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, uid]
  );
  const row = res.rows[0];
  if (!row) return { status: 404, error: 'Goal not found.' };

  const nextMilestones =
    patch.milestones !== undefined
      ? patch.milestones
      : Array.isArray(row.milestones)
        ? (row.milestones as Array<{ done?: boolean }>)
        : [];
  const nextStatus =
    nextMilestones.length > 0 && nextMilestones.every((m) => Boolean(m?.done))
      ? 'completed'
      : 'active';

  await query(
    `UPDATE goals
     SET title = $3, pillar = $4, target_date = $5, milestones = $6::jsonb, status = $7
     WHERE id = $1 AND user_id = $2`,
    [
      id,
      uid,
      patch.title ?? row.title,
      patch.pillar ?? row.pillar,
      patch.targetDate ?? row.target_date,
      JSON.stringify(nextMilestones),
      nextStatus,
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 200 };
}

export async function deleteGoalEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM goals WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}

// ---------- Benchmarks ----------

export async function createBenchmarkEntity(
  uid: string,
  b: BenchmarkInput
): Promise<{ status: 201 } | { status: 403; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('benchmarks', b.id, uid))) {
    return { status: 403, error: 'Resource identifier conflict.' };
  }
  const monthKey = resolveMonthKey(b.monthKey);
  await query(
    `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step, month_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [b.id, uid, b.pillar, b.metric, b.unit, b.current, b.target, b.actionStep, monthKey]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 201 };
}

export async function copyBenchmarksMonthEntity(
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

  const sourceRes = await query<{
    id: string;
    pillar: string;
    metric: string;
    unit: string;
    current_value: number;
    target_value: number;
    action_step: string;
  }>(
    `SELECT id, pillar, metric, unit, current_value, target_value, action_step
     FROM benchmarks
     WHERE user_id = $1 AND month_key = $2
     ORDER BY created_at DESC`,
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
    for (let i = 0; i < sourceRes.rows.length; i++) {
      const src = sourceRes.rows[i];
      const newId =
        idMap.get(src.id) || `gap-${crypto.randomUUID()}`;
      const inserted = await client.query(
        `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step, month_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO NOTHING`,
        [
          newId,
          uid,
          src.pillar,
          src.metric,
          src.unit,
          src.current_value,
          src.target_value,
          src.action_step,
          targetMonth,
        ]
      );
      copiedCount += inserted.rowCount ?? 0;
    }
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200, copiedCount };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function patchBenchmarkEntity(
  uid: string,
  id: string,
  patch: BenchmarkPatchInput
): Promise<{ status: 200 } | { status: 404; error: string }> {
  await ensureSchema();
  const res = await query<{
    current_value: number;
    target_value: number;
    action_step: string;
  }>(
    `SELECT current_value, target_value, action_step
     FROM benchmarks WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, uid]
  );
  const row = res.rows[0];
  if (!row) return { status: 404, error: 'Benchmark not found.' };

  await query(
    `UPDATE benchmarks
     SET current_value = $3, target_value = $4, action_step = $5
     WHERE id = $1 AND user_id = $2`,
    [
      id,
      uid,
      patch.current ?? row.current_value,
      patch.target ?? row.target_value,
      patch.actionStep ?? row.action_step,
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 200 };
}

export async function deleteBenchmarkEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM benchmarks WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}

// ---------- Settings ----------

export async function patchSettingsEntity(
  uid: string,
  patch: SettingsPatchInput
): Promise<void> {
  await ensureSchema();
  const existing = await query<{
    theme: string;
    daily_xp_target: number;
    primary_practice: string;
    active_pillars: string[];
    pillar_configs: Record<string, unknown>;
    nudge_notifications: boolean;
    compact_sidebar: boolean;
  }>(`SELECT * FROM user_settings WHERE user_id = $1 LIMIT 1`, [uid]);
  const cur = existing.rows[0];

  if (patch.displayName) {
    await query('UPDATE users SET display_name = $1 WHERE id = $2', [
      patch.displayName,
      uid,
    ]);
  }
  if (patch.squadName && patch.squadName !== 'Solo Mode') {
    await query(
      `UPDATE squads SET name = $1
       WHERE id IN (
         SELECT squad_id FROM squad_members WHERE user_id = $2 AND role = 'owner'
       )`,
      [patch.squadName, uid]
    );
  }

  const nextConfigs =
    patch.pillarConfigs && Object.keys(patch.pillarConfigs).length > 0
      ? patch.pillarConfigs
      : cur?.pillar_configs && Object.keys(cur.pillar_configs).length > 0
        ? cur.pillar_configs
        : {};
  const fallbackActive =
    Object.keys(nextConfigs).length > 0
      ? Object.keys(nextConfigs)
      : [
          'physical',
          'mental',
          'business',
          'skill',
          'discipline',
          'productivity',
        ];
  const nextActive =
    Array.isArray(patch.activePillars) && patch.activePillars.length > 0
      ? patch.activePillars
      : Array.isArray(cur?.active_pillars) && cur.active_pillars.length > 0
        ? cur.active_pillars
        : fallbackActive;

  await query(
    `INSERT INTO user_settings (
       user_id, theme, daily_xp_target, primary_practice,
       active_pillars, pillar_configs, nudge_notifications, compact_sidebar, updated_at
     ) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,NOW())
     ON CONFLICT (user_id) DO UPDATE SET
       theme = EXCLUDED.theme,
       daily_xp_target = EXCLUDED.daily_xp_target,
       primary_practice = EXCLUDED.primary_practice,
       active_pillars = EXCLUDED.active_pillars,
       pillar_configs = EXCLUDED.pillar_configs,
       nudge_notifications = EXCLUDED.nudge_notifications,
       compact_sidebar = EXCLUDED.compact_sidebar,
       updated_at = NOW()`,
    [
      uid,
      patch.theme ?? cur?.theme ?? 'dark',
      patch.dailyXpTarget ?? cur?.daily_xp_target ?? 240,
      patch.primaryPractice ?? cur?.primary_practice ?? 'both',
      JSON.stringify(nextActive),
      JSON.stringify(nextConfigs),
      patch.nudgeNotifications ?? cur?.nudge_notifications ?? true,
      patch.compactSidebar ?? cur?.compact_sidebar ?? false,
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
}

export async function deletePillarEntity(
  uid: string,
  pillarId: string,
  input: DeletePillarInput
): Promise<void> {
  if (
    input.fallbackPillar === pillarId ||
    !Object.prototype.hasOwnProperty.call(
      input.pillarConfigs,
      input.fallbackPillar
    )
  ) {
    throw new Error('Invalid fallback pillar.');
  }
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    for (const table of [
      'habits',
      'workouts',
      'goals',
      'benchmarks',
      'todos',
    ] as const) {
      await client.query(
        `UPDATE ${table} SET pillar = $3 WHERE user_id = $1 AND pillar = $2`,
        [uid, pillarId, input.fallbackPillar]
      );
    }
    await client.query(
      `INSERT INTO user_settings (user_id, active_pillars, pillar_configs, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         active_pillars = EXCLUDED.active_pillars,
         pillar_configs = EXCLUDED.pillar_configs,
         updated_at = NOW()`,
      [
        uid,
        JSON.stringify(input.activePillars),
        JSON.stringify(input.pillarConfigs),
      ]
    );
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
