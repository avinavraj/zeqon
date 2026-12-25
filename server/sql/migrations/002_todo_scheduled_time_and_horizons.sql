ALTER TABLE todos ADD COLUMN IF NOT EXISTS scheduled_time TEXT;
ALTER TABLE todos DROP CONSTRAINT IF EXISTS todos_horizon_check;
ALTER TABLE todos ADD CONSTRAINT todos_horizon_check CHECK (horizon IN ('daily', 'weekly', 'monthly', 'yearly', 'lifetime'));
