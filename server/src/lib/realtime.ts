import { getDbName } from './db';

interface RealtimeServerInstance {
  seal(input: { query: unknown }): Promise<unknown>;
}

interface RealtimeServerModule {
  createRealtime(options: {
    secret: string;
    db: string;
    url?: string;
  }): RealtimeServerInstance;
  rawSql(sql: string, params?: unknown[]): unknown;
}

let realtimeModulePromise: Promise<RealtimeServerModule> | null = null;
let realtimeInstance: RealtimeInstance | null = null;
type RealtimeInstance = RealtimeServerInstance;

async function loadRealtimeModule(): Promise<RealtimeServerModule> {
  if (!realtimeModulePromise) {
    // Literal module specifier so @vercel/nft statically traces @neon/realtime into /var/task/node_modules
    // @ts-expect-error -- package.json exports subpath resolved by Node 22+ / bundler at runtime
    realtimeModulePromise = import('@neon/realtime/server') as Promise<RealtimeServerModule>;
  }
  return realtimeModulePromise;
}

export function isRealtimeConfigured(): boolean {
  return Boolean(
    process.env.NEON_REALTIME_URL &&
      process.env.NEON_REALTIME_URL.trim() &&
      process.env.NEON_REALTIME_SECRET &&
      process.env.NEON_REALTIME_SECRET.trim()
  );
}

export async function getRealtime(): Promise<RealtimeServerInstance> {
  if (!isRealtimeConfigured()) {
    const err = new Error('Realtime service is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  const mod = await loadRealtimeModule();
  if (!realtimeInstance) {
    realtimeInstance = mod.createRealtime({
      secret: process.env.NEON_REALTIME_SECRET!.trim(),
      db: getDbName(),
      url: process.env.NEON_REALTIME_URL!.trim(),
    });
  }
  return realtimeInstance;
}

export async function sealUserNudgesQuery(userId: string): Promise<unknown> {
  const mod = await loadRealtimeModule();
  const realtime = await getRealtime();
  const query = mod.rawSql(
    `SELECT id, from_user_id, to_user_id, created_at
     FROM squad_nudges
     WHERE to_user_id = $1::uuid
     ORDER BY created_at DESC
     LIMIT 20`,
    [userId]
  );
  return realtime.seal({ query });
}

export async function sealUserHabitsQuery(userId: string): Promise<unknown> {
  const mod = await loadRealtimeModule();
  const realtime = await getRealtime();
  const query = mod.rawSql(
    `SELECT id, title, pillar, xp, target_days_per_week
     FROM habits
     WHERE user_id = $1::uuid
     ORDER BY created_at DESC`,
    [userId]
  );
  return realtime.seal({ query });
}
