-- Zeqon Relational Schema Snapshot for Lakebase Postgres on Neon
-- Mirrors cumulative migrations 001–010. Apply via `npm run db:migrate` (or AUTO_MIGRATE_ON_BOOT=true).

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
  timezone TEXT,
  bio TEXT,
  social_links JSONB NOT NULL DEFAULT '[]'::jsonb,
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
ALTER TABLE habits ADD COLUMN IF NOT EXISTS created_date DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'UTC')::date);
ALTER TABLE habits ADD COLUMN IF NOT EXISTS month_key TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
ALTER TABLE habits ADD COLUMN IF NOT EXISTS lineage_id TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS habit_type TEXT NOT NULL DEFAULT 'build';
ALTER TABLE habits ADD COLUMN IF NOT EXISTS floor_version TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'anytime';
ALTER TABLE habits ADD COLUMN IF NOT EXISTS anchor_habit_id TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS goal_id TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS linked_workout_category TEXT;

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
  duration_min INTEGER NOT NULL DEFAULT 20,
  intensity TEXT NOT NULL DEFAULT 'high',
  xp_earned INTEGER NOT NULL DEFAULT 80,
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
  month_key TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM'),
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
  month_key TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM'),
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
ALTER TABLE todos ADD COLUMN IF NOT EXISTS month_key TEXT;
ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_horizon_check;
ALTER TABLE todos ADD CONSTRAINT todos_horizon_check CHECK (horizon IN ('daily', 'weekly', 'monthly', 'yearly', 'lifetime'));

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_reset_tokens_user ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_habits_user ON habits(user_id);
CREATE INDEX IF NOT EXISTS idx_habits_user_month ON habits(user_id, month_key);
CREATE INDEX IF NOT EXISTS idx_habits_user_lineage ON habits(user_id, lineage_id);
CREATE INDEX IF NOT EXISTS idx_habit_logs_user_date ON habit_logs(user_id, completed_date);
CREATE INDEX IF NOT EXISTS idx_habit_misses_user_date ON habit_misses(user_id, missed_date);
CREATE INDEX IF NOT EXISTS idx_workouts_user_date ON workouts(user_id, date_iso);
CREATE INDEX IF NOT EXISTS idx_todos_user ON todos(user_id);
CREATE INDEX IF NOT EXISTS idx_todos_user_month ON todos(user_id, month_key);
CREATE INDEX IF NOT EXISTS idx_goals_user ON goals(user_id);
CREATE INDEX IF NOT EXISTS idx_goals_user_month ON goals(user_id, month_key);
CREATE INDEX IF NOT EXISTS idx_benchmarks_user ON benchmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_benchmarks_user_month ON benchmarks(user_id, month_key);
CREATE INDEX IF NOT EXISTS idx_media_uploads_user ON media_uploads(user_id, created_at DESC);

CREATE UNLOGGED TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 1,
  reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_reset ON rate_limit_buckets(reset_at);

ALTER TABLE todos ADD COLUMN IF NOT EXISTS goal_id TEXT;
ALTER TABLE benchmarks ADD COLUMN IF NOT EXISTS goal_id TEXT;

CREATE TABLE IF NOT EXISTS habit_floor_logs (
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_date DATE NOT NULL,
  PRIMARY KEY (habit_id, completed_date)
);

CREATE TABLE IF NOT EXISTS habit_shield_logs (
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shield_date DATE NOT NULL,
  PRIMARY KEY (habit_id, shield_date)
);

CREATE TABLE IF NOT EXISTS habit_triggers (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_key DATE NOT NULL,
  mood TEXT NOT NULL,
  cue_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS urge_surfs (
  id TEXT PRIMARY KEY,
  habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration_sec INTEGER NOT NULL DEFAULT 60,
  date_key DATE NOT NULL,
  xp_earned INTEGER NOT NULL DEFAULT 15,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_calibrations (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date_key DATE NOT NULL,
  morning_intention TEXT,
  non_negotiable_todo_id TEXT,
  evening_energy INTEGER,
  evening_mood INTEGER,
  evening_reflection TEXT,
  sleep_hours DOUBLE PRECISION,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, date_key)
);

CREATE TABLE IF NOT EXISTS squad_quests (
  id TEXT PRIMARY KEY,
  squad_id UUID NOT NULL REFERENCES squads(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  metric_type TEXT NOT NULL CHECK (metric_type IN ('habit_rate', 'workout_count', 'xp_total', 'active_days')),
  target_value INTEGER NOT NULL DEFAULT 10,
  week_start DATE NOT NULL,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'pomodoro',
  duration_min INTEGER NOT NULL DEFAULT 25,
  linked_todo_id TEXT,
  linked_habit_id TEXT,
  pillar TEXT NOT NULL DEFAULT 'productivity',
  date_key DATE NOT NULL,
  xp_earned INTEGER NOT NULL DEFAULT 20,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_habit_floor_logs_user_date ON habit_floor_logs(user_id, completed_date);
CREATE INDEX IF NOT EXISTS idx_habit_shield_logs_user_date ON habit_shield_logs(user_id, shield_date);
CREATE INDEX IF NOT EXISTS idx_habit_triggers_user ON habit_triggers(user_id, habit_id);
CREATE INDEX IF NOT EXISTS idx_urge_surfs_user ON urge_surfs(user_id, date_key);
CREATE INDEX IF NOT EXISTS idx_daily_calibrations_user ON daily_calibrations(user_id, date_key DESC);
CREATE INDEX IF NOT EXISTS idx_squad_quests_squad ON squad_quests(squad_id, week_start DESC);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user ON focus_sessions(user_id, date_key DESC);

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

-- Composite FKs ensuring habit child rows can never reference another user's habit
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_logs_habit_user') THEN
    ALTER TABLE habit_logs
      ADD CONSTRAINT fk_habit_logs_habit_user
      FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_misses_habit_user') THEN
    ALTER TABLE habit_misses
      ADD CONSTRAINT fk_habit_misses_habit_user
      FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_floor_logs_habit_user') THEN
    ALTER TABLE habit_floor_logs
      ADD CONSTRAINT fk_habit_floor_logs_habit_user
      FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_shield_logs_habit_user') THEN
    ALTER TABLE habit_shield_logs
      ADD CONSTRAINT fk_habit_shield_logs_habit_user
      FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_habit_triggers_habit_user') THEN
    ALTER TABLE habit_triggers
      ADD CONSTRAINT fk_habit_triggers_habit_user
      FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_urge_surfs_habit_user') THEN
    ALTER TABLE urge_surfs
      ADD CONSTRAINT fk_urge_surfs_habit_user
      FOREIGN KEY (habit_id, user_id) REFERENCES habits (id, user_id) ON DELETE CASCADE;
  END IF;
END $$;

-- CHECK constraints for domain invariants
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

-- Row Level Security (011_row_level_security.sql)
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
