-- 011_row_level_security.sql
-- Defense-in-depth Row Level Security (RLS) across all user-scoped tables.
--
-- Design:
-- * Enables RLS on every table containing user-owned rows so non-owner roles
--   (e.g., future least-privilege app roles, PostgREST, Neon Data API) cannot
--   read or mutate another user's rows unless transaction-local
--   `app.current_user_id` matches `user_id` (set via `withRlsUser()` in db.ts).
-- * Does NOT apply FORCE ROW LEVEL SECURITY yet so the existing table-owner
--   backend role continues serving cross-user system flows (login, signup,
--   global leaderboard, public profile, scheduled backups) cleanly.
-- * Policies are idempotent (DROP POLICY IF EXISTS before CREATE POLICY).

DO $$
DECLARE
  tbl TEXT;
  user_owned_tables TEXT[] := ARRAY[
    'sessions',
    'password_reset_tokens',
    'user_settings',
    'habits',
    'habit_logs',
    'habit_misses',
    'habit_floor_logs',
    'habit_shield_logs',
    'habit_triggers',
    'urge_surfs',
    'workouts',
    'workout_templates',
    'goals',
    'benchmarks',
    'todos',
    'daily_calibrations',
    'focus_sessions',
    'media_uploads',
    'user_backups'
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

-- Users table: each user can only access their own row when RLS is active
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_self ON users;
CREATE POLICY tenant_self ON users
  USING (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- SECURITY DEFINER helper prevents Postgres 42P17 infinite recursion when
-- squad_members policies query membership for the active RLS user.
CREATE OR REPLACE FUNCTION public.current_rls_squad_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT squad_id
  FROM public.squad_members
  WHERE user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
$$;

-- Squad tables: scoped to active squad membership when RLS is active
ALTER TABLE squad_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS squad_member_read ON squad_members;
CREATE POLICY squad_member_read ON squad_members
  FOR SELECT
  USING (squad_id IN (SELECT public.current_rls_squad_ids()));
DROP POLICY IF EXISTS squad_member_write ON squad_members;
CREATE POLICY squad_member_write ON squad_members
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

ALTER TABLE squads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS squad_read ON squads;
CREATE POLICY squad_read ON squads
  FOR SELECT
  USING (id IN (SELECT public.current_rls_squad_ids()));

ALTER TABLE squad_quests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS squad_quest_access ON squad_quests;
CREATE POLICY squad_quest_access ON squad_quests
  USING (squad_id IN (SELECT public.current_rls_squad_ids()))
  WITH CHECK (squad_id IN (SELECT public.current_rls_squad_ids()));

ALTER TABLE squad_nudges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS squad_nudge_read ON squad_nudges;
CREATE POLICY squad_nudge_read ON squad_nudges
  FOR SELECT
  USING (
    from_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR to_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );
DROP POLICY IF EXISTS squad_nudge_insert ON squad_nudges;
CREATE POLICY squad_nudge_insert ON squad_nudges
  FOR INSERT
  WITH CHECK (
    from_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );
