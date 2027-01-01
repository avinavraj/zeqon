import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type { goalPatchSchema, goalSchema } from './goals.schema';
import { FIXED_GOAL_XP } from '../../../../shared/constants';
import {
  assertIdOwnedOrAvailable,
  getUserTimeZone,
  resolveMonthKey,
} from '../../lib/repoHelpers';

export type GoalInput = z.infer<typeof goalSchema>;
export type GoalPatchInput = z.infer<typeof goalPatchSchema>;

export async function createGoalEntity(
  uid: string,
  g: GoalInput
): Promise<{ status: 200 | 201 } | { status: 409; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('goals', g.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }
  const userTz = await getUserTimeZone(uid);
  const monthKey = resolveMonthKey(g.monthKey, undefined, userTz);
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const existing = await client.query<{ user_id: string }>(
      'SELECT user_id FROM goals WHERE id = $1 LIMIT 1',
      [g.id]
    );
    if (existing.rows.length > 0) {
      await client.query('COMMIT');
      if (existing.rows[0].user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
    }
    const countRes = await client.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM goals WHERE user_id = $1 AND month_key = $2',
      [uid, monthKey]
    );
    if ((countRes.rows[0]?.cnt ?? 0) >= 30) {
      await client.query('ROLLBACK').catch(() => {});
      return { status: 409, error: 'Maximum goals per month (30) reached.' };
    }
    // New goals start with incomplete milestones server-side to prevent instant XP farming via POST /api/goals
    const initialMilestones = g.milestones.map((m) => ({ ...m, done: false }));
    const insertRes = await client.query<{ id: string }>(
      `INSERT INTO goals (id, user_id, title, pillar, target_date, xp_reward, milestones, status, month_key)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'active', $8)
       ON CONFLICT (id) DO NOTHING
       RETURNING id`,
      [
        g.id,
        uid,
        g.title,
        g.pillar,
        g.targetDate,
        FIXED_GOAL_XP,
        JSON.stringify(initialMilestones),
        monthKey,
      ]
    );
    if ((insertRes.rowCount ?? 0) === 0) {
      const owner = await client.query<{ user_id: string }>(
        'SELECT user_id FROM goals WHERE id = $1 LIMIT 1',
        [g.id]
      );
      await client.query('COMMIT');
      if (owner.rows[0]?.user_id === uid) return { status: 200 };
      return { status: 409, error: 'Resource identifier conflict.' };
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
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE habits SET goal_id = NULL WHERE user_id = $1 AND goal_id = $2', [uid, id]);
    await client.query('UPDATE todos SET goal_id = NULL WHERE user_id = $1 AND goal_id = $2', [uid, id]);
    await client.query('UPDATE benchmarks SET goal_id = NULL WHERE user_id = $1 AND goal_id = $2', [uid, id]);
    await client.query('DELETE FROM goals WHERE id = $1 AND user_id = $2', [id, uid]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  serverCache.invalidatePrefix('leaderboard:');
}
