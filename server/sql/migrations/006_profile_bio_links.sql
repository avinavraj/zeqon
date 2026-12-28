-- Profile bio (up to 400 chars enforced by API) and quick social links (up to 6 http/https URLs)
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS social_links JSONB NOT NULL DEFAULT '[]'::jsonb;
