import { createRealtime, rawSql } from '@neon/realtime/server';
import { getDbName } from './db.js';

let realtimeInstance = null;

export function isRealtimeConfigured() {
  return Boolean(
    process.env.NEON_REALTIME_URL &&
      process.env.NEON_REALTIME_URL.trim() &&
      process.env.NEON_REALTIME_SECRET &&
      process.env.NEON_REALTIME_SECRET.trim()
  );
}

export function getRealtime() {
  if (!isRealtimeConfigured()) {
    const err = new Error(
      'Neon Realtime environment variables (NEON_REALTIME_URL, NEON_REALTIME_SECRET) are not configured.'
    );
    err.status = 503;
    throw err;
  }
  if (!realtimeInstance) {
    realtimeInstance = createRealtime({
      secret: process.env.NEON_REALTIME_SECRET.trim(),
      db: getDbName(),
      url: process.env.NEON_REALTIME_URL.trim(),
    });
  }
  return realtimeInstance;
}

export function userNudgesQuery(userId) {
  return rawSql(
    `SELECT id, from_user_id, to_user_id, created_at
     FROM squad_nudges
     WHERE to_user_id = $1::uuid
     ORDER BY created_at DESC
     LIMIT 20`,
    [userId]
  );
}

export function userHabitsQuery(userId) {
  return rawSql(
    `SELECT id, title, pillar, xp, target_days_per_week
     FROM habits
     WHERE user_id = $1::uuid
     ORDER BY created_at DESC`,
    [userId]
  );
}
