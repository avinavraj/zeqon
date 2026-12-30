-- 010: Database-level integrity hardening, composite FKs, unique indexes, CHECK constraints & missing perf indexes

-- 1. Unique constraints & functional indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_handle_lower ON users (LOWER(handle));
CREATE UNIQUE INDEX IF NOT EXISTS uq_squad_members_user_id ON squad_members (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_media_uploads_object_key ON media_uploads (object_key);
CREATE UNIQUE INDEX IF NOT EXISTS uq_habits_id_user_id ON habits (id, user_id);

-- 2. Missing performance indexes
CREATE INDEX IF NOT EXISTS idx_squad_nudges_pair_created ON squad_nudges (from_user_id, to_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_squad_nudges_to_created ON squad_nudges (to_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_focus_sessions_user_completed ON focus_sessions (user_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_habit_triggers_user_created ON habit_triggers (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_urge_surfs_user_created ON urge_surfs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_backups_user_created_id ON user_backups (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_todos_user_done_due ON todos (user_id, done, due_date);

-- 3. Composite FKs ensuring habit child rows can never reference another user's habit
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

-- 4. CHECK constraints for domain invariants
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
