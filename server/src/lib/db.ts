import fs from 'node:fs';
import path from 'node:path';
import { attachDatabasePool } from '@vercel/functions';
import pg, { type Pool, type QueryResult, type QueryResultRow } from 'pg';

const { Pool: PgPool, Client: PgClient } = pg;

const SCHEMA_CANDIDATES = [
  path.resolve(__dirname, '../../sql/schema.sql'),
  path.resolve(__dirname, '../sql/schema.sql'),
  path.resolve(process.cwd(), 'sql/schema.sql'),
  path.resolve(process.cwd(), 'server/sql/schema.sql'),
];

const FALLBACK_SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  handle TEXT UNIQUE NOT NULL,
  avatar_key TEXT,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_key TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  csrf_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS squads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Inner Circle 4',
  invite_code TEXT UNIQUE NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS squad_members (
  squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (squad_id, user_id)
);
ALTER TABLE squad_members ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'member';
CREATE TABLE IF NOT EXISTS user_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark',
  daily_xp_target INTEGER NOT NULL DEFAULT 240,
  primary_practice TEXT NOT NULL DEFAULT 'both',
  active_pillars JSONB NOT NULL DEFAULT '["physical","mental","business","skill","discipline","productivity"]'::jsonb,
  pillar_configs JSONB NOT NULL DEFAULT '{}'::jsonb,
  nudge_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  compact_sidebar BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  pillar TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 25,
  target_days_per_week INTEGER NOT NULL DEFAULT 6,
  cue TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE habits ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS created_date DATE;
CREATE TABLE IF NOT EXISTS habit_logs (
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_date DATE NOT NULL,
  PRIMARY KEY (habit_id, completed_date)
);
CREATE TABLE IF NOT EXISTS habit_misses (
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  missed_date DATE NOT NULL,
  PRIMARY KEY (habit_id, missed_date)
);
CREATE TABLE IF NOT EXISTS workouts (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('calisthenics', 'yoga')),
  pillar TEXT NOT NULL,
  date_iso DATE NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 30,
  intensity TEXT NOT NULL DEFAULT 'high',
  xp_earned INTEGER NOT NULL DEFAULT 60,
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  pillar TEXT NOT NULL,
  target_date DATE NOT NULL,
  xp_reward INTEGER NOT NULL DEFAULT 200,
  milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS benchmarks (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pillar TEXT NOT NULL,
  metric TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'hrs',
  current_value DOUBLE PRECISION NOT NULL DEFAULT 0,
  target_value DOUBLE PRECISION NOT NULL DEFAULT 10,
  action_step TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS squad_nudges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS media_uploads (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL,
  object_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'attachment',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS todos (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  horizon TEXT NOT NULL DEFAULT 'daily' CHECK (horizon IN ('daily', 'weekly', 'monthly', 'yearly', 'lifetime')),
  pillar TEXT NOT NULL DEFAULT 'productivity',
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  done BOOLEAN NOT NULL DEFAULT FALSE,
  due_date DATE,
  scheduled_time TEXT,
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE todos ADD COLUMN IF NOT EXISTS scheduled_time TEXT;
ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_horizon_check;
ALTER TABLE todos ADD CONSTRAINT todos_horizon_check CHECK (horizon IN ('daily', 'weekly', 'monthly', 'yearly', 'lifetime'));
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_habits_user ON habits(user_id);
CREATE INDEX IF NOT EXISTS idx_habit_logs_user_date ON habit_logs(user_id, completed_date);
CREATE INDEX IF NOT EXISTS idx_habit_misses_user_date ON habit_misses(user_id, missed_date);
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts(user_id, date_iso);
CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id);
CREATE INDEX IF NOT EXISTS idx_benchmarks_user ON benchmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_media_uploads_user ON media_uploads(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_todos_user ON todos(user_id);
`;

function loadSchemaSql(): string {
  for (const candidate of SCHEMA_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  return FALLBACK_SCHEMA_SQL;
}

let pool: Pool | null = null;
let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

function formatConnectionString(raw: string | undefined): string {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (url.includes('localhost') || url.includes('127.0.0.1')) return url;
  return url.includes('sslmode=require')
    ? url.replace('sslmode=require', 'sslmode=verify-full')
    : url;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getDbName(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return 'neondb';
  try {
    const parsed = new URL(raw);
    const name = parsed.pathname.replace(/^\/+/, '');
    return name || 'neondb';
  } catch {
    return 'neondb';
  }
}

export function getPool(): Pool {
  if (!isDbConfigured()) {
    const err = new Error('Database service is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  if (!pool) {
    const connectionString = formatConnectionString(process.env.DATABASE_URL);
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');
    pool = new PgPool({
      connectionString,
      ssl: isLocal ? false : undefined,
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
    });
    pool.on('error', (err: Error) => {
      console.error('Postgres pool idle error:', err.message);
    });
    if (process.env.VERCEL) {
      attachDatabasePool(pool);
    }
  }
  return pool;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        const probe = await getPool().query<{ ready: boolean }>(
          `SELECT (
             to_regclass('public.media_uploads') IS NOT NULL
             AND to_regclass('public.todos') IS NOT NULL
             AND to_regclass('public.habit_misses') IS NOT NULL
             AND EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public'
                 AND table_name = 'habits'
                 AND column_name = 'sort_order'
             )
             AND EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public'
                 AND table_name = 'habits'
                 AND column_name = 'created_date'
             )
             AND EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_schema = 'public'
                 AND table_name = 'todos'
                 AND column_name = 'scheduled_time'
             )
             AND EXISTS (
               SELECT 1 FROM pg_constraint
               WHERE conname = 'todos_horizon_check'
                 AND pg_get_constraintdef(oid) LIKE '%daily%'
             )
           ) AS ready`
        );
        if (probe.rows[0]?.ready) {
          schemaReady = true;
          return;
        }
      } catch {
        // Fall through to full schema bootstrap if fast probe cannot run
      }

      const sql = loadSchemaSql();
      const directRaw =
        process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
      const directUrl = formatConnectionString(directRaw);
      const isLocal =
        directUrl.includes('localhost') || directUrl.includes('127.0.0.1');

      const client = new PgClient({
        connectionString: directUrl,
        ssl: isLocal ? false : undefined,
      });
      await client.connect();
      try {
        await client.query(sql);
        schemaReady = true;
      } finally {
        await client.end();
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  const msg = String(e.message || '');
  return (
    e.code === 'ECONNRESET' ||
    e.code === 'ETIMEDOUT' ||
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('socket disconnected')
  );
}

export async function query<R extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<R>> {
  await ensureSchema();
  try {
    return await getPool().query<R>(text, params);
  } catch (err) {
    const isReadQuery = /^\s*SELECT\b/i.test(text);
    if (isReadQuery && isTransientDbError(err)) {
      return await getPool().query<R>(text, params);
    }
    throw err;
  }
}
