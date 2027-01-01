import { ensureSchema, query } from '../../lib/db';
import { getPresignedUrl, isStorageConfigured } from '../../lib/storage';
import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
  SQUAD_CROWN_BONUS_XP,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  dateFromKey,
  getHabitEffectiveMissDates,
  getMonthBounds,
  getRolling7Days,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
} from '../../../../shared/dateUtils';
import {
  computePillarScores,
  detectSelfGaps,
  evaluateNonCrownBonusXp,
} from '../../../../shared/scoring';
import type {
  Goal,
  Habit,
  SelfGapBenchmark,
  SquadMember,
  WorkoutSession,
} from '../../../../shared/types';

export interface LeaderboardUserRow {
  id: string;
  display_name: string;
  handle: string;
  avatar_key: string | null;
}

export function clampEpochDate(
  raw: string | undefined | null,
  fallback: string,
  maxDateKey: string
): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return fallback >= EPOCH_START_KEY ? fallback : EPOCH_START_KEY;
  }
  const lower = raw < EPOCH_START_KEY ? EPOCH_START_KEY : raw;
  return lower > maxDateKey ? maxDateKey : lower;
}

function groupByUser<T extends { user_id: string }>(
  items: T[]
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const list = map.get(item.user_id);
    if (list) list.push(item);
    else map.set(item.user_id, [item]);
  }
  return map;
}

export async function buildMemberStatsForUsers(
  rows: LeaderboardUserRow[],
  currentUserId: string,
  formatLastAction: (opts: {
    lastWorkout: { title: string; intensity: string } | undefined;
    totalXp: number;
  }) => string
): Promise<SquadMember[]> {
  if (rows.length === 0) return [];

  const userIds = rows.map((r) => r.id);
  const now = new Date();
  const storageReady = isStorageConfigured();

  await ensureSchema();

  const [
    habRes,
    logRes,
    missRes,
    floorRes,
    shieldRes,
    urgeRes,
    focusRes,
    woRes,
    goalRes,
    benchRes,
    setRes,
    sqMemRes,
    avatarUrls,
  ] = await Promise.all([
    query<{
      user_id: string;
      id: string;
      title: string;
      xp: number;
      pillar: string;
      target_days_per_week: number;
      cue: string | null;
      created_dt: string;
      month_key: string;
      lineage_id: string | null;
    }>(
      `SELECT user_id, id, title, xp, pillar, target_days_per_week, cue,
              COALESCE(
                TO_CHAR(created_date, 'YYYY-MM-DD'),
                TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
              ) AS created_dt,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key,
              lineage_id
       FROM habits WHERE user_id = ANY($1::uuid[])`,
      [userIds, EPOCH_MONTH_KEY]
    ),
    query<{ user_id: string; habit_id: string; dt: string }>(
      `SELECT user_id, habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
       FROM habit_logs WHERE user_id = ANY($1::uuid[]) AND completed_date >= $2`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{ user_id: string; habit_id: string; dt: string }>(
      `SELECT user_id, habit_id, TO_CHAR(missed_date, 'YYYY-MM-DD') AS dt
       FROM habit_misses WHERE user_id = ANY($1::uuid[]) AND missed_date >= $2`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{ user_id: string; habit_id: string; dt: string }>(
      `SELECT user_id, habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
       FROM habit_floor_logs WHERE user_id = ANY($1::uuid[]) AND completed_date >= $2`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{ user_id: string; habit_id: string; dt: string }>(
      `SELECT user_id, habit_id, TO_CHAR(shield_date, 'YYYY-MM-DD') AS dt
       FROM habit_shield_logs WHERE user_id = ANY($1::uuid[]) AND shield_date >= $2`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{ user_id: string; dt: string }>(
      `SELECT user_id, TO_CHAR(date_key, 'YYYY-MM-DD') AS dt
       FROM urge_surfs WHERE user_id = ANY($1::uuid[]) AND date_key >= $2`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{ user_id: string; duration_min: number; dt: string }>(
      `SELECT user_id, duration_min, TO_CHAR(date_key, 'YYYY-MM-DD') AS dt
       FROM focus_sessions WHERE user_id = ANY($1::uuid[]) AND date_key >= $2`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{
      user_id: string;
      id: string;
      title: string;
      category: 'calisthenics' | 'yoga';
      pillar: string;
      intensity: 'moderate' | 'high' | 'max';
      duration_min: number;
      dt: string;
    }>(
      `SELECT user_id, id, title, category, pillar, intensity, duration_min,
              TO_CHAR(date_iso, 'YYYY-MM-DD') AS dt
       FROM workouts WHERE user_id = ANY($1::uuid[]) AND date_iso >= $2 ORDER BY date_iso DESC`,
      [userIds, EPOCH_START_KEY]
    ),
    query<{
      user_id: string;
      id: string;
      title: string;
      pillar: string;
      target_dt: string;
      xp_reward: number;
      status: string;
      month_key: string;
      milestones: Array<{ id?: string; title?: string; done?: boolean }>;
    }>(
      `SELECT user_id, id, title, pillar, TO_CHAR(target_date, 'YYYY-MM-DD') AS target_dt,
              xp_reward, status, milestones,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key
       FROM goals WHERE user_id = ANY($1::uuid[])`,
      [userIds, EPOCH_MONTH_KEY]
    ),
    query<{
      user_id: string;
      id: string;
      pillar: string;
      metric: string;
      unit: string;
      current_value: number;
      target_value: number;
      action_step: string;
      month_key: string;
    }>(
      `SELECT user_id, id, pillar, metric, unit, current_value, target_value, action_step,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key
       FROM benchmarks WHERE user_id = ANY($1::uuid[])`,
      [userIds, EPOCH_MONTH_KEY]
    ),
    query<{
      user_id: string;
      daily_xp_target: number;
      pillar_configs: Record<string, unknown>;
      timezone: string | null;
    }>(
      `SELECT user_id, daily_xp_target, pillar_configs, timezone
       FROM user_settings WHERE user_id = ANY($1::uuid[])`,
      [userIds]
    ),
    query<{ user_id: string; squad_id: string }>(
      `SELECT user_id, squad_id
       FROM squad_members WHERE user_id = ANY($1::uuid[])`,
      [userIds]
    ),
    Promise.all(
      rows.map((m) =>
        m.avatar_key && storageReady
          ? getPresignedUrl(m.avatar_key, 21600).catch(() => null)
          : Promise.resolve(null)
      )
    ),
  ]);

  const habRows = habRes.rows;
  const logRows = logRes.rows;
  const missRows = missRes.rows;
  const woRows = woRes.rows;
  const goalRows = goalRes.rows;
  const benchRows = benchRes.rows;
  const setRows = setRes.rows;
  const sqMemRows = sqMemRes.rows;

  const habitsByUser = groupByUser(habRows);
  const logsByUser = groupByUser(logRows);
  const missesByUser = groupByUser(missRows);
  const floorsByUser = groupByUser(floorRes.rows);
  const shieldsByUser = groupByUser(shieldRes.rows);
  const urgesByUser = groupByUser(urgeRes.rows);
  const focusByUser = groupByUser(focusRes.rows);
  const workoutsByUser = groupByUser(woRows);
  const goalsByUser = groupByUser(goalRows);
  const benchmarksByUser = groupByUser(benchRows);
  const settingsByUser = new Map(setRows.map((s) => [s.user_id, s]));
  const squadIdByUser = new Map(sqMemRows.map((s) => [s.user_id, s.squad_id]));
  const colors = ['#4ebfb9', '#c9935b', '#7b8fa6'];

  const computed = rows.map((m, idx) => {
    const rawHabits = habitsByUser.get(m.id) ?? [];
    const userLogs = logsByUser.get(m.id) ?? [];
    const userMisses = missesByUser.get(m.id) ?? [];
    const userFloors = floorsByUser.get(m.id) ?? [];
    const userShields = shieldsByUser.get(m.id) ?? [];
    const userUrges = urgesByUser.get(m.id) ?? [];
    const userFocus = focusByUser.get(m.id) ?? [];
    const rawWorkouts = workoutsByUser.get(m.id) ?? [];
    const rawGoals = goalsByUser.get(m.id) ?? [];
    const rawBenchmarks = benchmarksByUser.get(m.id) ?? [];
    const userSet = settingsByUser.get(m.id);
    const tKey = toDateKeyInTimeZone(now, userSet?.timezone);
    const monthPrefix = toMonthKeyInTimeZone(now, userSet?.timezone);
    const userToday = dateFromKey(tKey);
    const rolling = getRolling7Days(userToday);
    const weekKeys = new Set(rolling.map((d) => d.key));
    const windowDays = Math.max(1, weekKeys.size);

    const logsByHabit = new Map<string, string[]>();
    for (const row of userLogs) {
      const list = logsByHabit.get(row.habit_id);
      if (list) list.push(row.dt);
      else logsByHabit.set(row.habit_id, [row.dt]);
    }

    const missesByHabit = new Map<string, string[]>();
    for (const row of userMisses) {
      const list = missesByHabit.get(row.habit_id);
      if (list) list.push(row.dt);
      else missesByHabit.set(row.habit_id, [row.dt]);
    }

    const floorsByHabit = new Map<string, string[]>();
    for (const row of userFloors) {
      const list = floorsByHabit.get(row.habit_id);
      if (list) list.push(row.dt);
      else floorsByHabit.set(row.habit_id, [row.dt]);
    }

    const shieldsByHabit = new Map<string, string[]>();
    for (const row of userShields) {
      const list = shieldsByHabit.get(row.habit_id);
      if (list) list.push(row.dt);
      else shieldsByHabit.set(row.habit_id, [row.dt]);
    }

    const allDates: string[] = [];
    let habitTotalXp = 0;
    let habitMonthXp = 0;
    let habitWeekXp = 0;
    let todayHabitXp = 0;
    let weekChecks = 0;

    const datesByLineage = new Map<string, Set<string>>();
    for (const h of rawHabits) {
      const lin = h.lineage_id || h.id;
      const set = datesByLineage.get(lin) ?? new Set<string>();
      for (const dt of logsByHabit.get(h.id) ?? []) {
        if (dt >= EPOCH_START_KEY) set.add(dt);
      }
      for (const dt of floorsByHabit.get(h.id) ?? []) {
        if (dt >= EPOCH_START_KEY) set.add(dt);
      }
      for (const dt of shieldsByHabit.get(h.id) ?? []) {
        if (dt >= EPOCH_START_KEY) set.add(dt);
      }
      datesByLineage.set(lin, set);
    }

    const allHabits: Habit[] = rawHabits.map((h) => {
      const completed = (logsByHabit.get(h.id) ?? []).filter(
        (d) => d >= EPOCH_START_KEY
      );
      const floorDates = (floorsByHabit.get(h.id) ?? []).filter(
        (d) => d >= EPOCH_START_KEY
      );
      const shieldDates = (shieldsByHabit.get(h.id) ?? []).filter(
        (d) => d >= EPOCH_START_KEY
      );
      const explicitMisses = (missesByHabit.get(h.id) ?? []).filter(
        (d) => d >= EPOCH_START_KEY
      );
      const createdAt = clampEpochDate(h.created_dt, EPOCH_START_KEY, tKey);
      const monthKey = h.month_key || EPOCH_MONTH_KEY;
      const { start: monthStart, end: monthEnd } = getMonthBounds(monthKey);
      const lineageId = h.lineage_id || h.id;
      const lineageDates = Array.from(datesByLineage.get(lineageId) ?? completed);
      const effectiveMisses = getHabitEffectiveMissDates({
        completedDates: completed,
        missedDates: explicitMisses,
        floorDates,
        shieldDates,
        createdAt,
        monthKey,
        todayKey: tKey,
      });

      if (monthKey === monthPrefix) {
        if (completed.includes(tKey)) todayHabitXp += FIXED_HABIT_XP;
        else if (floorDates.includes(tKey)) todayHabitXp += FIXED_HABIT_FLOOR_XP;
        if (effectiveMisses.includes(tKey)) todayHabitXp -= FIXED_HABIT_MISS_XP;
      }

      for (const dt of completed) {
        if (dt < monthStart || dt > monthEnd) continue;
        allDates.push(dt);
        habitTotalXp += FIXED_HABIT_XP;
        if (dt.startsWith(monthPrefix)) habitMonthXp += FIXED_HABIT_XP;
        if (weekKeys.has(dt)) {
          habitWeekXp += FIXED_HABIT_XP;
          weekChecks++;
        }
      }

      for (const dt of floorDates) {
        if (dt < monthStart || dt > monthEnd) continue;
        allDates.push(dt);
        habitTotalXp += FIXED_HABIT_FLOOR_XP;
        if (dt.startsWith(monthPrefix)) habitMonthXp += FIXED_HABIT_FLOOR_XP;
        if (weekKeys.has(dt)) {
          habitWeekXp += FIXED_HABIT_FLOOR_XP;
          weekChecks++;
        }
      }

      for (const dt of shieldDates) {
        if (dt < monthStart || dt > monthEnd) continue;
        allDates.push(dt);
      }

      for (const dt of effectiveMisses) {
        habitTotalXp -= FIXED_HABIT_MISS_XP;
        if (dt.startsWith(monthPrefix)) habitMonthXp -= FIXED_HABIT_MISS_XP;
        if (weekKeys.has(dt)) habitWeekXp -= FIXED_HABIT_MISS_XP;
      }

      return {
        id: h.id,
        title: h.title,
        pillar: h.pillar,
        xp: FIXED_HABIT_XP,
        streak: computeStreakFromDates(lineageDates, userToday),
        targetDaysPerWeek: h.target_days_per_week ?? 6,
        completedToday: completed.includes(tKey),
        floorToday: floorDates.includes(tKey),
        shieldToday: shieldDates.includes(tKey),
        missedToday: effectiveMisses.includes(tKey),
        completedDates: completed,
        floorDates,
        shieldDates,
        missedDates: explicitMisses,
        createdAt,
        monthKey,
        lineageId,
        history7d: rolling.map(
          (d) =>
            completed.includes(d.key) ||
            floorDates.includes(d.key) ||
            shieldDates.includes(d.key)
        ),
        cue: h.cue ?? undefined,
      };
    });

    const urgeTotalXp = userUrges.length * FIXED_URGE_SURF_XP;
    const urgeMonthXp = userUrges.filter((u) => u.dt.startsWith(monthPrefix)).length * FIXED_URGE_SURF_XP;
    const urgeWeekXp = userUrges.filter((u) => weekKeys.has(u.dt)).length * FIXED_URGE_SURF_XP;
    const urgeTodayXp = userUrges.filter((u) => u.dt === tKey).length * FIXED_URGE_SURF_XP;

    const focusTotalXp = userFocus.reduce((s, f) => s + getFixedFocusXp(f.duration_min), 0);
    const focusMonthXp = userFocus
      .filter((f) => f.dt.startsWith(monthPrefix))
      .reduce((s, f) => s + getFixedFocusXp(f.duration_min), 0);
    const focusWeekXp = userFocus
      .filter((f) => weekKeys.has(f.dt))
      .reduce((s, f) => s + getFixedFocusXp(f.duration_min), 0);
    const focusTodayXp = userFocus
      .filter((f) => f.dt === tKey)
      .reduce((s, f) => s + getFixedFocusXp(f.duration_min), 0);

    // Current-month active habits drive live gap detection, daily rate, and pillar scores
    const habits = allHabits.filter((h) => h.monthKey === monthPrefix);

    const workouts: WorkoutSession[] = rawWorkouts
      .filter((w) => w.dt >= EPOCH_START_KEY)
      .map((w) => ({
        id: w.id,
        title: w.title,
        category: w.category,
        pillar: w.pillar,
        dateISO: w.dt,
        durationMin: w.duration_min || 0,
        intensity: w.intensity,
        xpEarned: getFixedWorkoutXp(w.intensity),
        exercises: [],
      }));

    const workoutTotalXp = workouts.reduce((s, w) => s + w.xpEarned, 0);
    const workoutMonthXp = workouts
      .filter((w) => w.dateISO.startsWith(monthPrefix))
      .reduce((s, w) => s + w.xpEarned, 0);
    const workoutWeekXp = workouts
      .filter((w) => weekKeys.has(w.dateISO))
      .reduce((s, w) => s + w.xpEarned, 0);
    const todayWorkoutXp = workouts
      .filter((w) => w.dateISO === tKey)
      .reduce((s, w) => s + w.xpEarned, 0);

    const goals: Goal[] = rawGoals.map((g) => {
      const ms = Array.isArray(g.milestones)
        ? g.milestones.map((x, i) => ({
            id: String(x.id || `ms-${i}`),
            title: String(x.title || 'Milestone'),
            done: Boolean(x.done),
          }))
        : [];
      const doneCount = ms.filter((x) => x.done).length;
      const completed = ms.length > 0 && doneCount === ms.length;
      return {
        id: g.id,
        title: g.title,
        pillar: g.pillar,
        targetDate: g.target_dt,
        xpReward: FIXED_GOAL_XP,
        milestones: ms,
        status: completed ? 'completed' : 'active',
        monthKey: g.month_key || EPOCH_MONTH_KEY,
      };
    });

    const goalXp = goals.reduce((s, g) => {
      const doneCount = g.milestones.filter((x) => x.done).length;
      return (
        s +
        doneCount * FIXED_MILESTONE_XP +
        (g.status === 'completed' ? FIXED_GOAL_XP : 0)
      );
    }, 0);
    const goalMonthXp = goals
      .filter((g) => g.monthKey === monthPrefix)
      .reduce((s, g) => {
        const doneCount = g.milestones.filter((x) => x.done).length;
        return (
          s +
          doneCount * FIXED_MILESTONE_XP +
          (g.status === 'completed' ? FIXED_GOAL_XP : 0)
        );
      }, 0);

    const allBenchmarks: SelfGapBenchmark[] = rawBenchmarks.map((b) => ({
      id: b.id,
      pillar: b.pillar,
      metric: b.metric,
      unit: b.unit,
      current: b.current_value,
      target: b.target_value,
      actionStep: b.action_step,
      monthKey: b.month_key || EPOCH_MONTH_KEY,
    }));
    const benchmarks = allBenchmarks.filter((b) => b.monthKey === monthPrefix);

    const baseTotalXp =
      habitTotalXp + workoutTotalXp + goalXp + urgeTotalXp + focusTotalXp;
    const baseMonthlyXp =
      habitMonthXp + workoutMonthXp + goalMonthXp + urgeMonthXp + focusMonthXp;
    const weeklyXp =
      habitWeekXp + workoutWeekXp + urgeWeekXp + focusWeekXp;
    const todayXp =
      todayHabitXp + todayWorkoutXp + urgeTodayXp + focusTodayXp;
    const streakDays = computeStreakFromDates(allDates, userToday);

    const activePillars =
      userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
        ? Object.keys(userSet.pillar_configs)
        : [];
    const detectedGaps = detectSelfGaps({
      habits,
      benchmarks,
      workouts,
      goals: goals.filter((g) => g.monthKey === monthPrefix),
      activePillars,
      weekKeys,
      windowDays,
    });

    const pillarConfigCount =
      userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
        ? Object.keys(userSet.pillar_configs).length
        : 0;
    const pillarCount = Math.max(1, pillarConfigCount > 0 ? pillarConfigCount : 6);
    const dailyXpTarget = Math.max(1, userSet?.daily_xp_target ?? 240);

    // Evaluate lifetime achievements against all-time history so month rollover never wipes earned trophies/XP
    const nonCrownBonus = evaluateNonCrownBonusXp({
      habits: allHabits,
      workouts,
      goals,
      benchmarks: allBenchmarks,
      userStreak: streakDays,
      userXp: baseTotalXp,
      todayXp,
      dailyXpTarget,
      detectedGapCount: detectedGaps.length,
      pillarCount,
    });

    const nonCrownXp = baseTotalXp + nonCrownBonus;
    const habitRatePct =
      habits.length > 0
        ? Math.min(
            100,
            Math.round((weekChecks / (habits.length * windowDays)) * 100)
          )
        : 0;

    const pillarIds = Array.from(
      new Set<string>([
        'physical',
        'mental',
        'business',
        'skill',
        'discipline',
        'productivity',
        ...(userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
          ? Object.keys(userSet.pillar_configs)
          : []),
        ...habits.map((h) => h.pillar),
        ...benchmarks.map((b) => b.pillar),
        ...workouts.map((w) => w.pillar),
      ])
    );

    const pillarScores = computePillarScores({
      pillarIds,
      habits,
      benchmarks,
      workouts,
      weekKeys,
      windowDays,
    });

    const initials = m.display_name
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2);

    return {
      idx,
      m,
      squadId: squadIdByUser.get(m.id) ?? null,
      baseTotalXp,
      baseMonthlyXp,
      weeklyXp,
      nonCrownBonus,
      nonCrownXp,
      streakDays,
      workoutsThisWeek: workouts.filter((w) => weekKeys.has(w.dateISO)).length,
      habitRatePct,
      pillarScores,
      lastWo: workouts[0],
      initials: initials || 'ZQ',
    };
  });

  // Pass 2: determine each real squad's (>= 2 members) top non-crown XP leader for Squad #1 Crown
  const squadMemberCounts = new Map<string, number>();
  const squadTopXp = new Map<string, number>();
  for (const c of computed) {
    if (!c.squadId) continue;
    squadMemberCounts.set(
      c.squadId,
      (squadMemberCounts.get(c.squadId) ?? 0) + 1
    );
    if (c.baseTotalXp <= 0) continue;
    const prev = squadTopXp.get(c.squadId);
    if (prev === undefined || c.nonCrownXp > prev) {
      squadTopXp.set(c.squadId, c.nonCrownXp);
    }
  }

  return computed.map((c) => {
    const isRealSquad = Boolean(
      c.squadId && (squadMemberCounts.get(c.squadId) ?? 0) >= 2
    );
    const crownBonus =
      isRealSquad &&
      c.squadId &&
      c.baseTotalXp > 0 &&
      squadTopXp.get(c.squadId) === c.nonCrownXp
        ? SQUAD_CROWN_BONUS_XP
        : 0;
    const achievementBonusXp =
      c.baseTotalXp > 0 ? c.nonCrownBonus + crownBonus : 0;
    const totalXp = c.baseTotalXp + achievementBonusXp;
    // Monthly XP strictly reflects this month's activity (never inflated by lifetime trophy bonuses)
    const monthlyXp = c.baseMonthlyXp;

    return {
      id: c.m.id,
      name: c.m.display_name,
      handle: c.m.handle,
      avatarInitials: c.initials,
      avatarUrl: avatarUrls[c.idx] ?? null,
      accentColor: colors[c.idx % colors.length],
      isCurrentUser: c.m.id === currentUserId,
      totalXp,
      monthlyXp,
      weeklyXp: c.weeklyXp,
      nonCrownXp: c.nonCrownXp,
      streakDays: c.streakDays,
      workoutsThisWeek: c.workoutsThisWeek,
      habitRatePct: c.habitRatePct,
      lastAction: formatLastAction({ lastWorkout: c.lastWo, totalXp }),
      pillarScores: c.pillarScores,
    };
  });
}
