import { createRealtime, rawSql, type RealtimeDirectServer, type RawSqlQuery } from '@neon/realtime/server';
import { getDbName } from './db.js';

let realtimeInstance: RealtimeDirectServer<RawSqlQuery<unknown>> | null = null;

export function isRealtimeConfigured(): boolean {
  return Boolean(
    process.env.NEON_REALTIME_URL &&
      process.env.NEON_REALTIME_URL.trim() &&
      process.env.NEON_REALTIME_SECRET &&
      process.env.NEON_REALTIME_SECRET.trim()
  );
}

export function getRealtime(): RealtimeDirectServer<RawSqlQuery<unknown>> {
  if (!isRealtimeConfigured()) {
    const err = new Error('Realtime service is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  if (!realtimeInstance) {
    realtimeInstance = createRealtime({
      secret: process.env.NEON_REALTIME_SECRET!.trim(),
      db: getDbName(),
      url: process.env.NEON_REALTIME_URL!.trim(),
    });
  }
  return realtimeInstance;
}

export function userNudgesQuery(userId: string) {
  return rawSql(
    `SELECT id, from_user_id, to_user_id, created_at
     FROM squad_nudges
     WHERE to_user_id = $1::uuid
     ORDER BY created_at DESC
     LIMIT 20`,
    [userId]
  );
}

export function userHabitsQuery(userId: string) {
  return rawSql(
    `SELECT id, title, pillar, xp, target_days_per_week
     FROM habits
     WHERE user_id = $1::uuid
     ORDER BY created_at DESC`,
    [userId]
  );
}
