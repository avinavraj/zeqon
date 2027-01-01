import type { z } from 'zod';
import { ensureSchema, getPool, query } from '../../lib/db';
import type { todoPatchSchema, todoSchema } from './todos.schema';
import {
  assertIdOwnedOrAvailable,
  getUserTimeZone,
  isEntityOwnedByUser,
  resolveMonthKey,
} from '../../lib/repoHelpers';

export type TodoInput = z.infer<typeof todoSchema>;
export type TodoPatchInput = z.infer<typeof todoPatchSchema>;

export async function createTodoEntity(
  uid: string,
  todo: TodoInput
): Promise<{ status: 200 | 201 } | { status: 400 | 409; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('todos', todo.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }
  if (todo.goalId && !(await isEntityOwnedByUser('goals', todo.goalId, uid))) {
    return { status: 400, error: 'Referenced goal not found.' };
  }

  const userTz = await getUserTimeZone(uid);
  const resolvedMonthKey =
    todo.horizon === 'daily'
      ? todo.dueDate
        ? resolveMonthKey(todo.monthKey, todo.dueDate, userTz)
        : resolveMonthKey(todo.monthKey, undefined, userTz)
      : todo.horizon === 'weekly' || todo.horizon === 'monthly'
        ? resolveMonthKey(todo.monthKey, todo.dueDate, userTz)
        : null;

  const insertRes = await query<{ id: string }>(
    `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, scheduled_time, notes, month_key, goal_id, sort_order)
     VALUES (
       $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
       COALESCE((SELECT MIN(sort_order) - 1 FROM todos WHERE user_id = $2), 0)
     )
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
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
      todo.goalId || null,
    ]
  );
  if ((insertRes.rowCount ?? 0) === 0) {
    const existing = await query<{ user_id: string }>(
      'SELECT user_id FROM todos WHERE id = $1 LIMIT 1',
      [todo.id]
    );
    if (existing.rows[0]?.user_id === uid) {
      return { status: 200 };
    }
    return { status: 409, error: 'Resource identifier conflict.' };
  }
  return { status: 201 };
}

export async function patchTodoEntity(
  uid: string,
  id: string,
  patch: TodoPatchInput
): Promise<{ status: 200 } | { status: 400 | 404; error: string }> {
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
    goal_id: string | null;
  }>(
    `SELECT title, horizon, pillar, priority, done,
            TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
            scheduled_time, notes, month_key, goal_id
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
  const isUnscoped = nextHorizon === 'yearly' || nextHorizon === 'lifetime';
  const userTz =
    !isUnscoped && !nextDue && (patch.monthKey === null || patch.monthKey === '')
      ? await getUserTimeZone(uid)
      : null;
  const nextMonthKey = isUnscoped
    ? null
    : patch.monthKey === undefined
      ? nextDue
        ? resolveMonthKey(row.month_key, nextDue, userTz)
        : row.month_key
      : patch.monthKey === null || patch.monthKey === ''
        ? resolveMonthKey(null, nextDue, userTz)
        : resolveMonthKey(patch.monthKey, nextDue, userTz);

  const nextGoalId =
    patch.goalId === undefined
      ? row.goal_id
      : patch.goalId === null || patch.goalId === ''
        ? null
        : patch.goalId;

  if (patch.goalId !== undefined && nextGoalId) {
    if (!(await isEntityOwnedByUser('goals', nextGoalId, uid))) {
      return { status: 400, error: 'Referenced goal not found.' };
    }
  }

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
         month_key = $11,
         goal_id = $12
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
      nextGoalId,
    ]
  );
  return { status: 200 };
}

export async function deleteTodoEntity(uid: string, id: string): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE daily_calibrations SET non_negotiable_todo_id = NULL WHERE user_id = $1 AND non_negotiable_todo_id = $2',
      [uid, id]
    );
    await client.query(
      'UPDATE focus_sessions SET linked_todo_id = NULL WHERE user_id = $1 AND linked_todo_id = $2',
      [uid, id]
    );
    await client.query('DELETE FROM todos WHERE id = $1 AND user_id = $2', [id, uid]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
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
  const nextMonthKey = resolveMonthKey(null, toDate);
  const res = await query(
    `UPDATE todos
     SET horizon = 'daily', due_date = $3, month_key = $4
     WHERE user_id = $1 AND done = FALSE AND due_date = $2`,
    [uid, fromDate, toDate, nextMonthKey]
  );
  return res.rowCount ?? 0;
}

export async function clearCompletedTodoEntities(
  uid: string,
  opts: { horizon?: string; dateKey?: string }
): Promise<number> {
  if (opts.dateKey && opts.horizon) {
    const res = await query(
      `DELETE FROM todos WHERE user_id = $1 AND done = TRUE AND due_date = $2 AND horizon = $3`,
      [uid, opts.dateKey, opts.horizon]
    );
    return res.rowCount ?? 0;
  }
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
