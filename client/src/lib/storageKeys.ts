export const WORKSPACE_STORAGE_KEY = 'zeqon_state_v5';
export const SETTINGS_STORAGE_KEY = 'zeqon_settings_v1';
export const AUTH_THEME_STORAGE_KEY = 'zeqon_auth_theme_mode';
export const ONBOARDING_DISMISSED_KEY = 'zeqon_onboarding_dismissed_v1';

// Feature-owned user-scoped storage keys (cleared on logout / account deletion / clear all)
export const ACTIVE_WORKOUT_DRAFT_KEY = 'zeqon_active_workout_draft_v1';
export const WEEKLY_PLAN_KEY = 'zeqon_weekly_plan_v1';
export const EXERCISE_PREFS_KEY = 'zeqon_exercise_prefs_v1';
export const CUSTOM_YOGA_FLOWS_KEY = 'zeqon_custom_yoga_flows_v1';
export const FOCUS_YOUTUBE_KEY = 'zeqon_focus_youtube_v1';
export const FOCUS_YT_PRESETS_KEY = 'zeqon_focus_yt_presets_v1';

// Legacy keys retained for cleanup on boot / logout / wipe
export const LEGACY_WORKSPACE_STORAGE_KEY = 'zeqon_state_v4';
export const LEGACY_GUEST_MODE_KEY = 'zeqon_guest_mode';

/**
 * Single source of truth for all user-scoped localStorage keys.
 * Device-level preferences (AUTH_THEME_STORAGE_KEY), public catalogs (RepDB),
 * and chunk-reload guards are intentionally excluded.
 */
export const USER_STORAGE_KEYS = [
  WORKSPACE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  ONBOARDING_DISMISSED_KEY,
  ACTIVE_WORKOUT_DRAFT_KEY,
  WEEKLY_PLAN_KEY,
  EXERCISE_PREFS_KEY,
  CUSTOM_YOGA_FLOWS_KEY,
  FOCUS_YOUTUBE_KEY,
  FOCUS_YT_PRESETS_KEY,
  LEGACY_WORKSPACE_STORAGE_KEY,
  LEGACY_GUEST_MODE_KEY,
] as const;
