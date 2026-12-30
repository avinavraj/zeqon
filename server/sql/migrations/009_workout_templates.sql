-- Reusable user-scoped workout templates (e.g., Push A, Pull B, Morning Mobility)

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
