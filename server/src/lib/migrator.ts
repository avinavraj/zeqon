import fs from 'node:fs';
import path from 'node:path';
import type { Client, Pool } from 'pg';
import { logEvent } from './logger';

export interface MigrationDef {
  version: string;
  name: string;
  filename: string;
  fallbackSql: string;
}

const MIGRATION_DIRS = [
  path.resolve(__dirname, '../../sql/migrations'),
  path.resolve(__dirname, '../sql/migrations'),
  path.resolve(process.cwd(), 'sql/migrations'),
  path.resolve(process.cwd(), 'server/sql/migrations'),
];

const SCHEMA_CANDIDATES = [
  path.resolve(__dirname, '../../sql/schema.sql'),
  path.resolve(__dirname, '../sql/schema.sql'),
  path.resolve(process.cwd(), 'sql/schema.sql'),
  path.resolve(process.cwd(), 'server/sql/schema.sql'),
];

function readSqlFile(filename: string, fallback: string): string {
  for (const dir of MIGRATION_DIRS) {
    const full = path.join(dir, filename);
    if (fs.existsSync(full)) {
      return fs.readFileSync(full, 'utf8');
    }
  }
  return fallback;
}

function readSchemaFallbackSql(): string {
  for (const candidate of SCHEMA_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return fs.readFileSync(candidate, 'utf8');
    }
  }
  return '';
}

export const MIGRATIONS: MigrationDef[] = [
  {
    version: '001',
    name: 'initial_schema',
    filename: '001_initial_schema.sql',
    fallbackSql: readSchemaFallbackSql(),
  },
  {
    version: '002',
    name: 'todo_scheduled_time_and_horizons',
    filename: '002_todo_scheduled_time_and_horizons.sql',
    fallbackSql: `
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS scheduled_time TEXT;
      ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_horizon_check;
      ALTER TABLE todos ADD CONSTRAINT todos_horizon_check CHECK (horizon IN ('daily', 'weekly', 'monthly', 'yearly', 'lifetime'));
    `,
  },
  {
    version: '003',
    name: 'rate_limits',
    filename: '003_rate_limits.sql',
    fallbackSql: `
      CREATE UNLOGGED TABLE IF NOT EXISTS rate_limit_buckets (
        bucket_key TEXT PRIMARY KEY,
        hits INTEGER NOT NULL DEFAULT 1,
        reset_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_reset ON rate_limit_buckets(reset_at);
    `,
  },
  {
    version: '004',
    name: 'monthly_scoping',
    filename: '004_monthly_scoping.sql',
    fallbackSql: `
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS month_key TEXT;
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS lineage_id TEXT;
      UPDATE habits SET month_key = GREATEST('2026-12', COALESCE(TO_CHAR(created_date, 'YYYY-MM'), TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'), '2026-12')) WHERE month_key IS NULL OR month_key = '';
      UPDATE habits SET lineage_id = id WHERE lineage_id IS NULL OR lineage_id = '';
      ALTER TABLE habits ALTER COLUMN month_key SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
      ALTER TABLE habits ALTER COLUMN month_key SET NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_habits_user_month ON habits(user_id, month_key);
      CREATE INDEX IF NOT EXISTS idx_habits_user_lineage ON habits(user_id, lineage_id);
      ALTER TABLE benchmarks ADD COLUMN IF NOT EXISTS month_key TEXT;
      UPDATE benchmarks SET month_key = GREATEST('2026-12', COALESCE(TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'), '2026-12')) WHERE month_key IS NULL OR month_key = '';
      ALTER TABLE benchmarks ALTER COLUMN month_key SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
      ALTER TABLE benchmarks ALTER COLUMN month_key SET NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_benchmarks_user_month ON benchmarks(user_id, month_key);
      ALTER TABLE goals ADD COLUMN IF NOT EXISTS month_key TEXT;
      UPDATE goals SET month_key = GREATEST('2026-12', COALESCE(TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'), '2026-12')) WHERE month_key IS NULL OR month_key = '';
      ALTER TABLE goals ALTER COLUMN month_key SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
      ALTER TABLE goals ALTER COLUMN month_key SET NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_goals_user_month ON goals(user_id, month_key);
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS month_key TEXT;
      UPDATE todos SET month_key = GREATEST('2026-12', COALESCE(TO_CHAR(due_date, 'YYYY-MM'), TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'), '2026-12')) WHERE (month_key IS NULL OR month_key = '') AND horizon IN ('daily', 'weekly', 'monthly');
      CREATE INDEX IF NOT EXISTS idx_todos_user_month ON todos(user_id, month_key);
    `,
  },
  {
    version: '005',
    name: 'user_timezone',
    filename: '005_user_timezone.sql',
    fallbackSql: `
      ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS timezone TEXT;
    `,
  },
  {
    version: '006',
    name: 'profile_bio_links',
    filename: '006_profile_bio_links.sql',
    fallbackSql: `
      ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS bio TEXT;
      ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '[]'::jsonb;
    `,
  },
];

export const LATEST_MIGRATION_VERSION =
  MIGRATIONS[MIGRATIONS.length - 1]?.version ?? '006';

export async function isSchemaAtLatest(pool: Pool): Promise<boolean> {
  const res = await pool.query<{ latest_applied: boolean }>(
    `SELECT (
       to_regclass('public.schema_migrations') IS NOT NULL
       AND to_regclass('public.rate_limit_buckets') IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM schema_migrations WHERE version = $1
       )
     ) AS latest_applied`,
    [LATEST_MIGRATION_VERSION]
  );
  return Boolean(res.rows[0]?.latest_applied);
}

const MIGRATION_ADVISORY_LOCK_ID = 87420911234;

export async function applyPendingMigrations(client: Client): Promise<string[]> {
  // Serialize concurrent cold-start migrations across serverless instances
  await client.query(`SELECT pg_advisory_lock($1)`, [MIGRATION_ADVISORY_LOCK_ID]);
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRes = await client.query<{ version: string }>(
      `SELECT version FROM schema_migrations`
    );
    const applied = new Set(appliedRes.rows.map((r) => r.version));
    const newlyApplied: string[] = [];

    for (const mig of MIGRATIONS) {
      if (applied.has(mig.version)) continue;
      const sql = readSqlFile(mig.filename, mig.fallbackSql);
      if (!sql.trim()) {
        throw new Error(`Migration ${mig.version} (${mig.filename}) SQL is empty.`);
      }

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO schema_migrations (version, name) VALUES ($1, $2)
           ON CONFLICT (version) DO NOTHING`,
          [mig.version, mig.name]
        );
        await client.query('COMMIT');
        newlyApplied.push(`${mig.version}_${mig.name}`);
        logEvent('info', 'migration_applied', {
          version: mig.version,
          name: mig.name,
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      }
    }

    return newlyApplied;
  } finally {
    await client
      .query(`SELECT pg_advisory_unlock($1)`, [MIGRATION_ADVISORY_LOCK_ID])
      .catch(() => {});
  }
}
