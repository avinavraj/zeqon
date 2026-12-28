-- Monthly data isolation: separate habits, benchmarks, goals, and scoped todos by YYYY-MM month_key
-- Backfills all existing records cleanly into their originating month (>= '2026-12') so year-end rollover never mutates past data.

ALTER TABLE habits ADD COLUMN IF NOT EXISTS month_key TEXT;
ALTER TABLE habits ADD COLUMN IF NOT EXISTS lineage_id TEXT;

UPDATE habits
SET month_key = GREATEST(
  '2026-12',
  COALESCE(
    TO_CHAR(created_date, 'YYYY-MM'),
    TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'),
    '2026-12'
  )
)
WHERE month_key IS NULL OR month_key = '';

UPDATE habits
SET lineage_id = id
WHERE lineage_id IS NULL OR lineage_id = '';

ALTER TABLE habits ALTER COLUMN month_key SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
ALTER TABLE habits ALTER COLUMN month_key SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_habits_user_month ON habits(user_id, month_key);
CREATE INDEX IF NOT EXISTS idx_habits_user_lineage ON habits(user_id, lineage_id);

ALTER TABLE benchmarks ADD COLUMN IF NOT EXISTS month_key TEXT;

UPDATE benchmarks
SET month_key = GREATEST(
  '2026-12',
  COALESCE(
    TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'),
    '2026-12'
  )
)
WHERE month_key IS NULL OR month_key = '';

ALTER TABLE benchmarks ALTER COLUMN month_key SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
ALTER TABLE benchmarks ALTER COLUMN month_key SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_benchmarks_user_month ON benchmarks(user_id, month_key);

ALTER TABLE goals ADD COLUMN IF NOT EXISTS month_key TEXT;

UPDATE goals
SET month_key = GREATEST(
  '2026-12',
  COALESCE(
    TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'),
    '2026-12'
  )
)
WHERE month_key IS NULL OR month_key = '';

ALTER TABLE goals ALTER COLUMN month_key SET DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
ALTER TABLE goals ALTER COLUMN month_key SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_goals_user_month ON goals(user_id, month_key);

ALTER TABLE todos ADD COLUMN IF NOT EXISTS month_key TEXT;

UPDATE todos
SET month_key = GREATEST(
  '2026-12',
  COALESCE(
    TO_CHAR(due_date, 'YYYY-MM'),
    TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM'),
    '2026-12'
  )
)
WHERE (month_key IS NULL OR month_key = '')
  AND horizon IN ('daily', 'weekly', 'monthly');

CREATE INDEX IF NOT EXISTS idx_todos_user_month ON todos(user_id, month_key);
