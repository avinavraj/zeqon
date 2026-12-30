-- Per-user versioned backup snapshots (latest state recovery & audit safety net)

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
