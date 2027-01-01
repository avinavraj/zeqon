import crypto from 'node:crypto';
import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type {
  benchmarkPatchSchema,
  benchmarkSchema,
} from './benchmarks.schema';
import {
  assertIdOwnedOrAvailable,
  getUserTimeZone,
  isEntityOwnedByUser,
  resolveMonthKey,
} from '../../lib/repoHelpers';

export type BenchmarkInput = z.infer<typeof benchmarkSchema>;
export type BenchmarkPatchInput = z.infer<typeof benchmarkPatchSchema>;

export async function createBenchmarkEntity(
  uid: string,
  b: BenchmarkInput
): Promise<{ status: 200 | 201 } | { status: 400 | 409; error: string }> {
  await ensureSchema();
  if (!(await assertIdOwnedOrAvailable('benchmarks', b.id, uid))) {
    return { status: 409, error: 'Resource identifier conflict.' };
  }
  if (b.goalId && !(await isEntityOwnedByUser('goals', b.goalId, uid))) {
    return { status: 400, error: 'Referenced goal not found.' };
  }
  const userTz = await getUserTimeZone(uid);
  const monthKey = resolveMonthKey(b.monthKey, undefined, userTz);
  const insertRes = await query<{ id: string }>(
    `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step, month_key, goal_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (id) DO NOTHING
     RETURNING id`,
    [b.id, uid, b.pillar, b.metric, b.unit, b.current, b.target, b.actionStep, monthKey, b.goalId || null]
  );
  if ((insertRes.rowCount ?? 0) === 0) {
    const existing = await query<{ user_id: string }>(
      'SELECT user_id FROM benchmarks WHERE id = $1 LIMIT 1',
      [b.id]
    );
    if (existing.rows[0]?.user_id === uid) {
      return { status: 200 };
    }
    return { status: 409, error: 'Resource identifier conflict.' };
  }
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

  const idMap = new Map<string, string>();
  for (const pair of items ?? []) {
    idMap.set(pair.sourceId, pair.newId);
  }

  const client = await getPool().connect();
  let copiedCount = 0;
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const sourceRes = await client.query<{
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
      await client.query('COMMIT');
      return { status: 200, copiedCount: 0 };
    }

    const existingRes = await client.query<{ pillar: string; metric: string }>(
      `SELECT pillar, metric FROM benchmarks WHERE user_id = $1 AND month_key = $2`,
      [uid, targetMonth]
    );
    const existingKeys = new Set(
      existingRes.rows.map((r) => `${r.pillar}::${r.metric.trim().toLowerCase()}`)
    );

    for (const src of sourceRes.rows) {
      const key = `${src.pillar}::${src.metric.trim().toLowerCase()}`;
      if (existingKeys.has(key)) continue;
      const newId = idMap.get(src.id) || `gap-${crypto.randomUUID()}`;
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
      if ((inserted.rowCount ?? 0) > 0) {
        copiedCount += inserted.rowCount ?? 0;
        existingKeys.add(key);
      }
    }
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200, copiedCount };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function patchBenchmarkEntity(
  uid: string,
  id: string,
  patch: BenchmarkPatchInput
): Promise<{ status: 200 } | { status: 400 | 404; error: string }> {
  await ensureSchema();
  const res = await query<{
    current_value: number;
    target_value: number;
    action_step: string;
    goal_id: string | null;
  }>(
    `SELECT current_value, target_value, action_step, goal_id
     FROM benchmarks WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [id, uid]
  );
  const row = res.rows[0];
  if (!row) return { status: 404, error: 'Benchmark not found.' };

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
    `UPDATE benchmarks
     SET current_value = $3, target_value = $4, action_step = $5, goal_id = $6
     WHERE id = $1 AND user_id = $2`,
    [
      id,
      uid,
      patch.current ?? row.current_value,
      patch.target ?? row.target_value,
      patch.actionStep ?? row.action_step,
      nextGoalId,
    ]
  );
  serverCache.invalidatePrefix('leaderboard:');
  return { status: 200 };
}

export async function deleteBenchmarkEntity(uid: string, id: string): Promise<void> {
  await query('DELETE FROM benchmarks WHERE id = $1 AND user_id = $2', [id, uid]);
  serverCache.invalidatePrefix('leaderboard:');
}
