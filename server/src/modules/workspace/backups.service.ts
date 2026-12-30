import crypto from 'node:crypto';
import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  getMonthBounds,
  monthKeyFromDate,
  toDateKey,
  toMonthKey,
  tomorrowDateKey,
} from '../../../../shared/dateUtils';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import { clampEpochDate } from '../leaderboard/leaderboard.service';
import { loadWorkspace } from './workspace.service';

export const BACKUP_SCHEMA_VERSION = 2;
const MAX_BACKUPS_PER_USER = 10;

export type BackupReason =
  | 'manual'
  | 'auto-daily'
  | 'pre-reset'
  | 'pre-clear'
  | 'pre-demo'
  | 'pre-restore'
  | 'cli-bulk';

export interface BackupSummary {
  habits: number;
  workouts: number;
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
    goals: payload.data.goals.length,
    benchmarks: payload.data.benchmarks.length,
    todos: payload.data.todos.length,
    calibrations: payload.data.calibrations.length,
    focusSessions: payload.data.focusSessions.length,
    byteSize,
  };
}

export async function buildUserBackupPayload(uid: string): Promise<UserBackupPayload> {
  const ws = await loadWorkspace(uid);
  return {
    app: 'Zeqon',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    userId: uid,
    data: {
      settings: ws.state.settings,
      habits: ws.state.habits,
      workouts: ws.state.workouts,
      goals: ws.state.goals,
      benchmarks: ws.state.benchmarks,
      todos: ws.state.todos,
      calibrations: ws.state.calibrations ?? [],
      focusSessions: ws.state.focusSessions ?? [],
    },
  };
}

export async function createUserBackup(
  uid: string,
  reason: BackupReason = 'manual',
  opts?: { skipIfEmpty?: boolean }
): Promise<{ backup: BackupMetadata; payload: UserBackupPayload } | null> {
  await ensureSchema();
  const payload = await buildUserBackupPayload(uid);
  const summary = summarizePayload(payload);

  const isEmpty =
    summary.habits === 0 &&
    summary.workouts === 0 &&
    summary.goals === 0 &&
    summary.benchmarks === 0 &&
    summary.todos === 0 &&
    summary.calibrations === 0 &&
    summary.focusSessions === 0;

  if (opts?.skipIfEmpty && isEmpty) {
    return null;
  }

  const id = `bkp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const ins = await query<{ created_at: string }>(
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

  // Retain only the latest MAX_BACKUPS_PER_USER snapshots per user
  await query(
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
}

export async function ensureFreshDailyBackup(uid: string): Promise<void> {
  await ensureSchema();
  const recentRes = await query<{ ok: number }>(
    `SELECT 1 AS ok
     FROM user_backups
     WHERE user_id = $1
       AND created_at > NOW() - INTERVAL '24 hours'
     LIMIT 1`,
    [uid]
  );
  if (recentRes.rows.length > 0) return;
  await createUserBackup(uid, 'auto-daily', { skipIfEmpty: true });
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
     ORDER BY created_at DESC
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

export async function restoreUserBackup(
  uid: string,
  backupId: string
): Promise<{ status: 200; restoredAt: string } | { status: 404; error: string }> {
  const existing = await getUserBackupById(uid, backupId);
  if (!existing) {
    return { status: 404, error: 'Backup snapshot not found.' };
  }

  // Always preserve current state before restoring an older snapshot
  await createUserBackup(uid, 'pre-restore', { skipIfEmpty: true });

  const data = existing.payload.data;
  const maxDate = tomorrowDateKey();
  const defaultCreated = toDateKey();
  const currentMonth = toMonthKey();

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    const s = data.settings;
    if (s) {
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
          s.dailyXpTarget ?? 240,
          s.primaryPractice ?? 'both',
          JSON.stringify(s.activePillars ?? []),
          JSON.stringify(s.pillarConfigs ?? {}),
          s.nudgeNotifications ?? true,
          s.compactSidebar ?? false,
          s.timezone ?? null,
          s.bio ?? null,
          JSON.stringify(s.socialLinks ?? []),
        ]
      );
    }

    // Pre-flight cross-tenant ID collision check BEFORE deleting any of this user's rows
    const idGroups: Array<{ table: string; ids: string[] }> = [
      { table: 'habits', ids: (data.habits ?? []).map((h) => h.id).filter(Boolean) },
      { table: 'workouts', ids: (data.workouts ?? []).map((w) => w.id).filter(Boolean) },
      { table: 'goals', ids: (data.goals ?? []).map((g) => g.id).filter(Boolean) },
      { table: 'benchmarks', ids: (data.benchmarks ?? []).map((b) => b.id).filter(Boolean) },
      { table: 'todos', ids: (data.todos ?? []).map((t) => t.id).filter(Boolean) },
      { table: 'focus_sessions', ids: (data.focusSessions ?? []).map((f) => f.id).filter(Boolean) },
    ];
    for (const grp of idGroups) {
      if (grp.ids.length === 0) continue;
      const col = await client.query<{ id: string }>(
        `SELECT id FROM ${grp.table} WHERE id = ANY($1::text[]) AND user_id <> $2 LIMIT 1`,
        [grp.ids, uid]
      );
      if (col.rows.length > 0) {
        throw Object.assign(
          new Error(`Backup contains an ID already owned by another account in ${grp.table}.`),
          { statusCode: 409 }
        );
      }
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
      'goals',
      'benchmarks',
      'todos',
      'daily_calibrations',
      'focus_sessions',
    ] as const) {
      await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
    }

    // Restore habits + nested logs/floors/shields/triggers/urgeSurfs
    for (let idx = 0; idx < (data.habits ?? []).length; idx++) {
      const h = data.habits[idx];
      const monthKey =
        h.monthKey && h.monthKey >= EPOCH_MONTH_KEY ? h.monthKey : currentMonth;
      const bounds = getMonthBounds(monthKey);
      const createdDate = clampEpochDate(
        h.createdAt,
        monthKey === currentMonth ? defaultCreated : bounds.start,
        maxDate
      );
      await client.query(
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
          h.pillar,
          FIXED_HABIT_XP,
          h.targetDaysPerWeek ?? 6,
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
          h.anchorHabitId || null,
          h.goalId || null,
          h.linkedWorkoutCategory || null,
        ]
      );

      for (const dt of new Set(h.completedDates ?? [])) {
        if (dt < EPOCH_START_KEY || dt > maxDate) continue;
        await client.query(
          `INSERT INTO habit_logs (habit_id, user_id, completed_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const dt of new Set(h.floorDates ?? [])) {
        if (dt < EPOCH_START_KEY || dt > maxDate) continue;
        await client.query(
          `INSERT INTO habit_floor_logs (habit_id, user_id, completed_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const dt of new Set(h.shieldDates ?? [])) {
        if (dt < EPOCH_START_KEY || dt > maxDate) continue;
        await client.query(
          `INSERT INTO habit_shield_logs (habit_id, user_id, shield_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const dt of new Set(h.missedDates ?? [])) {
        if (dt < EPOCH_START_KEY || dt > maxDate) continue;
        await client.query(
          `INSERT INTO habit_misses (habit_id, user_id, missed_date)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [h.id, uid, dt]
        );
      }
      for (const tr of h.triggers ?? []) {
        await client.query(
          `INSERT INTO habit_triggers (id, habit_id, user_id, date_key, mood, cue_note)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
          [tr.id, h.id, uid, tr.dateKey, tr.mood, tr.cueNote || null]
        );
      }
      for (const u of h.urgeSurfs ?? []) {
        await client.query(
          `INSERT INTO urge_surfs (id, habit_id, user_id, duration_sec, date_key, xp_earned)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
          [u.id, h.id, uid, u.durationSec || 60, u.dateKey, FIXED_URGE_SURF_XP]
        );
      }
    }

    for (const w of data.workouts ?? []) {
      await client.query(
        `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
         ON CONFLICT (id) DO NOTHING`,
        [
          w.id,
          uid,
          w.title,
          w.category,
          w.pillar,
          w.dateISO,
          w.durationMin,
          w.intensity,
          getFixedWorkoutXp(w.intensity),
          JSON.stringify(w.exercises ?? []),
          w.notes || null,
        ]
      );
    }

    for (const g of data.goals ?? []) {
      const ms = Array.isArray(g.milestones) ? g.milestones : [];
      const done =
        ms.length > 0 &&
        ms.every((m) => Boolean((m as { done?: boolean } | null)?.done));
      await client.query(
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
          g.monthKey && g.monthKey >= EPOCH_MONTH_KEY ? g.monthKey : currentMonth,
        ]
      );
    }

    for (const b of data.benchmarks ?? []) {
      await client.query(
        `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step, month_key, goal_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
        [
          b.id,
          uid,
          b.pillar,
          b.metric,
          b.unit,
          b.current,
          b.target,
          b.actionStep ?? '',
          b.monthKey && b.monthKey >= EPOCH_MONTH_KEY ? b.monthKey : currentMonth,
          b.goalId || null,
        ]
      );
    }

    for (let idx = 0; idx < (data.todos ?? []).length; idx++) {
      const t = data.todos[idx];
      const monthKey =
        t.monthKey ||
        (t.dueDate &&
        (t.horizon === 'daily' || t.horizon === 'weekly' || t.horizon === 'monthly')
          ? monthKeyFromDate(t.dueDate)
          : t.horizon === 'daily' || t.horizon === 'weekly' || t.horizon === 'monthly'
            ? currentMonth
            : null);
      await client.query(
        `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, scheduled_time, notes, month_key, goal_id, sort_order)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (id) DO NOTHING`,
        [
          t.id,
          uid,
          t.title,
          t.horizon,
          t.pillar,
          t.priority,
          Boolean(t.done),
          t.dueDate || null,
          t.scheduledTime || null,
          t.notes || null,
          monthKey,
          t.goalId || null,
          idx,
        ]
      );
    }

    for (const c of data.calibrations ?? []) {
      await client.query(
        `INSERT INTO daily_calibrations (
           user_id, date_key, morning_intention, non_negotiable_todo_id,
           evening_energy, evening_mood, evening_reflection, sleep_hours, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
         ON CONFLICT (user_id, date_key) DO UPDATE SET
           morning_intention = EXCLUDED.morning_intention,
           non_negotiable_todo_id = EXCLUDED.non_negotiable_todo_id,
           evening_energy = EXCLUDED.evening_energy,
           evening_mood = EXCLUDED.evening_mood,
           evening_reflection = EXCLUDED.evening_reflection,
           sleep_hours = EXCLUDED.sleep_hours,
           updated_at = NOW()`,
        [
          uid,
          c.dateKey,
          c.morningIntention || null,
          c.nonNegotiableTodoId || null,
          c.eveningEnergy ?? null,
          c.eveningMood ?? null,
          c.eveningReflection || null,
          c.sleepHours ?? null,
        ]
      );
    }

    for (const f of data.focusSessions ?? []) {
      await client.query(
        `INSERT INTO focus_sessions (
           id, user_id, title, mode, duration_min, linked_todo_id, linked_habit_id,
           pillar, date_key, xp_earned
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO NOTHING`,
        [
          f.id,
          uid,
          f.title,
          f.mode || 'pomodoro',
          f.durationMin || 25,
          f.linkedTodoId || null,
          f.linkedHabitId || null,
          f.pillar || 'productivity',
          f.dateKey,
          getFixedFocusXp(f.durationMin),
        ]
      );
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
  reason: BackupReason = 'cli-bulk'
): Promise<{
  usersProcessed: number;
  backupsCreated: number;
  entries: Array<{ email: string; handle: string; payload: UserBackupPayload }>;
}> {
  await ensureSchema();
  const usersRes = await query<{ id: string; email: string; handle: string }>(
    'SELECT id, email, handle FROM users ORDER BY created_at ASC'
  );
  const entries: Array<{ email: string; handle: string; payload: UserBackupPayload }> = [];
  let backupsCreated = 0;

  for (const user of usersRes.rows) {
    const result = await createUserBackup(user.id, reason);
    if (result) {
      backupsCreated += 1;
      entries.push({
        email: user.email,
        handle: user.handle,
        payload: result.payload,
      });
    }
  }

  return {
    usersProcessed: usersRes.rows.length,
    backupsCreated,
    entries,
  };
}
