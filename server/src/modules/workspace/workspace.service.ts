import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type { workspaceSchema } from './workspace.schema';
import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_XP,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  getMonthBounds,
  getRolling7Days,
  monthKeyFromDate,
  toDateKey,
  toMonthKey,
  tomorrowDateKey,
} from '../../../../shared/dateUtils';
import { clampEpochDate } from '../leaderboard/leaderboard.service';
import { buildSquadFriends } from '../squad/squad.service';

type WorkspacePayload = z.infer<typeof workspaceSchema>['state'];

export async function loadWorkspace(uid: string) {
  await ensureSchema();
  const [
    uRes,
    setRes,
    habRes,
    logRes,
    missRes,
    floorRes,
    shieldRes,
    triggerRes,
    urgeRes,
    woRes,
    goalRes,
    benchRes,
    todoRes,
    calRes,
    focusRes,
    squadData,
  ] = await Promise.all([
    query<{ display_name: string; handle: string }>(
      'SELECT display_name, handle FROM users WHERE id = $1',
      [uid]
    ),
    query<{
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
    }>('SELECT * FROM user_settings WHERE user_id = $1', [uid]),
    query<{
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
              lineage_id,
              habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
       FROM habits WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC`,
      [uid, EPOCH_MONTH_KEY]
    ),
    query<{ habit_id: string; dt: string }>(
      `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
       FROM habit_logs WHERE user_id = $1 AND completed_date >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{ habit_id: string; dt: string }>(
      `SELECT habit_id, TO_CHAR(missed_date, 'YYYY-MM-DD') AS dt
       FROM habit_misses WHERE user_id = $1 AND missed_date >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{ habit_id: string; dt: string }>(
      `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
       FROM habit_floor_logs WHERE user_id = $1 AND completed_date >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{ habit_id: string; dt: string }>(
      `SELECT habit_id, TO_CHAR(shield_date, 'YYYY-MM-DD') AS dt
       FROM habit_shield_logs WHERE user_id = $1 AND shield_date >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{
      id: string;
      habit_id: string;
      date_key: string;
      mood: string;
      cue_note: string | null;
      created_at: string;
    }>(
      `SELECT id, habit_id, TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key, mood, cue_note, created_at
       FROM habit_triggers WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [uid]
    ),
    query<{
      id: string;
      habit_id: string;
      duration_sec: number;
      date_key: string;
      xp_earned: number;
      created_at: string;
    }>(
      `SELECT id, habit_id, duration_sec, TO_CHAR(date_key, 'YYYY-MM-DD') AS date_key, xp_earned, created_at
       FROM urge_surfs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [uid]
    ),
    query<{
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
       FROM workouts WHERE user_id = $1 AND date_iso >= $2 ORDER BY date_iso DESC, created_at DESC`,
      [uid, EPOCH_START_KEY]
    ),
    query<{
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
              xp_reward, milestones, status,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key
       FROM goals WHERE user_id = $1 ORDER BY created_at DESC`,
      [uid, EPOCH_MONTH_KEY]
    ),
    query<{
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
    ),
    query<{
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
              COALESCE(
                TO_CHAR(due_date, 'YYYY-MM-DD'),
                CASE WHEN horizon = 'daily'
                  THEN TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
                  ELSE NULL
                END
              ) AS due_date,
              scheduled_time, notes, month_key, goal_id
       FROM todos WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC`,
      [uid]
    ),
    query<{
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
       FROM daily_calibrations WHERE user_id = $1 ORDER BY date_key DESC LIMIT 60`,
      [uid]
    ),
    query<{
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
       FROM focus_sessions WHERE user_id = $1 ORDER BY completed_at DESC LIMIT 100`,
      [uid]
    ),
    buildSquadFriends(uid),
  ]);

  const userRow = uRes.rows[0];
  const setRow = setRes.rows[0];
  const logsByHabit = new Map<string, string[]>();
  for (const l of logRes.rows) {
    const arr = logsByHabit.get(l.habit_id) ?? [];
    arr.push(l.dt);
    logsByHabit.set(l.habit_id, arr);
  }

  const missesByHabit = new Map<string, string[]>();
  for (const m of missRes.rows) {
    const arr = missesByHabit.get(m.habit_id) ?? [];
    arr.push(m.dt);
    missesByHabit.set(m.habit_id, arr);
  }

  const floorsByHabit = new Map<string, string[]>();
  for (const f of floorRes.rows) {
    const arr = floorsByHabit.get(f.habit_id) ?? [];
    arr.push(f.dt);
    floorsByHabit.set(f.habit_id, arr);
  }

  const shieldsByHabit = new Map<string, string[]>();
  for (const sh of shieldRes.rows) {
    const arr = shieldsByHabit.get(sh.habit_id) ?? [];
    arr.push(sh.dt);
    shieldsByHabit.set(sh.habit_id, arr);
  }

  const triggersByHabit = new Map<
    string,
    Array<{
      id: string;
      habitId: string;
      dateKey: string;
      mood: string;
      cueNote?: string;
      createdAt: string;
    }>
  >();
  for (const tr of triggerRes.rows) {
    const arr = triggersByHabit.get(tr.habit_id) ?? [];
    arr.push({
      id: tr.id,
      habitId: tr.habit_id,
      dateKey: tr.date_key,
      mood: tr.mood,
      cueNote: tr.cue_note || undefined,
      createdAt: tr.created_at,
    });
    triggersByHabit.set(tr.habit_id, arr);
  }

  const urgesByHabit = new Map<
    string,
    Array<{
      id: string;
      habitId: string;
      durationSec: number;
      dateKey: string;
      xpEarned: number;
      createdAt: string;
    }>
  >();
  for (const u of urgeRes.rows) {
    const arr = urgesByHabit.get(u.habit_id) ?? [];
    arr.push({
      id: u.id,
      habitId: u.habit_id,
      durationSec: u.duration_sec,
      dateKey: u.date_key,
      xpEarned: u.xp_earned,
      createdAt: u.created_at,
    });
    urgesByHabit.set(u.habit_id, arr);
  }

  const r7 = getRolling7Days();
  const tKey = toDateKey();

  // Aggregate protected dates across shared lineage ids so streaks remain unbroken across Dec 31 -> Jan 1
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
    const dates = (logsByHabit.get(h.id) ?? []).sort();
    const floorDates = (floorsByHabit.get(h.id) ?? []).sort();
    const shieldDates = (shieldsByHabit.get(h.id) ?? []).sort();
    const protectedSet = new Set([...dates, ...floorDates, ...shieldDates]);
    const missedDates = (missesByHabit.get(h.id) ?? [])
      .filter((d) => !protectedSet.has(d))
      .sort();
    const monthKey =
      h.month_key && h.month_key >= EPOCH_MONTH_KEY ? h.month_key : EPOCH_MONTH_KEY;
    const lineageId = h.lineage_id || h.id;
    const lineageDates = Array.from(datesByLineage.get(lineageId) ?? protectedSet);
    const createdAt = clampEpochDate(h.created_dt, EPOCH_START_KEY, tKey);
    return {
      id: h.id,
      title: h.title,
      pillar: h.pillar,
      xp: FIXED_HABIT_XP,
      targetDaysPerWeek: h.target_days_per_week,
      cue: h.cue || undefined,
      habitType: h.habit_type === 'break' ? 'break' : 'build',
      floorVersion: h.floor_version || undefined,
      phase:
        h.phase === 'morning' || h.phase === 'work' || h.phase === 'evening'
          ? h.phase
          : 'anytime',
      anchorHabitId: h.anchor_habit_id || undefined,
      goalId: h.goal_id || undefined,
      linkedWorkoutCategory:
        h.linked_workout_category === 'calisthenics' ||
        h.linked_workout_category === 'yoga'
          ? h.linked_workout_category
          : undefined,
      completedDates: dates,
      floorDates,
      shieldDates,
      missedDates,
      triggers: triggersByHabit.get(h.id) ?? [],
      urgeSurfs: urgesByHabit.get(h.id) ?? [],
      createdAt,
      monthKey,
      lineageId,
      completedToday: dates.includes(tKey),
      floorToday: floorDates.includes(tKey),
      shieldToday: shieldDates.includes(tKey),
      missedToday: missedDates.includes(tKey),
      history7d: r7.map((d) => protectedSet.has(d.key)),
      streak: computeStreakFromDates(lineageDates),
    };
  });

  const workouts = woRes.rows.map((w) => ({
    id: w.id,
    title: w.title,
    category: w.category,
    pillar: w.pillar,
    dateISO: w.date_iso,
    durationMin: w.duration_min,
    intensity: w.intensity,
    xpEarned: getFixedWorkoutXp(w.intensity),
    exercises: Array.isArray(w.exercises) ? w.exercises : [],
    notes: w.notes || undefined,
  }));

  const goals = goalRes.rows.map((g) => {
    const ms = Array.isArray(g.milestones)
      ? (g.milestones as Array<{ done?: boolean }>)
      : [];
    const allDone = ms.length > 0 && ms.every((m) => Boolean(m?.done));
    return {
      id: g.id,
      title: g.title,
      pillar: g.pillar,
      targetDate: g.target_date,
      xpReward: FIXED_GOAL_XP,
      milestones: Array.isArray(g.milestones) ? g.milestones : [],
      status: allDone ? 'completed' : 'active',
      monthKey: g.month_key >= EPOCH_MONTH_KEY ? g.month_key : EPOCH_MONTH_KEY,
    };
  });

  const benchmarks = benchRes.rows.map((b) => ({
    id: b.id,
    pillar: b.pillar,
    metric: b.metric,
    unit: b.unit,
    current: b.current_value,
    target: b.target_value,
    actionStep: b.action_step,
    monthKey: b.month_key >= EPOCH_MONTH_KEY ? b.month_key : EPOCH_MONTH_KEY,
    goalId: b.goal_id || undefined,
  }));

  const todos = todoRes.rows.map((t) => ({
    id: t.id,
    title: t.title,
    horizon: t.horizon,
    pillar: t.pillar,
    priority: t.priority,
    done: Boolean(t.done),
    dueDate: t.due_date || undefined,
    scheduledTime: t.scheduled_time || undefined,
    notes: t.notes || undefined,
    monthKey: t.month_key || undefined,
    goalId: t.goal_id || undefined,
  }));

  const calibrations = calRes.rows.map((c) => ({
    dateKey: c.date_key,
    morningIntention: c.morning_intention || undefined,
    nonNegotiableTodoId: c.non_negotiable_todo_id || undefined,
    eveningEnergy: c.evening_energy ?? undefined,
    eveningMood: c.evening_mood ?? undefined,
    eveningReflection: c.evening_reflection || undefined,
    sleepHours: c.sleep_hours ?? undefined,
    updatedAt: c.updated_at,
  }));

  const focusSessions = focusRes.rows.map((f) => ({
    id: f.id,
    title: f.title,
    mode:
      f.mode === 'deep' || f.mode === 'custom' ? f.mode : 'pomodoro',
    durationMin: f.duration_min,
    linkedTodoId: f.linked_todo_id || undefined,
    linkedHabitId: f.linked_habit_id || undefined,
    pillar: f.pillar,
    dateKey: f.date_key,
    xpEarned: f.xp_earned,
    completedAt: f.completed_at,
  }));

  return {
    squad: squadData.squad,
    state: {
      baseXp: 0,
      baseMonthlyXp: 0,
      baseWeeklyXp: 0,
      baseStreak: 0,
      nudgedFriendIds: [],
      habits,
      workouts,
      goals,
      benchmarks,
      todos,
      calibrations,
      focusSessions,
      friends: squadData.friends,
      settings: {
        displayName: userRow?.display_name ?? '',
        handle: userRow?.handle ?? '',
        squadName: squadData.squad?.name ?? 'Solo Mode',
        theme: setRow?.theme ?? 'dark',
        dailyXpTarget: setRow?.daily_xp_target ?? 240,
        primaryPractice: setRow?.primary_practice ?? 'both',
        activePillars:
          Array.isArray(setRow?.active_pillars) &&
          setRow.active_pillars.length > 0
            ? setRow.active_pillars
            : setRow?.pillar_configs &&
                Object.keys(setRow.pillar_configs).length > 0
              ? Object.keys(setRow.pillar_configs)
              : [
                  'physical',
                  'mental',
                  'business',
                  'skill',
                  'discipline',
                  'productivity',
                ],
        pillarConfigs: setRow?.pillar_configs ?? {},
        nudgeNotifications: setRow?.nudge_notifications ?? true,
        compactSidebar: setRow?.compact_sidebar ?? false,
        timezone: setRow?.timezone || undefined,
        bio: setRow?.bio ?? undefined,
        socialLinks: Array.isArray(setRow?.social_links)
          ? setRow.social_links
          : [],
      },
    },
  };
}

export async function saveWorkspace(
  uid: string,
  fallbackUser: { displayName: string; handle: string },
  state: WorkspacePayload,
  opts?: { clearExtraTables?: boolean }
): Promise<{ status: 200; syncedAt: string } | { status: 403 | 409; error: string }> {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    // Serialize concurrent workspace saves per user to prevent lost updates/deadlocks
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    // Block cross-tenant ID collisions / IDOR attempts
    const checks: Array<[string, string[]]> = [
      ['habits', state.habits.map((h) => h.id)],
      ['workouts', state.workouts.map((w) => w.id)],
      ['goals', state.goals.map((g) => g.id)],
      ['benchmarks', state.benchmarks.map((b) => b.id)],
      ['todos', state.todos.map((t) => t.id)],
    ].filter((pair): pair is [string, string[]] => pair[1].length > 0);

    for (const [table, ids] of checks) {
      const foreign = await client.query<{ id: string }>(
        `SELECT id FROM ${table} WHERE id = ANY($1::text[]) AND user_id <> $2 LIMIT 1`,
        [ids, uid]
      );
      if (foreign.rows.length > 0) {
        await client.query('ROLLBACK').catch(() => {});
        return { status: 403, error: 'Forbidden resource identifier.' };
      }
    }

    const s = state.settings;
    if (s?.displayName || s?.handle) {
      const normalizedHandle = s.handle
        ? (() => {
            const cleaned = s.handle.trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '').slice(0, 32);
            return cleaned ? `@${cleaned}` : fallbackUser.handle;
          })()
        : fallbackUser.handle;
      try {
        await client.query(
          'UPDATE users SET display_name = $1, handle = $2 WHERE id = $3',
          [
            s.displayName || fallbackUser.displayName,
            normalizedHandle,
            uid,
          ]
        );
      } catch (err) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === '23505') {
          await client.query('ROLLBACK').catch(() => {});
          return { status: 409, error: 'Handle is already in use.' };
        }
        throw err;
      }
    }

    if (s?.squadName && s.squadName !== 'Solo Mode') {
      await client.query(
        `UPDATE squads SET name = $1
         WHERE id IN (
           SELECT squad_id FROM squad_members WHERE user_id = $2 AND role = 'owner'
         )`,
        [s.squadName, uid]
      );
    }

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
           timezone = COALESCE(EXCLUDED.timezone, user_settings.timezone),
           bio = COALESCE(EXCLUDED.bio, user_settings.bio),
           social_links = CASE WHEN EXCLUDED.social_links = '[]'::jsonb THEN user_settings.social_links ELSE EXCLUDED.social_links END,
           updated_at = NOW()`,
        [
          uid,
          s.theme,
          s.dailyXpTarget,
          s.primaryPractice,
          JSON.stringify(s.activePillars),
          JSON.stringify(s.pillarConfigs),
          s.nudgeNotifications,
          s.compactSidebar,
          s.timezone ?? null,
          s.bio ?? null,
          JSON.stringify(s.socialLinks ?? []),
        ]
      );
    }

    // Lock existing habit created_date and month_key server-side so client cannot rewrite history
    const existingHabitsRes = await client.query<{
      id: string;
      created_dt: string;
      month_key: string;
      lineage_id: string | null;
    }>(
      `SELECT id,
              COALESCE(
                TO_CHAR(created_date, 'YYYY-MM-DD'),
                TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
              ) AS created_dt,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key,
              lineage_id
       FROM habits WHERE user_id = $1`,
      [uid, EPOCH_MONTH_KEY]
    );
    const existingHabitMeta = new Map(
      existingHabitsRes.rows.map((r) => [r.id, r])
    );

    const defaultCreated = toDateKey();
    const maxDate = tomorrowDateKey();

    for (const table of [
      'habit_misses',
      'habit_logs',
      'goals',
      'benchmarks',
      'todos',
      'habits',
    ] as const) {
      await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
    }
    if (opts?.clearExtraTables) {
      for (const table of [
        'workout_templates',
        'daily_calibrations',
        'focus_sessions',
      ] as const) {
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
      }
    }
    // Preserve any pre-epoch historical workouts outside the active editable window
    await client.query(
      `DELETE FROM workouts WHERE user_id = $1 AND date_iso >= $2 AND date_iso <= $3`,
      [uid, EPOCH_START_KEY, maxDate]
    );

    if (state.habits.length > 0) {
      const currentMonth = toMonthKey();
      const habitMonthKeys = state.habits.map((h) => {
        const existingMeta = existingHabitMeta.get(h.id);
        const mk = existingMeta?.month_key || h.monthKey || currentMonth;
        return mk < EPOCH_MONTH_KEY ? EPOCH_MONTH_KEY : mk;
      });
      const habitLineageIds = state.habits.map(
        (h) => existingHabitMeta.get(h.id)?.lineage_id || h.lineageId || h.id
      );
      const habitCreatedDates = state.habits.map((h, idx) => {
        const existingMeta = existingHabitMeta.get(h.id);
        if (existingMeta) {
          return clampEpochDate(existingMeta.created_dt, EPOCH_START_KEY, maxDate);
        }
        const bounds = getMonthBounds(habitMonthKeys[idx]);
        const fallback =
          habitMonthKeys[idx] === currentMonth ? defaultCreated : bounds.start;
        return clampEpochDate(h.createdAt, fallback, maxDate);
      });

      await client.query(
        `INSERT INTO habits (
           id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order,
           created_date, month_key, lineage_id,
           habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
         )
         SELECT t.id, $2, t.title, t.pillar, t.xp, t.target_days, t.cue, t.sort_order,
                t.created_date, t.month_key, t.lineage_id,
                t.habit_type, t.floor_version, t.phase, t.anchor_habit_id, t.goal_id, t.linked_workout_category
         FROM UNNEST(
           $1::text[],
           $3::text[],
           $4::text[],
           $5::int[],
           $6::int[],
           $7::text[],
           $8::int[],
           $9::date[],
           $10::text[],
           $11::text[],
           $12::text[],
           $13::text[],
           $14::text[],
           $15::text[],
           $16::text[],
           $17::text[]
         ) AS t(
           id, title, pillar, xp, target_days, cue, sort_order,
           created_date, month_key, lineage_id,
           habit_type, floor_version, phase, anchor_habit_id, goal_id, linked_workout_category
         )`,
        [
          state.habits.map((h) => h.id),
          uid,
          state.habits.map((h) => h.title),
          state.habits.map((h) => h.pillar),
          state.habits.map(() => FIXED_HABIT_XP),
          state.habits.map((h) => h.targetDaysPerWeek),
          state.habits.map((h) => h.cue || null),
          state.habits.map((_, idx) => idx),
          habitCreatedDates,
          habitMonthKeys,
          habitLineageIds,
          state.habits.map((h) => (h.habitType === 'break' ? 'break' : 'build')),
          state.habits.map((h) => h.floorVersion || null),
          state.habits.map((h) =>
            h.phase === 'morning' || h.phase === 'work' || h.phase === 'evening'
              ? h.phase
              : 'anytime'
          ),
          state.habits.map((h) => h.anchorHabitId || null),
          state.habits.map((h) => h.goalId || null),
          state.habits.map((h) => h.linkedWorkoutCategory || null),
        ]
      );

      const logHabitIds: string[] = [];
      const logDates: string[] = [];
      const seenLogs = new Set<string>();
      const missHabitIds: string[] = [];
      const missDates: string[] = [];
      const seenMisses = new Set<string>();

      state.habits.forEach((h, idx) => {
        const completedForHabit = new Set<string>();
        for (const dt of h.completedDates) {
          if (dt < EPOCH_START_KEY || dt > maxDate) continue;
          const key = `${h.id}:${dt}`;
          if (seenLogs.has(key)) continue;
          seenLogs.add(key);
          completedForHabit.add(dt);
          logHabitIds.push(h.id);
          logDates.push(dt);
        }

        const startFloor =
          habitCreatedDates[idx] > EPOCH_START_KEY
            ? habitCreatedDates[idx]
            : EPOCH_START_KEY;
        for (const dt of h.missedDates ?? []) {
          if (dt < startFloor || dt > maxDate || completedForHabit.has(dt)) {
            continue;
          }
          const key = `${h.id}:${dt}`;
          if (seenMisses.has(key)) continue;
          seenMisses.add(key);
          missHabitIds.push(h.id);
          missDates.push(dt);
        }
      });

      if (logHabitIds.length > 0) {
        await client.query(
          `INSERT INTO habit_logs (habit_id, user_id, completed_date)
           SELECT t.habit_id, $2, t.dt
           FROM UNNEST($1::text[], $3::date[]) AS t(habit_id, dt)
           ON CONFLICT DO NOTHING`,
          [logHabitIds, uid, logDates]
        );
      }
      if (missHabitIds.length > 0) {
        await client.query(
          `INSERT INTO habit_misses (habit_id, user_id, missed_date)
           SELECT t.habit_id, $2, t.dt
           FROM UNNEST($1::text[], $3::date[]) AS t(habit_id, dt)
           ON CONFLICT DO NOTHING`,
          [missHabitIds, uid, missDates]
        );
      }
    }

    const validWorkouts = state.workouts.filter(
      (w) => w.dateISO >= EPOCH_START_KEY && w.dateISO <= maxDate
    );
    if (validWorkouts.length > 0) {
      await client.query(
        `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
         SELECT t.id, $2, t.title, t.category, t.pillar, t.date_iso, t.duration_min, t.intensity, t.xp_earned, t.exercises, t.notes
         FROM UNNEST(
           $1::text[],
           $3::text[],
           $4::text[],
           $5::text[],
           $6::date[],
           $7::int[],
           $8::text[],
           $9::int[],
           $10::jsonb[],
           $11::text[]
         ) AS t(id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)`,
        [
          validWorkouts.map((w) => w.id),
          uid,
          validWorkouts.map((w) => w.title),
          validWorkouts.map((w) => w.category),
          validWorkouts.map((w) => w.pillar),
          validWorkouts.map((w) => w.dateISO),
          validWorkouts.map((w) => w.durationMin),
          validWorkouts.map((w) => w.intensity),
          validWorkouts.map((w) => getFixedWorkoutXp(w.intensity)),
          validWorkouts.map((w) => JSON.stringify(w.exercises)),
          validWorkouts.map((w) => w.notes || null),
        ]
      );
    }

    if (state.goals.length > 0) {
      const currentMonth = toMonthKey();
      await client.query(
        `INSERT INTO goals (id, user_id, title, pillar, target_date, xp_reward, milestones, status, month_key)
         SELECT t.id, $2, t.title, t.pillar, t.target_date, t.xp_reward, t.milestones, t.status, t.month_key
         FROM UNNEST(
           $1::text[],
           $3::text[],
           $4::text[],
           $5::date[],
           $6::int[],
           $7::jsonb[],
           $8::text[],
           $9::text[]
         ) AS t(id, title, pillar, target_date, xp_reward, milestones, status, month_key)`,
        [
          state.goals.map((g) => g.id),
          uid,
          state.goals.map((g) => g.title),
          state.goals.map((g) => g.pillar),
          state.goals.map((g) => g.targetDate),
          state.goals.map(() => FIXED_GOAL_XP),
          state.goals.map((g) => JSON.stringify(g.milestones)),
          state.goals.map((g) =>
            g.milestones.length > 0 && g.milestones.every((m) => m.done)
              ? 'completed'
              : 'active'
          ),
          state.goals.map((g) =>
            g.monthKey && g.monthKey >= EPOCH_MONTH_KEY ? g.monthKey : currentMonth
          ),
        ]
      );
    }

    if (state.benchmarks.length > 0) {
      const currentMonth = toMonthKey();
      await client.query(
        `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step, month_key, goal_id)
         SELECT t.id, $2, t.pillar, t.metric, t.unit, t.current_value, t.target_value, t.action_step, t.month_key, t.goal_id
         FROM UNNEST(
           $1::text[],
           $3::text[],
           $4::text[],
           $5::text[],
           $6::double precision[],
           $7::double precision[],
           $8::text[],
           $9::text[],
           $10::text[]
         ) AS t(id, pillar, metric, unit, current_value, target_value, action_step, month_key, goal_id)`,
        [
          state.benchmarks.map((b) => b.id),
          uid,
          state.benchmarks.map((b) => b.pillar),
          state.benchmarks.map((b) => b.metric),
          state.benchmarks.map((b) => b.unit),
          state.benchmarks.map((b) => b.current),
          state.benchmarks.map((b) => b.target),
          state.benchmarks.map((b) => b.actionStep),
          state.benchmarks.map((b) =>
            b.monthKey && b.monthKey >= EPOCH_MONTH_KEY ? b.monthKey : currentMonth
          ),
          state.benchmarks.map((b) => b.goalId || null),
        ]
      );
    }

    if (state.todos.length > 0) {
      const currentMonth = toMonthKey();
      await client.query(
        `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, scheduled_time, notes, month_key, goal_id, sort_order)
         SELECT t.id, $2, t.title, t.horizon, t.pillar, t.priority, t.done, t.due_date, t.scheduled_time, t.notes, t.month_key, t.goal_id, t.sort_order
         FROM UNNEST(
           $1::text[],
           $3::text[],
           $4::text[],
           $5::text[],
           $6::text[],
           $7::boolean[],
           $8::date[],
           $9::text[],
           $10::text[],
           $11::text[],
           $12::text[],
           $13::int[]
         ) AS t(id, title, horizon, pillar, priority, done, due_date, scheduled_time, notes, month_key, goal_id, sort_order)`,
        [
          state.todos.map((t) => t.id),
          uid,
          state.todos.map((t) => t.title),
          state.todos.map((t) => t.horizon),
          state.todos.map((t) => t.pillar),
          state.todos.map((t) => t.priority),
          state.todos.map((t) => t.done),
          state.todos.map((t) => t.dueDate || null),
          state.todos.map((t) => t.scheduledTime || null),
          state.todos.map((t) => t.notes || null),
          state.todos.map((t) => {
            if (t.horizon === 'yearly' || t.horizon === 'lifetime') return null;
            const raw =
              t.monthKey || (t.dueDate ? monthKeyFromDate(t.dueDate) : currentMonth);
            return raw < EPOCH_MONTH_KEY ? EPOCH_MONTH_KEY : raw;
          }),
          state.todos.map((t) => t.goalId || null),
          state.todos.map((_, idx) => idx),
        ]
      );
    }

    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
    return { status: 200, syncedAt: new Date().toISOString() };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function resetUserProgressKeepHabits(uid: string): Promise<void> {
  const client = await getPool().connect();
  const today = toDateKey();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    for (const table of [
      'habit_triggers',
      'urge_surfs',
      'habit_floor_logs',
      'habit_shield_logs',
      'habit_misses',
      'habit_logs',
      'workouts',
      'goals',
      'benchmarks',
      'daily_calibrations',
      'focus_sessions',
    ] as const) {
      await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
    }
    // Clamp created_date inside each habit's own month_key so past-month habits stay valid
    await client.query(
      `UPDATE habits
       SET created_date = LEAST(
         $1::date,
         (DATE_TRUNC('month', TO_DATE(COALESCE(NULLIF(month_key, ''), TO_CHAR($1::date, 'YYYY-MM')) || '-01', 'YYYY-MM-DD'))
           + INTERVAL '1 month' - INTERVAL '1 day')::date
       )
       WHERE user_id = $2`,
      [today, uid]
    );
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function clearUserWorkspace(uid: string): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    for (const table of [
      'habit_triggers',
      'urge_surfs',
      'habit_floor_logs',
      'habit_shield_logs',
      'habit_misses',
      'habit_logs',
      'workouts',
      'workout_templates',
      'goals',
      'benchmarks',
      'todos',
      'daily_calibrations',
      'focus_sessions',
      'habits',
    ] as const) {
      await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
    }
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
