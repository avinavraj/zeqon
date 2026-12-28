-- Per-user IANA timezone foundation (nullable; defaults safely to UTC until user/client sets one)
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS timezone TEXT;
