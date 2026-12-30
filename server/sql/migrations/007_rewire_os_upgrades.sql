-- Rewire OS Upgrades:
-- - Habit types (build/break), minimum viable floor version, routine phase, anchor stacking, goal linking, workout auto-check
-- - Habit floor logs, streak shields, relapse triggers, urge surf logs
-- - Goal linking for todos & benchmarks
-- - Daily morning/evening calibration rituals
-- - Co-op weekly squad quests
-- - Focus / deep work sessions

ALTER TABLE habits ADD COLUMN IF NOT EXISTS habit_type TEXT NOT NULL DEFAULT 'build';
ALTER TABLE habits ADD COLUMN IF NOT EXISTS floor_version TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS phase TEXT NOT NULL DEFAULT 'anytime';
ALTER TABLE habits ADD COLUMN IF NOT EXISTS anchor_habit_id TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS goal_id TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS linked_workout_category TEXT;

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
