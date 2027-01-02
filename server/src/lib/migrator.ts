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
    fallbackSql: '',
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
  {
    version: '007',
    name: 'rewire_os_upgrades',
    filename: '007_rewire_os_upgrades.sql',
    fallbackSql: `
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS habit_type TEXT NOT NULL DEFAULT 'build';
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS floor_version TEXT;
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'anytime';
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS anchor_habit_id TEXT;
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS goal_id TEXT;
      ALTER TABLE habits ADD COLUMN IF NOT EXISTS linked_workout_category TEXT;
      ALTER TABLE todos ADD COLUMN IF NOT EXISTS goal_id TEXT;
      ALTER TABLE benchmarks ADD COLUMN IF NOT EXISTS goal_id TEXT;
      CREATE TABLE IF NOT EXISTS habit_floor_logs (habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, completed_date DATE NOT NULL, PRIMARY KEY (habit_id, completed_date));
      CREATE TABLE IF NOT EXISTS habit_shield_logs (habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, shield_date DATE NOT NULL, PRIMARY KEY (habit_id, shield_date));
      CREATE TABLE IF NOT EXISTS habit_triggers (id TEXT PRIMARY KEY, habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, date_key DATE NOT NULL, mood TEXT NOT NULL, cue_note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE TABLE IF NOT EXISTS urge_surfs (id TEXT PRIMARY KEY, habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, duration_sec INTEGER NOT NULL DEFAULT 60, date_key DATE NOT NULL, xp_earned INTEGER NOT NULL DEFAULT 15, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE TABLE IF NOT EXISTS daily_calibrations (user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, date_key DATE NOT NULL, morning_intention TEXT, non_negotiable_todo_id TEXT, evening_energy INTEGER, evening_mood INTEGER, evening_reflection TEXT, sleep_hours DOUBLE PRECISION, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (user_id, date_key));
      CREATE TABLE IF NOT EXISTS squad_quests (id TEXT PRIMARY KEY, squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE, title TEXT NOT NULL, metric_type TEXT NOT NULL CHECK (metric_type IN ('habit_rate', 'workout_count', 'xp_total', 'active_days')), target_value INTEGER NOT NULL DEFAULT 10, week_start DATE NOT NULL, created_by UUID REFERENCES users(id) ON DELETE SET NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE TABLE IF NOT EXISTS focus_sessions (id TEXT PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'pomodoro', duration_min INTEGER NOT NULL DEFAULT 25, linked_todo_id TEXT, linked_habit_id TEXT, pillar TEXT NOT NULL DEFAULT 'productivity', date_key DATE NOT NULL, xp_earned INTEGER NOT NULL DEFAULT 20, completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      CREATE INDEX IF NOT EXISTS idx_habit_floor_logs_user_date ON habit_floor_logs(user_id, completed_date);
      CREATE INDEX IF NOT EXISTS idx_habit_shield_logs_user_date ON habit_shield_logs(user_id, shield_date);
      CREATE INDEX IF NOT EXISTS idx_habit_triggers_user ON habit_triggers(user_id, habit_id);
      CREATE INDEX IF NOT EXISTS idx_urge_surfs_user ON urge_surfs(user_id, date_key);
      CREATE INDEX IF NOT EXISTS idx_daily_calibrations_user ON daily_calibrations(user_id, date_key DESC);
      CREATE INDEX IF NOT EXISTS idx_squad_quests_squad ON squad_quests(squad_id, week_start DESC);
      CREATE INDEX IF NOT EXISTS idx_focus_sessions_user ON focus_sessions(user_id, date_key DESC);
    `,
  },
  {
    version: '008',
    name: 'user_backups',
    filename: '008_user_backups.sql',
    fallbackSql: `
      CREATE TABLE IF NOT EXISTS user_backups (
        id TEXT PRIMARY KEY,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        reason TEXT NOT NULL DEFAULT 'manual',
        schema_version INTEGER NOT NULL DEFAULT 2,
        summary JSONB NOT NULL DEFAULT '{}'::jsonb,
        payload JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_user_backups_user_created ON user_backups(user_id, created_at DESC);
    `,
  },
  {
    version: '009',
    name: 'workout_templates',
    filename: '009_workout_templates.sql',
    fallbackSql: `
      CREATE TABLE IF NOT EXISTS workout_templates (
        id TEXT PRIMARY KEY,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('calisthenics', 'yoga')),
        pillar TEXT NOT NULL DEFAULT 'physical',
        duration_min INTEGER NOT NULL DEFAULT 35,
        intensity TEXT NOT NULL DEFAULT 'high',
        exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_workout_templates_user ON workout_templates(user_id, created_at DESC);
    `,
  },
  {
    version: '010',
    name: 'integrity_hardening',
    filename: '010_integrity_hardening.sql',
    fallbackSql: `
      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_handle_lower ON users (LOWER(handle));
      CREATE UNIQUE INDEX IF NOT EXISTS uq_squad_members_user_id ON squad_members (user_id);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_media_uploads_object_key ON media_uploads (object_key);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_habits_id_user_id ON habits (id, user_id);
      CREATE INDEX IF NOT EXISTS idx_squad_nudges_pair_created ON squad_nudges (from_user_id, to_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_squad_nudges_to_created ON squad_nudges (to_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_completed ON focus_sessions (user_id, completed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_habit_triggers_user_created ON habit_triggers (user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_urge_surfs_user_created ON urge_surfs (user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_user_backups_user_created_id ON user_backups (user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS idx_todos_user_done_due ON todos (user_id, done, due_date);
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_logs_habit_user') THEN
          ALTER TABLE habit_logs ADD CONSTRAINT fk_habit_logs_habit_user FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_misses_habit_user') THEN
          ALTER TABLE habit_misses ADD CONSTRAINT fk_habit_misses_habit_user FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_floor_logs_habit_user') THEN
          ALTER TABLE habit_floor_logs ADD CONSTRAINT fk_habit_floor_logs_habit_user FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_shield_logs_habit_user') THEN
          ALTER TABLE habit_shield_logs ADD CONSTRAINT fk_habit_shield_logs_habit_user FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_triggers_habit_user') THEN
          ALTER TABLE habit_triggers ADD CONSTRAINT fk_habit_triggers_habit_user FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_urge_surfs_habit_user') THEN
          ALTER TABLE urge_surfs ADD CONSTRAINT fk_urge_surfs_habit_user FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
        END IF;
      END $$;
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_habits_habit_type') THEN
          ALTER TABLE habits ADD CONSTRAINT chk_habits_habit_type CHECK (habit_type IN ('build', 'break'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_habits_phase') THEN
          ALTER TABLE habits ADD CONSTRAINT chk_habits_phase CHECK (phase IN ('morning', 'work', 'evening', 'anytime'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_habits_target_days') THEN
          ALTER TABLE habits ADD CONSTRAINT chk_habits_target_days CHECK (target_days_per_week BETWEEN 1 AND 7);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_habits_xp_nonneg') THEN
          ALTER TABLE habits ADD CONSTRAINT chk_habits_xp_nonneg CHECK (xp >= 0);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_habits_linked_cat') THEN
          ALTER TABLE habits ADD CONSTRAINT chk_habits_linked_cat CHECK (linked_workout_category IS NULL OR linked_workout_category IN ('calisthenics', 'yoga'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_workouts_duration_range') THEN
          ALTER TABLE workouts ADD CONSTRAINT chk_workouts_duration_range CHECK (duration_min > 0 AND duration_min <= 600);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_workout_templates_duration_range') THEN
          ALTER TABLE workout_templates ADD CONSTRAINT chk_workout_templates_duration_range CHECK (duration_min > 0 AND duration_min <= 600);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_goals_status') THEN
          ALTER TABLE goals ADD CONSTRAINT chk_goals_status CHECK (status IN ('active', 'completed'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_benchmarks_values') THEN
          ALTER TABLE benchmarks ADD CONSTRAINT chk_benchmarks_values CHECK (current_value >= 0 AND target_value > 0);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_daily_calibrations_energy') THEN
          ALTER TABLE daily_calibrations ADD CONSTRAINT chk_daily_calibrations_energy CHECK (evening_energy IS NULL OR evening_energy BETWEEN 1 AND 5);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_daily_calibrations_mood') THEN
          ALTER TABLE daily_calibrations ADD CONSTRAINT chk_daily_calibrations_mood CHECK (evening_mood IS NULL OR evening_mood BETWEEN 1 AND 5);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_daily_calibrations_sleep') THEN
          ALTER TABLE daily_calibrations ADD CONSTRAINT chk_daily_calibrations_sleep CHECK (sleep_hours IS NULL OR sleep_hours BETWEEN 0 AND 24);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_focus_sessions_mode') THEN
          ALTER TABLE focus_sessions ADD CONSTRAINT chk_focus_sessions_mode CHECK (mode IN ('pomodoro', 'deep', 'custom'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_focus_sessions_duration') THEN
          ALTER TABLE focus_sessions ADD CONSTRAINT chk_focus_sessions_duration CHECK (duration_min BETWEEN 1 AND 180);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_urge_surfs_duration') THEN
          ALTER TABLE urge_surfs ADD CONSTRAINT chk_urge_surfs_duration CHECK (duration_sec BETWEEN 10 AND 1800);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_settings_theme') THEN
          ALTER TABLE user_settings ADD CONSTRAINT chk_user_settings_theme CHECK (theme IN ('dark', 'light'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_settings_practice') THEN
          ALTER TABLE user_settings ADD CONSTRAINT chk_user_settings_practice CHECK (primary_practice IN ('both', 'calisthenics', 'yoga'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_user_settings_target') THEN
          ALTER TABLE user_settings ADD CONSTRAINT chk_user_settings_target CHECK (daily_xp_target BETWEEN 50 AND 2000);
        END IF;
      END $$;
    `,
  },
  {
    version: '011',
    name: 'row_level_security',
    filename: '011_row_level_security.sql',
    fallbackSql: `
      DO $$
      DECLARE
        tbl TEXT;
        user_owned_tables TEXT[] := ARRAY[
          'sessions','password_reset_tokens','user_settings','habits','habit_logs',
          'habit_misses','habit_floor_logs','habit_shield_logs','habit_triggers',
          'urge_surfs','workouts','workout_templates','goals','benchmarks','todos',
          'daily_calibrations','focus_sessions','media_uploads','user_backups'
        ];
      BEGIN
        FOREACH tbl IN ARRAY user_owned_tables LOOP
          EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
          EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
          EXECUTE format(
            'CREATE POLICY tenant_isolation ON %I
               USING (user_id = NULLIF(current_setting(''app.current_user_id'', true), '''')::uuid)
               WITH CHECK (user_id = NULLIF(current_setting(''app.current_user_id'', true), '''')::uuid)',
            tbl
          );
        END LOOP;
      END $$;
      ALTER TABLE users ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS tenant_self ON users;
      CREATE POLICY tenant_self ON users
        USING (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        WITH CHECK (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
      CREATE OR REPLACE FUNCTION public.current_rls_squad_ids()
      RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT squad_id FROM public.squad_members
        WHERE user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
      $$;
      ALTER TABLE squad_members ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS squad_member_read ON squad_members;
      CREATE POLICY squad_member_read ON squad_members FOR SELECT
        USING (squad_id IN (SELECT public.current_rls_squad_ids()));
      DROP POLICY IF EXISTS squad_member_write ON squad_members;
      CREATE POLICY squad_member_write ON squad_members FOR ALL
        USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
        WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
      ALTER TABLE squads ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS squad_read ON squads;
      CREATE POLICY squad_read ON squads FOR SELECT
        USING (id IN (SELECT public.current_rls_squad_ids()));
      ALTER TABLE squad_quests ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS squad_quest_access ON squad_quests;
      CREATE POLICY squad_quest_access ON squad_quests
        USING (squad_id IN (SELECT public.current_rls_squad_ids()))
        WITH CHECK (squad_id IN (SELECT public.current_rls_squad_ids()));
      ALTER TABLE squad_nudges ENABLE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS squad_nudge_read ON squad_nudges;
      CREATE POLICY squad_nudge_read ON squad_nudges FOR SELECT
        USING (
          from_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          OR to_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
        );
      DROP POLICY IF EXISTS squad_nudge_insert ON squad_nudges;
      CREATE POLICY squad_nudge_insert ON squad_nudges FOR INSERT
        WITH CHECK (from_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
    `,
  },
];

export const LATEST_MIGRATION_VERSION =
  MIGRATIONS[MIGRATIONS.length - 1]?.version ?? '010';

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
  await client.query(`SET lock_timeout = '10s'`);
  await client.query(`SET statement_timeout = '60s'`);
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
      const fallback =
        mig.version === '001' ? readSchemaFallbackSql() : mig.fallbackSql;
      const sql = readSqlFile(mig.filename, fallback);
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
