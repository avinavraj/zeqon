import crypto from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  EPOCH_MONTH_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  dateFromKey,
  getMonthBounds,
  getRolling7Days,
  monthKeyFromDate,
  safeTimeZone,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
  utcTomorrowDateKey,
} from '../../../../shared/dateUtils';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import {
  isValidIsoDate,
  MONTH_KEY_REGEX,
} from '../../lib/validationHelpers';
import { clampEpochDate } from '../leaderboard/leaderboard.service';
import type { loadWorkspace } from './workspace.service';
import {
  DEFAULT_ACTIVE_PILLARS,
  mapBenchmarkRow,
  mapCalibrationRow,
  mapGoalRow,
  mapTodoRow,
  mapWorkoutRow,
  pushToGroupMap,
} from './workspaceMapper';

export const BACKUP_SCHEMA_VERSION = 3;
const MAX_BACKUPS_PER_USER = 10;

export type BackupReason =
  | 'manual'
  | 'auto-daily'
  | 'pre-reset'
  | 'pre-clear'
  | 'pre-demo'
  | 'pre-restore'
  | 'cli-bulk';

export interface BackupWorkoutTemplate {
  id: string;
  name: string;
  category: 'calisthenics' | 'yoga';
  pillar: string;
  durationMin: number;
  intensity: 'moderate' | 'high' | 'max';
  exercises: unknown[];
  notes?: string;
  createdAt?: string;
}

export interface BackupSummary {
  habits: number;
  workouts: number;
  workoutTemplates?: number;
  goals: number;
  benchmarks: number;
  todos: number;
  calibrations: number;
  focusSessions: number;
  byteSize: number;
}

export interface BackupMetadata {
  id: string;
  reason: string;
  schemaVersion: number;
  summary: BackupSummary;
  createdAt: string;
}

export interface UserBackupPayload {
  app: 'Zeqon';
  schemaVersion: number;
  exportedAt: string;
  userId: string;
  data: {
    settings: Awaited<ReturnType<typeof loadWorkspace>>['state']['settings'];
    habits: Awaited<ReturnType<typeof loadWorkspace>>['state']['habits'];
    workouts: Awaited<ReturnType<typeof loadWorkspace>>['state']['workouts'];
    workoutTemplates?: BackupWorkoutTemplate[];
    goals: Awaited<ReturnType<typeof loadWorkspace>>['state']['goals'];
    benchmarks: Awaited<ReturnType<typeof loadWorkspace>>['state']['benchmarks'];
    todos: Awaited<ReturnType<typeof loadWorkspace>>['state']['todos'];
    calibrations: Awaited<ReturnType<typeof loadWorkspace>>['state']['calibrations'];
    focusSessions: Awaited<ReturnType<typeof loadWorkspace>>['state']['focusSessions'];
  };
}

function summarizePayload(payload: UserBackupPayload): BackupSummary {
  const byteSize = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  return {
    habits: payload.data.habits.length,
    workouts: payload.data.workouts.length,
    workoutTemplates: payload.data.workoutTemplates?.length ?? 0,
    goals: payload.data.goals.length,
    benchmarks: payload.data.benchmarks.length,
    todos: payload.data.todos.length,
    calibrations: payload.data.calibrations.length,
    focusSessions: payload.data.focusSessions.length,
    byteSize,
  };
}

/**
 * Queries ALL user rows across all 14 tables with NO LIMIT and NO epoch cutoff
 * inside a consistent REPEATABLE READ snapshot (or caller's active tx client).
 */
async function buildUserBackupPayloadWithClient(
  uid: string,
  client: PoolClient
): Promise<UserBackupPayload> {
  const uRes = await client.query<{ display_name: string; handle: string }>(
    'SELECT display_name, handle FROM users WHERE id = $1',
    [uid]
  );
  const setRes = await client.query<{
    theme: string;
    daily_xp_target: number;
    primary_practice: string;
    active_pillars: string[];
    pillar_configs: Record<string, unknown>;
    nudge_notifications: boolean;
    compact_sidebar: boolean;
    timezone: string | null;
    bio: string | null;
    social_links: Array<{ label: string; url: string }> | null;
  }>('SELECT * FROM user_settings WHERE user_id = $1', [uid]);
  const habRes = await client.query<{
    id: string;
    title: string;
    pillar: string;
    xp: number;
    target_days_per_week: number;
    cue: string | null;
    created_dt: string;
    month_key: string;
    lineage_id: string | null;
    habit_type: string | null;
    floor_version: string | null;
    phase: string | null;
    anchor_habit_id: string | null;
    goal_id: string | null;
    linked_workout_category: string | null;
  }>(
    `SELECT id, title, pillar, xp, target_days_per_week, cue,
            COALESCE(
              TO_CHAR(created_date, 'YYYY-MM-DD'),
              TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
            ) AS created_dt,
            COALESCE(NULLIF(month_key, ''), $2) AS month_key,
            lineage_id, habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
     FROM habits WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC`,
    [uid, EPOCH_MONTH_KEY]
  );
  const logRes = await client.query<{ habit_id: string; dt: string }>(
    `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
     FROM habit_logs WHERE user_id = $1`,
    [uid]
  );
  const missRes = await client.query<{ habit_id: string; dt: string }>(
    `SELECT habit_id, TO_CHAR(missed_date, 'YYYY-MM-DD') AS dt
     FROM habit_misses WHERE user_id = $1`,
    [uid]
  );
  const floorRes = await client.query<{ habit_id: string; dt: string }>(
    `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
     FROM habit_floor_logs WHERE user_id = $1`,
    [uid]
  );
  const shieldRes = await client.query<{ habit_id: string; dt: string }>(
    `SELECT habit_id, TO_CHAR(shield_date, 'YYYY-MM-DD') AS dt
     FROM habit_shield_logs WHERE user_id = $1`,
    [uid]
  );
  const triggerRes = await client.query<{
    id: string;
    habit_id: string;
    date_key: string;
    mood: string;
    cue_note: string | null;
    created_at: string;
  }>(
    `SELECT id, habit_id, TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key, mood, cue_note, created_at
     FROM habit_triggers WHERE user_id = $1 ORDER BY created_at DESC`,
    [uid]
  );
  const urgeRes = await client.query<{
    id: string;
    habit_id: string;
    duration_sec: number;
    date_key: string;
    xp_earned: number;
    created_at: string;
  }>(
    `SELECT id, habit_id, duration_sec, TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key, xp_earned, created_at
     FROM urge_surfs WHERE user_id = $1 ORDER BY created_at DESC`,
    [uid]
  );
  const woRes = await client.query<{
    id: string;
    title: string;
    category: string;
    pillar: string;
    date_iso: string;
    duration_min: number;
    intensity: string;
    xp_earned: number;
    exercises: unknown[];
    notes: string | null;
  }>(
    `SELECT id, title, category, pillar, TO_CHAR(date_iso, 'YYYY-MM-DD') AS date_iso,
            duration_min, intensity, xp_earned, exercises, notes
     FROM workouts WHERE user_id = $1 ORDER BY date_iso DESC, created_at DESC`,
    [uid]
  );
  const tplRes = await client.query<{
    id: string;
    name: string;
    category: 'calisthenics' | 'yoga';
    pillar: string;
    duration_min: number;
    intensity: 'moderate' | 'high' | 'max';
    exercises: unknown[];
    notes: string | null;
    created_at: string;
  }>(
    `SELECT id, name, category, pillar, duration_min, intensity, exercises, notes, created_at
     FROM workout_templates WHERE user_id = $1 ORDER BY created_at DESC`,
    [uid]
  );
  const goalRes = await client.query<{
    id: string;
    title: string;
    pillar: string;
    target_date: string;
    xp_reward: number;
    milestones: unknown[];
    status: string;
    month_key: string;
  }>(
    `SELECT id, title, pillar, TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
            xp_reward, milestones, status, COALESCE(NULLIF(month_key, ''), $2) AS month_key
     FROM goals WHERE user_id = $1 ORDER BY created_at DESC`,
    [uid, EPOCH_MONTH_KEY]
  );
  const benchRes = await client.query<{
    id: string;
    pillar: string;
    metric: string;
    unit: string;
    current_value: number;
    target_value: number;
    action_step: string;
    month_key: string;
    goal_id: string | null;
  }>(
    `SELECT id, pillar, metric, unit, current_value, target_value, action_step,
            COALESCE(NULLIF(month_key, ''), $2) AS month_key, goal_id
     FROM benchmarks WHERE user_id = $1 ORDER BY created_at DESC`,
    [uid, EPOCH_MONTH_KEY]
  );
  const todoRes = await client.query<{
    id: string;
    title: string;
    horizon: string;
    pillar: string;
    priority: string;
    done: boolean;
    due_date: string | null;
    scheduled_time: string | null;
    notes: string | null;
    month_key: string | null;
    goal_id: string | null;
  }>(
    `SELECT id, title, horizon, pillar, priority, done,
            TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
            scheduled_time, notes, month_key, goal_id
     FROM todos WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC`,
    [uid]
  );
  const calRes = await client.query<{
    date_key: string;
    morning_intention: string | null;
    non_negotiable_todo_id: string | null;
    evening_energy: number | null;
    evening_mood: number | null;
    evening_reflection: string | null;
    sleep_hours: number | null;
    updated_at: string;
  }>(
    `SELECT TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key,
            morning_intention, non_negotiable_todo_id,
            evening_energy, evening_mood, evening_reflection,
            sleep_hours, updated_at
     FROM daily_calibrations WHERE user_id = $1 ORDER BY date_key DESC`,
    [uid]
  );
  const focusRes = await client.query<{
    id: string;
    title: string;
    mode: string;
    duration_min: number;
    linked_todo_id: string | null;
    linked_habit_id: string | null;
    pillar: string;
    date_key: string;
    xp_earned: number;
    completed_at: string;
  }>(
    `SELECT id, title, mode, duration_min, linked_todo_id, linked_habit_id,
            pillar, TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key, xp_earned, completed_at
     FROM focus_sessions WHERE user_id = $1 ORDER BY completed_at DESC`,
    [uid]
  );

  const logsByHabit = new Map<string, string[]>();
  for (const r of logRes.rows) pushToGroupMap(logsByHabit, r.habit_id, r.dt);
  const missesByHabit = new Map<string, string[]>();
  for (const r of missRes.rows) pushToGroupMap(missesByHabit, r.habit_id, r.dt);
  const floorsByHabit = new Map<string, string[]>();
  for (const r of floorRes.rows) pushToGroupMap(floorsByHabit, r.habit_id, r.dt);
  const shieldsByHabit = new Map<string, string[]>();
  for (const r of shieldRes.rows) pushToGroupMap(shieldsByHabit, r.habit_id, r.dt);
  const triggersByHabit = new Map<string, typeof triggerRes.rows>();
  for (const r of triggerRes.rows) pushToGroupMap(triggersByHabit, r.habit_id, r);
  const urgesByHabit = new Map<string, typeof urgeRes.rows>();
  for (const r of urgeRes.rows) pushToGroupMap(urgesByHabit, r.habit_id, r);

  const userRow = uRes.rows[0];
  const setRow = setRes.rows[0];
  const now = new Date();
  const today = toDateKeyInTimeZone(now, setRow?.timezone ?? 'UTC');
  const userToday = dateFromKey(today);
  const rolling7 = getRolling7Days(userToday);

  // Aggregate protected dates across shared lineage ids so streaks match live workspace
  const datesByLineage = new Map<string, Set<string>>();
  for (const h of habRes.rows) {
    const lin = h.lineage_id || h.id;
    const set = datesByLineage.get(lin) ?? new Set<string>();
    for (const dt of logsByHabit.get(h.id) ?? []) set.add(dt);
    for (const dt of floorsByHabit.get(h.id) ?? []) set.add(dt);
    for (const dt of shieldsByHabit.get(h.id) ?? []) set.add(dt);
    datesByLineage.set(lin, set);
  }

  const habits = habRes.rows.map((h) => {
    const completedDates = Array.from(new Set(logsByHabit.get(h.id) ?? [])).sort();
    const floorDates = Array.from(new Set(floorsByHabit.get(h.id) ?? [])).sort();
    const shieldDates = Array.from(new Set(shieldsByHabit.get(h.id) ?? [])).sort();
    const doneSet = new Set(completedDates);
    const activeSet = new Set([...completedDates, ...floorDates, ...shieldDates]);
    const missedDates = Array.from(new Set(missesByHabit.get(h.id) ?? []))
      .filter((d) => !activeSet.has(d))
      .sort();
    const lineageId = h.lineage_id || h.id;
    const lineageDates = Array.from(datesByLineage.get(lineageId) ?? activeSet);
    return {
      id: h.id,
      title: h.title,
      pillar: h.pillar,
      xp: FIXED_HABIT_XP,
      targetDaysPerWeek: h.target_days_per_week,
      cue: h.cue || undefined,
      createdAt: h.created_dt,
      monthKey: h.month_key,
      lineageId,
      habitType: (h.habit_type === 'break' ? 'break' : 'build') as 'build' | 'break',
      floorVersion: h.floor_version || undefined,
      phase: (h.phase === 'morning' || h.phase === 'work' || h.phase === 'evening'
        ? h.phase
        : 'anytime') as 'morning' | 'work' | 'evening' | 'anytime',
      anchorHabitId: h.anchor_habit_id || undefined,
      goalId: h.goal_id || undefined,
      linkedWorkoutCategory: (h.linked_workout_category === 'calisthenics' ||
      h.linked_workout_category === 'yoga'
        ? h.linked_workout_category
        : undefined) as 'calisthenics' | 'yoga' | undefined,
      completedToday: doneSet.has(today),
      floorToday: floorDates.includes(today),
      shieldToday: shieldDates.includes(today),
      missedToday: missedDates.includes(today),
      streak: computeStreakFromDates(lineageDates, userToday),
      history7d: rolling7.map((d) => activeSet.has(d.key)),
      completedDates,
      missedDates,
      floorDates,
      shieldDates,
      triggers: (triggersByHabit.get(h.id) ?? []).map((t) => ({
        id: t.id,
        habitId: t.habit_id,
        dateKey: t.date_key,
        mood: t.mood,
        cueNote: t.cue_note || undefined,
        createdAt: t.created_at,
      })),
      urgeSurfs: (urgesByHabit.get(h.id) ?? []).map((u) => ({
        id: u.id,
        habitId: u.habit_id,
        durationSec: u.duration_sec,
        dateKey: u.date_key,
        xpEarned: u.xp_earned,
        createdAt: u.created_at,
      })),
    };
  });

  const workouts = woRes.rows.map(mapWorkoutRow);

  const workoutTemplates: BackupWorkoutTemplate[] = tplRes.rows.map((t) => ({
    id: t.id,
    name: t.name,
    category: t.category,
    pillar: t.pillar,
    durationMin: t.duration_min,
    intensity: t.intensity,
    exercises: Array.isArray(t.exercises) ? t.exercises : [],
    notes: t.notes || undefined,
    createdAt: t.created_at,
  }));

  const goals = goalRes.rows.map((g) => mapGoalRow(g));

  const benchmarks = benchRes.rows.map((b) => mapBenchmarkRow(b));

  const todos = todoRes.rows.map(mapTodoRow);

  const calibrations = calRes.rows.map(mapCalibrationRow);

  const focusSessions = focusRes.rows.map((f) => ({
    id: f.id,
    title: f.title,
    mode: f.mode as 'pomodoro' | 'deep' | 'custom',
    durationMin: f.duration_min,
    linkedTodoId: f.linked_todo_id || undefined,
    linkedHabitId: f.linked_habit_id || undefined,
    pillar: f.pillar,
    dateKey: f.date_key,
    xpEarned: getFixedFocusXp(f.duration_min),
    completedAt: f.completed_at,
  }));

  return {
    app: 'Zeqon',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    userId: uid,
    data: {
      settings: {
        displayName: userRow?.display_name ?? '',
        handle: userRow?.handle ?? '',
        theme: setRow?.theme === 'light' ? 'light' : 'dark',
        dailyXpTarget: setRow?.daily_xp_target ?? 240,
        primaryPractice:
          setRow?.primary_practice === 'calisthenics' || setRow?.primary_practice === 'yoga'
            ? setRow.primary_practice
            : 'both',
        activePillars:
          Array.isArray(setRow?.active_pillars) && setRow.active_pillars.length > 0
            ? setRow.active_pillars
            : setRow?.pillar_configs &&
                typeof setRow.pillar_configs === 'object' &&
                Object.keys(setRow.pillar_configs).length > 0
              ? Object.keys(setRow.pillar_configs)
              : [...DEFAULT_ACTIVE_PILLARS],
        pillarConfigs:
          setRow?.pillar_configs && typeof setRow.pillar_configs === 'object'
            ? setRow.pillar_configs
            : {},
        nudgeNotifications: setRow?.nudge_notifications ?? true,
        compactSidebar: setRow?.compact_sidebar ?? false,
        timezone: setRow?.timezone || undefined,
        bio: setRow?.bio ?? undefined,
        socialLinks: Array.isArray(setRow?.social_links) ? setRow.social_links : [],
      } as UserBackupPayload['data']['settings'],
      habits: habits as UserBackupPayload['data']['habits'],
      workouts: workouts as UserBackupPayload['data']['workouts'],
      workoutTemplates,
      goals: goals as UserBackupPayload['data']['goals'],
      benchmarks: benchmarks as UserBackupPayload['data']['benchmarks'],
      todos: todos as UserBackupPayload['data']['todos'],
      calibrations: calibrations as UserBackupPayload['data']['calibrations'],
      focusSessions: focusSessions as UserBackupPayload['data']['focusSessions'],
    },
  };
}

export async function buildUserBackupPayload(uid: string): Promise<UserBackupPayload> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const payload = await buildUserBackupPayloadWithClient(uid, client);
    await client.query('COMMIT');
    return payload;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function createUserBackup(
  uid: string,
  reason: BackupReason = 'manual',
  opts?: { skipIfEmpty?: boolean; client?: PoolClient; keepBackupId?: string }
): Promise<{ backup: BackupMetadata; payload: UserBackupPayload } | null> {
  await ensureSchema();
  const externalClient = opts?.client;
  const client = externalClient ?? (await getPool().connect());
  try {
    if (!externalClient) {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    }
    const payload = await buildUserBackupPayloadWithClient(uid, client);
    const summary = summarizePayload(payload);

    const isEmpty =
      summary.habits === 0 &&
      summary.workouts === 0 &&
      (summary.workoutTemplates ?? 0) === 0 &&
      summary.goals === 0 &&
      summary.benchmarks === 0 &&
      summary.todos === 0 &&
      summary.calibrations === 0 &&
      summary.focusSessions === 0;

    if (opts?.skipIfEmpty && isEmpty) {
      if (!externalClient) await client.query('COMMIT');
      return null;
    }

    const id = `bkp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const ins = await client.query<{ created_at: string }>(
      `INSERT INTO user_backups (id, user_id, reason, schema_version, summary, payload)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)
       RETURNING created_at`,
      [
        id,
        uid,
        reason,
        BACKUP_SCHEMA_VERSION,
        JSON.stringify(summary),
        JSON.stringify(payload),
      ]
    );

    if (opts?.keepBackupId) {
      await client.query(
        `DELETE FROM user_backups
         WHERE user_id = $1
           AND id <> $3
           AND id NOT IN (
             SELECT id FROM user_backups
             WHERE user_id = $1
             ORDER BY created_at DESC, id DESC
             LIMIT $2
           )`,
        [uid, MAX_BACKUPS_PER_USER, opts.keepBackupId]
      );
    } else {
      await client.query(
        `DELETE FROM user_backups
         WHERE user_id = $1
           AND id NOT IN (
             SELECT id FROM user_backups
             WHERE user_id = $1
             ORDER BY created_at DESC, id DESC
             LIMIT $2
           )`,
        [uid, MAX_BACKUPS_PER_USER]
      );
    }

    if (!externalClient) await client.query('COMMIT');

    return {
      backup: {
        id,
        reason,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        summary,
        createdAt: ins.rows[0]?.created_at ?? payload.exportedAt,
      },
      payload,
    };
  } catch (err) {
    if (!externalClient) await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    if (!externalClient) client.release();
  }
}

export async function ensureFreshDailyBackup(uid: string): Promise<void> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    // Non-blocking per-user advisory lock so concurrent GET /api/workspace calls don't duplicate snapshots
    const lockRes = await client.query<{ locked: boolean }>(
      `SELECT pg_try_advisory_xact_lock(hashtextextended('auto-backup:' || $1, 0)) AS locked`,
      [uid]
    );
    if (!lockRes.rows[0]?.locked) {
      await client.query('COMMIT');
      return;
    }
    const recentRes = await client.query<{ ok: number }>(
      `SELECT 1 AS ok
       FROM user_backups
       WHERE user_id = $1
         AND created_at > NOW() - INTERVAL '24 hours'
       LIMIT 1`,
      [uid]
    );
    if (recentRes.rows.length > 0) {
      await client.query('COMMIT');
      return;
    }
    await createUserBackup(uid, 'auto-daily', { skipIfEmpty: true, client });
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listUserBackups(uid: string): Promise<BackupMetadata[]> {
  await ensureSchema();
  const res = await query<{
    id: string;
    reason: string;
    schema_version: number;
    summary: BackupSummary;
    created_at: string;
  }>(
    `SELECT id, reason, schema_version, summary, created_at
     FROM user_backups
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT $2`,
    [uid, MAX_BACKUPS_PER_USER]
  );
  return res.rows.map((r) => ({
    id: r.id,
    reason: r.reason,
    schemaVersion: r.schema_version,
    summary: r.summary ?? {
      habits: 0,
      workouts: 0,
      workoutTemplates: 0,
      goals: 0,
      benchmarks: 0,
      todos: 0,
      calibrations: 0,
      focusSessions: 0,
      byteSize: 0,
    },
    createdAt: r.created_at,
  }));
}

export async function getUserBackupById(
  uid: string,
  backupId: string
): Promise<{ metadata: BackupMetadata; payload: UserBackupPayload } | null> {
  await ensureSchema();
  const res = await query<{
    id: string;
    reason: string;
    schema_version: number;
    summary: BackupSummary;
    payload: UserBackupPayload;
    created_at: string;
  }>(
    `SELECT id, reason, schema_version, summary, payload, created_at
     FROM user_backups
     WHERE id = $1 AND user_id = $2
     LIMIT 1`,
    [backupId, uid]
  );
  const row = res.rows[0];
  if (!row) return null;
  return {
    metadata: {
      id: row.id,
      reason: row.reason,
      schemaVersion: row.schema_version,
      summary: row.summary,
      createdAt: row.created_at,
    },
    payload: row.payload,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function isSafeRestoreDate(dt: unknown, maxDate: string): dt is string {
  return typeof dt === 'string' && isValidIsoDate(dt) && dt <= maxDate;
}

export async function restoreUserBackup(
  uid: string,
  backupId: string
): Promise<{ status: 200; restoredAt: string } | { status: 400 | 404 | 409; error: string }> {
  const existing = await getUserBackupById(uid, backupId);
  if (!existing) {
    return { status: 404, error: 'Backup snapshot not found.' };
  }

  const data = existing.payload?.data;
  if (!isPlainObject(data)) {
    return { status: 400, error: 'Backup snapshot payload is invalid.' };
  }

  const habits = Array.isArray(data.habits) ? data.habits : [];
  const workouts = Array.isArray(data.workouts) ? data.workouts : [];
  const workoutTemplates = Array.isArray(data.workoutTemplates)
    ? data.workoutTemplates
    : [];
  const goals = Array.isArray(data.goals) ? data.goals : [];
  const benchmarks = Array.isArray(data.benchmarks) ? data.benchmarks : [];
  const todos = Array.isArray(data.todos) ? data.todos : [];
  const calibrations = Array.isArray(data.calibrations) ? data.calibrations : [];
  const focusSessions = Array.isArray(data.focusSessions) ? data.focusSessions : [];

  const s = data.settings;
  const restoredTz =
    s && isPlainObject(s) && typeof s.timezone === 'string'
      ? safeTimeZone(s.timezone)
      : null;
  const now = new Date();
  const maxDate = utcTomorrowDateKey(now);
  const defaultCreated = toDateKeyInTimeZone(now, restoredTz ?? 'UTC');
  const currentMonth = toMonthKeyInTimeZone(now, restoredTz ?? 'UTC');
  const toSafeMonth = (raw: unknown, fallback = currentMonth): string => {
    if (typeof raw !== 'string' || !MONTH_KEY_REGEX.test(raw)) return fallback;
    return raw < EPOCH_MONTH_KEY ? EPOCH_MONTH_KEY : raw;
  };
  const toSafeTimestamp = (raw: unknown): string | null => {
    if (typeof raw !== 'string') return null;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  };
  const isStringId = (id: unknown): id is string =>
    typeof id === 'string' && id.length > 0;

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    // Pre-flight cross-tenant ID collision check BEFORE creating pre-restore or deleting any rows
    const triggerIds = habits.flatMap((h) =>
      Array.isArray(h?.triggers) ? h.triggers.map((t) => t?.id).filter(isStringId) : []
    );
    const urgeIds = habits.flatMap((h) =>
      Array.isArray(h?.urgeSurfs) ? h.urgeSurfs.map((u) => u?.id).filter(isStringId) : []
    );
    const idGroups: Array<{ table: string; ids: string[] }> = [
      { table: 'habits', ids: habits.map((h) => h?.id).filter(isStringId) },
      { table: 'habit_triggers', ids: triggerIds },
      { table: 'urge_surfs', ids: urgeIds },
      { table: 'workouts', ids: workouts.map((w) => w?.id).filter(isStringId) },
      { table: 'workout_templates', ids: workoutTemplates.map((t) => t?.id).filter(isStringId) },
      { table: 'goals', ids: goals.map((g) => g?.id).filter(isStringId) },
      { table: 'benchmarks', ids: benchmarks.map((b) => b?.id).filter(isStringId) },
      { table: 'todos', ids: todos.map((t) => t?.id).filter(isStringId) },
      { table: 'focus_sessions', ids: focusSessions.map((f) => f?.id).filter(isStringId) },
    ];
    for (const grp of idGroups) {
      if (grp.ids.length === 0) continue;
      const col = await client.query<{ id: string }>(
        `SELECT id FROM ${grp.table} WHERE id = ANY($1::text[]) AND user_id <> $2 LIMIT 1`,
        [grp.ids, uid]
      );
      if (col.rows.length > 0) {
        await client.query('ROLLBACK').catch(() => {});
        return {
          status: 409,
          error: 'Backup contains an ID already owned by another account.',
        };
      }
    }

    // Create pre-restore snapshot INSIDE this tx so a failed restore never evicts valid backups
    await createUserBackup(uid, 'pre-restore', {
      skipIfEmpty: true,
      client,
      keepBackupId: backupId,
    });

    if (s && isPlainObject(s)) {
      const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
      const safePillarConfigs: Record<string, unknown> = {};
      if (isPlainObject(s.pillarConfigs)) {
        for (const [k, v] of Object.entries(s.pillarConfigs)) {
          if (RESERVED_KEYS.has(k) || !isPlainObject(v)) continue;
          safePillarConfigs[k] = v;
        }
      }
      const configKeys = Object.keys(safePillarConfigs);
      const rawActive = Array.isArray(s.activePillars)
        ? s.activePillars.filter(
            (p): p is string =>
              typeof p === 'string' &&
              p.length > 0 &&
              !RESERVED_KEYS.has(p) &&
              (configKeys.length === 0 || Object.prototype.hasOwnProperty.call(safePillarConfigs, p))
          )
        : [];
      const safeActivePillars =
        rawActive.length > 0
          ? rawActive
          : configKeys.length > 0
            ? configKeys
            : [...DEFAULT_ACTIVE_PILLARS];
      const safeSocialLinks = Array.isArray(s.socialLinks)
        ? s.socialLinks
            .map((l): { label: string; url: string } | null => {
              if (!isPlainObject(l)) return null;
              if (typeof l.label !== 'string' || typeof l.url !== 'string') return null;
              const trimmedUrl = l.url.trim();
              if (!trimmedUrl || trimmedUrl.length > 300) return null;
              try {
                const parsed = new URL(trimmedUrl);
                if (
                  parsed.protocol !== 'https:' ||
                  parsed.username ||
                  parsed.password ||
                  parsed.hostname === 'localhost' ||
                  !parsed.hostname.includes('.')
                ) {
                  return null;
                }
                return {
                  label: l.label.trim().slice(0, 24) || 'Link',
                  url: parsed.toString(),
                };
              } catch {
                return null;
              }
            })
            .filter((l): l is { label: string; url: string } => l !== null)
            .slice(0, 6)
        : [];
      await client.query(
        `INSERT INTO user_settings (
           user_id, theme, daily_xp_target, primary_practice,
           active_pillars, pillar_configs, nudge_notifications, compact_sidebar,
           timezone, bio, social_links, updated_at
         ) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11::jsonb,NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           theme = EXCLUDED.theme,
           daily_xp_target = EXCLUDED.daily_xp_target,
           primary_practice = EXCLUDED.primary_practice,
           active_pillars = EXCLUDED.active_pillars,
           pillar_configs = EXCLUDED.pillar_configs,
           nudge_notifications = EXCLUDED.nudge_notifications,
           compact_sidebar = EXCLUDED.compact_sidebar,
           timezone = EXCLUDED.timezone,
           bio = EXCLUDED.bio,
           social_links = EXCLUDED.social_links,
           updated_at = NOW()`,
        [
          uid,
          s.theme === 'light' ? 'light' : 'dark',
          typeof s.dailyXpTarget === 'number' && Number.isFinite(s.dailyXpTarget)
            ? Math.max(50, Math.min(2000, Math.round(s.dailyXpTarget)))
            : 240,
          s.primaryPractice === 'calisthenics' || s.primaryPractice === 'yoga'
            ? s.primaryPractice
            : 'both',
          JSON.stringify(safeActivePillars),
          JSON.stringify(safePillarConfigs),
          typeof s.nudgeNotifications === 'boolean' ? s.nudgeNotifications : true,
          typeof s.compactSidebar === 'boolean' ? s.compactSidebar : false,
          restoredTz,
          typeof s.bio === 'string' ? s.bio.slice(0, 400) : null,
          JSON.stringify(safeSocialLinks),
        ]
      );
    }

    // Clear user's current entities before re-inserting snapshot (safe cascade order)
    for (const table of [
      'habit_triggers',
      'urge_surfs',
      'habit_floor_logs',
      'habit_shield_logs',
      'habit_misses',
      'habit_logs',
      'habits',
      'workouts',
      'workout_templates',
      'goals',
      'benchmarks',
      'todos',
      'daily_calibrations',
      'focus_sessions',
    ] as const) {
      await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
    }

    const conflictRollback = async (_table: string) => {
      await client.query('ROLLBACK').catch(() => {});
      return {
        status: 409 as const,
        error: 'Restore conflict. Please try again.',
      };
    };

    const validGoalIds = new Set(goals.map((g) => g?.id).filter(isStringId));
    const validHabitIds = new Set(habits.map((h) => h?.id).filter(isStringId));
    const validTodoIds = new Set(todos.map((t) => t?.id).filter(isStringId));

    for (let idx = 0; idx < habits.length; idx++) {
      const h = habits[idx];
      if (!isStringId(h?.id) || typeof h.title !== 'string') continue;
      const monthKey = toSafeMonth(h.monthKey);
      const bounds = getMonthBounds(monthKey);
      const createdDate = isSafeRestoreDate(h.createdAt, maxDate)
        ? h.createdAt
        : clampEpochDate(
            h.createdAt,
            monthKey === currentMonth ? defaultCreated : bounds.start,
            maxDate
          );
      const safeTargetDays = Math.max(
        1,
        Math.min(7, Math.round(Number(h.targetDaysPerWeek) || 6))
      );
      const safeAnchorId =
        isStringId(h.anchorHabitId) &&
        h.anchorHabitId !== h.id &&
        validHabitIds.has(h.anchorHabitId)
          ? h.anchorHabitId
          : null;
      const safeGoalId =
        isStringId(h.goalId) && validGoalIds.has(h.goalId) ? h.goalId : null;
      const ins = await client.query(
        `INSERT INTO habits (
           id, user_id, title, pillar, xp, target_days_per_week, cue,
           sort_order, created_date, month_key, lineage_id,
           habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
         ON CONFLICT (id) DO NOTHING`,
        [
          h.id,
          uid,
          h.title,
          typeof h.pillar === 'string' && h.pillar ? h.pillar : 'physical',
          FIXED_HABIT_XP,
          safeTargetDays,
          h.cue || null,
          idx,
          createdDate,
          monthKey,
          h.lineageId || h.id,
          h.habitType === 'break' ? 'break' : 'build',
          h.floorVersion || null,
          h.phase === 'morning' || h.phase === 'work' || h.phase === 'evening'
            ? h.phase
            : 'anytime',
          safeAnchorId,
          safeGoalId,
          h.linkedWorkoutCategory === 'calisthenics' || h.linkedWorkoutCategory === 'yoga'
            ? h.linkedWorkoutCategory
            : null,
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('habits');

      const protectedDates = new Set<string>();
      for (const dt of new Set(h.completedDates ?? [])) {
        if (!isSafeRestoreDate(dt, maxDate)) continue;
        protectedDates.add(dt);
        await client.query(
          `INSERT INTO habit_logs (habit_id, user_id, completed_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const dt of new Set(h.floorDates ?? [])) {
        if (!isSafeRestoreDate(dt, maxDate) || protectedDates.has(dt)) continue;
        protectedDates.add(dt);
        await client.query(
          `INSERT INTO habit_floor_logs (habit_id, user_id, completed_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const dt of new Set(h.shieldDates ?? [])) {
        if (!isSafeRestoreDate(dt, maxDate) || protectedDates.has(dt)) continue;
        protectedDates.add(dt);
        await client.query(
          `INSERT INTO habit_shield_logs (habit_id, user_id, shield_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const dt of new Set(h.missedDates ?? [])) {
        if (!isSafeRestoreDate(dt, maxDate) || protectedDates.has(dt)) continue;
        await client.query(
          `INSERT INTO habit_misses (habit_id, user_id, missed_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const tr of h.triggers ?? []) {
        if (!isStringId(tr?.id) || !isSafeRestoreDate(tr.dateKey, maxDate)) continue;
        const trCreated = toSafeTimestamp((tr as { createdAt?: unknown }).createdAt);
        const trIns = await client.query(
          `INSERT INTO habit_triggers (id, habit_id, user_id, date_key, mood, cue_note, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::timestamptz, NOW())) ON CONFLICT (id) DO NOTHING`,
          [
            tr.id,
            h.id,
            uid,
            tr.dateKey,
            typeof tr.mood === 'string' && tr.mood ? tr.mood : 'urge',
            tr.cueNote || null,
            trCreated,
          ]
        );
        if ((trIns.rowCount ?? 0) === 0) return await conflictRollback('habit_triggers');
      }
      for (const u of h.urgeSurfs ?? []) {
        if (!isStringId(u?.id) || !isSafeRestoreDate(u.dateKey, maxDate)) continue;
        const uDuration = Math.max(
          10,
          Math.min(1800, Math.round(Number(u.durationSec) || 60))
        );
        const uCreated = toSafeTimestamp((u as { createdAt?: unknown }).createdAt);
        const uIns = await client.query(
          `INSERT INTO urge_surfs (id, habit_id, user_id, duration_sec, date_key, xp_earned, created_at)
           VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::timestamptz, NOW())) ON CONFLICT (id) DO NOTHING`,
          [u.id, h.id, uid, uDuration, u.dateKey, FIXED_URGE_SURF_XP, uCreated]
        );
        if ((uIns.rowCount ?? 0) === 0) return await conflictRollback('urge_surfs');
      }
    }

    for (const w of workouts) {
      if (!w?.id || !isSafeRestoreDate(w.dateISO, maxDate)) continue;
      const ins = await client.query(
        `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          w.id,
          uid,
          w.title,
          w.category === 'yoga' ? 'yoga' : 'calisthenics',
          w.pillar,
          w.dateISO,
          Math.max(1, Math.min(600, Math.round(Number(w.durationMin) || 30))),
          w.intensity,
          getFixedWorkoutXp(w.intensity),
          JSON.stringify(Array.isArray(w.exercises) ? w.exercises : []),
          w.notes || null,
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('workouts');
    }

    for (const tpl of workoutTemplates) {
      if (!tpl?.id || typeof tpl.name !== 'string') continue;
      const ins = await client.query(
        `INSERT INTO workout_templates (id, user_id, name, category, pillar, duration_min, intensity, exercises, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
         ON CONFLICT (id) DO NOTHING`,
        [
          tpl.id,
          uid,
          tpl.name,
          tpl.category === 'yoga' ? 'yoga' : 'calisthenics',
          tpl.pillar || 'physical',
          Math.max(1, Math.min(600, Math.round(Number(tpl.durationMin) || 35))),
          tpl.intensity === 'max' || (tpl.intensity as string) === 'peak'
            ? 'max'
            : tpl.intensity === 'high'
              ? 'high'
              : 'moderate',
          JSON.stringify(Array.isArray(tpl.exercises) ? tpl.exercises : []),
          tpl.notes || null,
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('workout_templates');
    }

    for (const g of goals) {
      if (!g?.id || !isValidIsoDate(g.targetDate)) continue;
      const ms = Array.isArray(g.milestones) ? g.milestones : [];
      const done =
        ms.length > 0 &&
        ms.every((m) => Boolean((m as { done?: boolean } | null)?.done));
      const ins = await client.query(
        `INSERT INTO goals (id, user_id, title, pillar, target_date, xp_reward, milestones, status, month_key)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
         ON CONFLICT (id) DO NOTHING`,
        [
          g.id,
          uid,
          g.title,
          g.pillar,
          g.targetDate,
          FIXED_GOAL_XP,
          JSON.stringify(ms),
          done ? 'completed' : 'active',
          toSafeMonth(g.monthKey),
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('goals');
    }

    for (const b of benchmarks) {
      if (!isStringId(b?.id)) continue;
      const safeCurrent = Math.max(0, Number(b.current) || 0);
      const safeTarget = Math.max(0.001, Number(b.target) || 10);
      const safeGoalId =
        isStringId(b.goalId) && validGoalIds.has(b.goalId) ? b.goalId : null;
      const ins = await client.query(
        `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step, month_key, goal_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
        [
          b.id,
          uid,
          typeof b.pillar === 'string' && b.pillar ? b.pillar : 'physical',
          typeof b.metric === 'string' && b.metric ? b.metric : 'Target',
          typeof b.unit === 'string' && b.unit ? b.unit : 'pts',
          safeCurrent,
          safeTarget,
          b.actionStep ?? '',
          toSafeMonth(b.monthKey),
          safeGoalId,
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('benchmarks');
    }

    for (let idx = 0; idx < todos.length; idx++) {
      const t = todos[idx];
      if (!isStringId(t?.id)) continue;
      const safeHorizon =
        t.horizon === 'daily' ||
        t.horizon === 'weekly' ||
        t.horizon === 'monthly' ||
        t.horizon === 'yearly' ||
        t.horizon === 'lifetime'
          ? t.horizon
          : 'daily';
      const safePriority =
        t.priority === 'low' || t.priority === 'medium' || t.priority === 'high'
          ? t.priority
          : 'medium';
      const isUnscoped = safeHorizon === 'yearly' || safeHorizon === 'lifetime';
      const dueDate = t.dueDate && isValidIsoDate(t.dueDate) ? t.dueDate : null;
      const monthKey = isUnscoped
        ? null
        : toSafeMonth(t.monthKey, dueDate ? monthKeyFromDate(dueDate) : currentMonth);
      const safeGoalId =
        isStringId(t.goalId) && validGoalIds.has(t.goalId) ? t.goalId : null;
      const ins = await client.query(
        `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, scheduled_time, notes, month_key, goal_id, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO NOTHING`,
        [
          t.id,
          uid,
          typeof t.title === 'string' && t.title ? t.title : 'Task',
          safeHorizon,
          typeof t.pillar === 'string' && t.pillar ? t.pillar : 'productivity',
          safePriority,
          Boolean(t.done),
          dueDate,
          t.scheduledTime || null,
          t.notes || null,
          monthKey,
          safeGoalId,
          idx,
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('todos');
    }

    for (const c of calibrations) {
      if (!isSafeRestoreDate(c?.dateKey, maxDate)) continue;
      const safeNonNeg =
        isStringId(c.nonNegotiableTodoId) && validTodoIds.has(c.nonNegotiableTodoId)
          ? c.nonNegotiableTodoId
          : null;
      const safeEnergy =
        typeof c.eveningEnergy === 'number' && Number.isFinite(c.eveningEnergy)
          ? Math.max(1, Math.min(5, Math.round(c.eveningEnergy)))
          : null;
      const safeMood =
        typeof c.eveningMood === 'number' && Number.isFinite(c.eveningMood)
          ? Math.max(1, Math.min(5, Math.round(c.eveningMood)))
          : null;
      const safeSleep =
        typeof c.sleepHours === 'number' && Number.isFinite(c.sleepHours)
          ? Math.max(0, Math.min(24, Number(c.sleepHours)))
          : null;
      const safeUpdatedAt = toSafeTimestamp(c.updatedAt);
      await client.query(
        `INSERT INTO daily_calibrations (
           user_id, date_key, morning_intention, non_negotiable_todo_id,
           evening_energy, evening_mood, evening_reflection, sleep_hours, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9::timestamptz, NOW()))
         ON CONFLICT (user_id, date_key) DO UPDATE SET
           morning_intention = EXCLUDED.morning_intention,
           non_negotiable_todo_id = EXCLUDED.non_negotiable_todo_id,
           evening_energy = EXCLUDED.evening_energy,
           evening_mood = EXCLUDED.evening_mood,
           evening_reflection = EXCLUDED.evening_reflection,
           sleep_hours = EXCLUDED.sleep_hours,
           updated_at = EXCLUDED.updated_at`,
        [
          uid,
          c.dateKey,
          c.morningIntention || null,
          safeNonNeg,
          safeEnergy,
          safeMood,
          c.eveningReflection || null,
          safeSleep,
          safeUpdatedAt,
        ]
      );
    }

    for (const f of focusSessions) {
      if (!isStringId(f?.id) || !isSafeRestoreDate(f.dateKey, maxDate)) continue;
      const safeMode =
        f.mode === 'deep' || f.mode === 'custom' ? f.mode : 'pomodoro';
      const safeDuration = Math.max(
        1,
        Math.min(180, Math.round(Number(f.durationMin) || 25))
      );
      const safeTodoId =
        isStringId(f.linkedTodoId) && validTodoIds.has(f.linkedTodoId)
          ? f.linkedTodoId
          : null;
      const safeHabitId =
        isStringId(f.linkedHabitId) && validHabitIds.has(f.linkedHabitId)
          ? f.linkedHabitId
          : null;
      const safeCompletedAt = toSafeTimestamp(f.completedAt);
      const ins = await client.query(
        `INSERT INTO focus_sessions (
           id, user_id, title, mode, duration_min, linked_todo_id, linked_habit_id,
           pillar, date_key, xp_earned, completed_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11::timestamptz, NOW()))
         ON CONFLICT (id) DO NOTHING`,
        [
          f.id,
          uid,
          typeof f.title === 'string' && f.title ? f.title : 'Focus Block',
          safeMode,
          safeDuration,
          safeTodoId,
          safeHabitId,
          typeof f.pillar === 'string' && f.pillar ? f.pillar : 'productivity',
          f.dateKey,
          getFixedFocusXp(safeDuration),
          safeCompletedAt,
        ]
      );
      if ((ins.rowCount ?? 0) === 0) return await conflictRollback('focus_sessions');
    }

    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200, restoredAt: new Date().toISOString() };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function backupAllUsers(
  reason: BackupReason = 'cli-bulk',
  opts?: { persistInDb?: boolean }
): Promise<{
  usersProcessed: number;
  backupsCreated: number;
  entries: Array<{ email: string; handle: string; payload: UserBackupPayload }>;
}> {
  await ensureSchema();
  const persistInDb = opts?.persistInDb !== false;
  const usersRes = await query<{ id: string; email: string; handle: string }>(
    'SELECT id, email, handle FROM users ORDER BY created_at ASC'
  );
  const entries: Array<{ email: string; handle: string; payload: UserBackupPayload }> = [];
  let backupsCreated = 0;

  for (const user of usersRes.rows) {
    if (persistInDb) {
      const result = await createUserBackup(user.id, reason);
      if (result) {
        backupsCreated += 1;
        entries.push({ email: user.email, handle: user.handle, payload: result.payload });
      }
    } else {
      const payload = await buildUserBackupPayload(user.id);
      backupsCreated += 1;
      entries.push({ email: user.email, handle: user.handle, payload });
    }
  }

  return {
    usersProcessed: usersRes.rows.length,
    backupsCreated,
    entries,
  };
}
