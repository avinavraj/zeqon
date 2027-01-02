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
} from './constants';
import {
  computeStreakFromDates,
  getHabitEffectiveMissDates,
  getMonthBounds,
} from './dateUtils';
import {
  computePillarScores,
  detectSelfGaps,
  evaluateAchievementStatuses,
  evaluateNonCrownBonusXp,
} from './scoring';
import type {
  DetectedGap,
  Goal,
  Habit,
  SelfGapBenchmark,
  WorkoutSession,
} from './types';

/** Rounded Epley estimated 1RM shared across Live Workout PRs & Dashboard PBs */
export function computeE1Rm(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps) || weightKg <= 0 || reps <= 0) {
    return 0;
  }
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export interface XpEngineHabitInput {
  id: string;
  title: string;
  pillar: string;
  targetDaysPerWeek?: number;
  cue?: string | null;
  createdAt: string;
  monthKey: string;
  lineageId?: string | null;
  completedDates: string[];
  floorDates?: string[];
  shieldDates?: string[];
  missedDates?: string[];
}

export interface XpEngineResult {
  allHabits: Habit[];
  currentHabits: Habit[];
  allDates: string[];
  baseTotalXp: number;
  baseMonthlyXp: number;
  weeklyXp: number;
  todayXp: number;
  streakDays: number;
  habitRatePct: number;
  weekChecks: number;
  detectedGaps: DetectedGap[];
  pillarScores: Record<string, number>;
  nonCrownBonusXp: number;
  nonCrownXp: number;
  workoutTotalXp: number;
  workoutMonthXp: number;
  workoutWeekXp: number;
  todayWorkoutXp: number;
  goalTotalXp: number;
  goalMonthXp: number;
  urgeTotalXp: number;
  urgeMonthXp: number;
  urgeWeekXp: number;
  urgeTodayXp: number;
  focusTotalXp: number;
  focusMonthXp: number;
  focusWeekXp: number;
  focusTodayXp: number;
  habitTotalXp: number;
  habitMonthXp: number;
  habitWeekXp: number;
  habitTodayXp: number;
}

/**
 * Single source of truth for XP, streaks, monthly isolation, gap detection,
 * pillar scores, and non-crown achievement bonuses across Leaderboard, Profile,
 * and client telemetry.
 */
export function computeUserXpSnapshot(opts: {
  habits: XpEngineHabitInput[];
  workouts: WorkoutSession[];
  goals: Goal[];
  benchmarks: SelfGapBenchmark[];
  urgeDates: string[];
  focusSessions: Array<{ dateKey: string; durationMin: number }>;
  todayKey: string;
  monthKey: string;
  userTodayDate: Date;
  rollingDays: Array<{ key: string }>;
  weekKeys: Set<string>;
  dailyXpTarget: number;
  pillarCount: number;
  activePillars?: string[];
  pillarIds: string[];
}): XpEngineResult {
  const {
    todayKey,
    monthKey,
    userTodayDate,
    rollingDays,
    weekKeys,
    dailyXpTarget,
    pillarCount,
    activePillars,
    pillarIds,
  } = opts;
  const monthRollingDays = rollingDays.filter((d) => d.key.startsWith(monthKey));
  const activeHabitDays = monthRollingDays.length > 0 ? monthRollingDays : rollingDays;
  const monthWeekKeys = new Set(activeHabitDays.map((d) => d.key));
  const monthWindowDays = Math.max(1, monthWeekKeys.size);

  const datesByLineage = new Map<string, Set<string>>();
  for (const h of opts.habits) {
    const lin = h.lineageId || h.id;
    const hMonth = h.monthKey || EPOCH_MONTH_KEY;
    const { start: mStart, end: mEnd } = getMonthBounds(hMonth);
    const set = datesByLineage.get(lin) ?? new Set<string>();
    for (const dt of h.completedDates) {
      if (dt >= EPOCH_START_KEY && dt >= mStart && dt <= mEnd) set.add(dt);
    }
    for (const dt of h.floorDates ?? []) {
      if (dt >= EPOCH_START_KEY && dt >= mStart && dt <= mEnd) set.add(dt);
    }
    for (const dt of h.shieldDates ?? []) {
      if (dt >= EPOCH_START_KEY && dt >= mStart && dt <= mEnd) set.add(dt);
    }
    datesByLineage.set(lin, set);
  }

  const allDates: string[] = [];
  let habitTotalXp = 0;
  let habitMonthXp = 0;
  let habitWeekXp = 0;
  let habitTodayXp = 0;
  let weekChecks = 0;

  const allHabits: Habit[] = opts.habits.map((h) => {
    const completed = h.completedDates.filter((d) => d >= EPOCH_START_KEY);
    const floorDates = (h.floorDates ?? []).filter((d) => d >= EPOCH_START_KEY);
    const shieldDates = (h.shieldDates ?? []).filter((d) => d >= EPOCH_START_KEY);
    const explicitMisses = (h.missedDates ?? []).filter((d) => d >= EPOCH_START_KEY);
    const hMonth = h.monthKey || EPOCH_MONTH_KEY;
    const { start: monthStart, end: monthEnd } = getMonthBounds(hMonth);
    const lineageId = h.lineageId || h.id;
    const lineageDates = Array.from(datesByLineage.get(lineageId) ?? completed);
    const effectiveMisses = getHabitEffectiveMissDates({
      completedDates: completed,
      missedDates: explicitMisses,
      floorDates,
      shieldDates,
      createdAt: h.createdAt,
      monthKey: hMonth,
      todayKey,
    });

    if (hMonth === monthKey) {
      if (completed.includes(todayKey)) habitTodayXp += FIXED_HABIT_XP;
      else if (floorDates.includes(todayKey)) habitTodayXp += FIXED_HABIT_FLOOR_XP;
      if (effectiveMisses.includes(todayKey)) habitTodayXp -= FIXED_HABIT_MISS_XP;
    }

    for (const dt of completed) {
      if (dt < monthStart || dt > monthEnd) continue;
      allDates.push(dt);
      habitTotalXp += FIXED_HABIT_XP;
      if (dt.startsWith(monthKey)) habitMonthXp += FIXED_HABIT_XP;
      if (weekKeys.has(dt)) {
        habitWeekXp += FIXED_HABIT_XP;
        weekChecks += 1;
      }
    }

    for (const dt of floorDates) {
      if (dt < monthStart || dt > monthEnd) continue;
      allDates.push(dt);
      habitTotalXp += FIXED_HABIT_FLOOR_XP;
      if (dt.startsWith(monthKey)) habitMonthXp += FIXED_HABIT_FLOOR_XP;
      if (weekKeys.has(dt)) {
        habitWeekXp += FIXED_HABIT_FLOOR_XP;
        weekChecks += 1;
      }
    }

    for (const dt of shieldDates) {
      if (dt < monthStart || dt > monthEnd) continue;
      allDates.push(dt);
    }

    for (const dt of effectiveMisses) {
      habitTotalXp -= FIXED_HABIT_MISS_XP;
      if (dt.startsWith(monthKey)) habitMonthXp -= FIXED_HABIT_MISS_XP;
      if (weekKeys.has(dt)) habitWeekXp -= FIXED_HABIT_MISS_XP;
    }

    return {
      id: h.id,
      title: h.title,
      pillar: h.pillar,
      xp: FIXED_HABIT_XP,
      streak: computeStreakFromDates(lineageDates, userTodayDate),
      targetDaysPerWeek: h.targetDaysPerWeek ?? 6,
      completedToday: completed.includes(todayKey),
      floorToday: floorDates.includes(todayKey),
      shieldToday: shieldDates.includes(todayKey),
      missedToday: effectiveMisses.includes(todayKey),
      completedDates: completed,
      floorDates,
      shieldDates,
      missedDates: explicitMisses,
      createdAt: h.createdAt,
      monthKey: hMonth,
      lineageId,
      history7d: activeHabitDays.map(
        (d) =>
          completed.includes(d.key) ||
          floorDates.includes(d.key) ||
          shieldDates.includes(d.key)
      ),
      cue: h.cue ?? undefined,
    };
  });

  const currentHabits = allHabits.filter((h) => h.monthKey === monthKey);
  const currentGoals = opts.goals.filter(
    (g) => (g.monthKey || EPOCH_MONTH_KEY) === monthKey
  );
  const currentBenchmarks = opts.benchmarks.filter(
    (b) => (b.monthKey || EPOCH_MONTH_KEY) === monthKey
  );

  const normalizedWorkouts = opts.workouts.map((w) => ({
    ...w,
    xpEarned: getFixedWorkoutXp(w.intensity),
  }));
  const workoutTotalXp = normalizedWorkouts.reduce((s, w) => s + w.xpEarned, 0);
  const workoutMonthXp = normalizedWorkouts
    .filter((w) => w.dateISO.startsWith(monthKey))
    .reduce((s, w) => s + w.xpEarned, 0);
  const workoutWeekXp = normalizedWorkouts
    .filter((w) => weekKeys.has(w.dateISO))
    .reduce((s, w) => s + w.xpEarned, 0);
  const todayWorkoutXp = normalizedWorkouts
    .filter((w) => w.dateISO === todayKey)
    .reduce((s, w) => s + w.xpEarned, 0);

  const goalTotalXp = opts.goals.reduce((s, g) => {
    const doneCount = g.milestones.filter((x) => x.done).length;
    return (
      s +
      doneCount * FIXED_MILESTONE_XP +
      (g.status === 'completed' ? FIXED_GOAL_XP : 0)
    );
  }, 0);
  const goalMonthXp = currentGoals.reduce((s, g) => {
    const doneCount = g.milestones.filter((x) => x.done).length;
    return (
      s +
      doneCount * FIXED_MILESTONE_XP +
      (g.status === 'completed' ? FIXED_GOAL_XP : 0)
    );
  }, 0);

  const validUrgeDates = opts.urgeDates.filter((d) => d >= EPOCH_START_KEY);
  const urgeTotalXp = validUrgeDates.length * FIXED_URGE_SURF_XP;
  const urgeMonthXp =
    validUrgeDates.filter((d) => d.startsWith(monthKey)).length * FIXED_URGE_SURF_XP;
  const urgeWeekXp =
    validUrgeDates.filter((d) => weekKeys.has(d)).length * FIXED_URGE_SURF_XP;
  const urgeTodayXp =
    validUrgeDates.filter((d) => d === todayKey).length * FIXED_URGE_SURF_XP;

  const focusTotalXp = opts.focusSessions.reduce(
    (s, f) => s + getFixedFocusXp(f.durationMin),
    0
  );
  const focusMonthXp = opts.focusSessions
    .filter((f) => f.dateKey.startsWith(monthKey))
    .reduce((s, f) => s + getFixedFocusXp(f.durationMin), 0);
  const focusWeekXp = opts.focusSessions
    .filter((f) => weekKeys.has(f.dateKey))
    .reduce((s, f) => s + getFixedFocusXp(f.durationMin), 0);
  const focusTodayXp = opts.focusSessions
    .filter((f) => f.dateKey === todayKey)
    .reduce((s, f) => s + getFixedFocusXp(f.durationMin), 0);

  const baseTotalXp =
    habitTotalXp + workoutTotalXp + goalTotalXp + urgeTotalXp + focusTotalXp;
  const baseMonthlyXp =
    habitMonthXp + workoutMonthXp + goalMonthXp + urgeMonthXp + focusMonthXp;
  const weeklyXp = habitWeekXp + workoutWeekXp + urgeWeekXp + focusWeekXp;
  const todayXp = habitTodayXp + todayWorkoutXp + urgeTodayXp + focusTodayXp;
  const streakDays = computeStreakFromDates(allDates, userTodayDate);

  const detectedGaps = detectSelfGaps({
    habits: currentHabits,
    benchmarks: currentBenchmarks,
    workouts: normalizedWorkouts,
    goals: currentGoals,
    activePillars,
    weekKeys: monthWeekKeys,
    windowDays: monthWindowDays,
    todayKey,
  });

  // Evaluate lifetime achievements across ALL history so month rollover never wipes earned XP
  const nonCrownBonusXp = evaluateNonCrownBonusXp({
    habits: allHabits,
    workouts: normalizedWorkouts,
    goals: opts.goals,
    benchmarks: opts.benchmarks,
    userStreak: streakDays,
    userXp: baseTotalXp,
    todayXp,
    dailyXpTarget: Math.max(1, dailyXpTarget),
    detectedGapCount: detectedGaps.length,
    pillarCount: Math.max(1, pillarCount),
    currentMonthKey: monthKey,
  });

  const nonCrownXp = baseTotalXp + nonCrownBonusXp;
  const currentMonthWeekChecks = currentHabits.reduce(
    (sum, h) => sum + h.history7d.filter(Boolean).length,
    0
  );
  const habitRatePct =
    currentHabits.length > 0
      ? Math.min(
          100,
          Math.round(
            (currentMonthWeekChecks / (currentHabits.length * monthWindowDays)) * 100
          )
        )
      : 0;

  const pillarScores = computePillarScores({
    pillarIds,
    habits: currentHabits,
    benchmarks: currentBenchmarks,
    workouts: normalizedWorkouts,
    weekKeys: monthWeekKeys,
    windowDays: monthWindowDays,
  });

  return {
    allHabits,
    currentHabits,
    allDates,
    baseTotalXp,
    baseMonthlyXp,
    weeklyXp,
    todayXp,
    streakDays,
    habitRatePct,
    weekChecks,
    detectedGaps,
    pillarScores,
    nonCrownBonusXp,
    nonCrownXp,
    workoutTotalXp,
    workoutMonthXp,
    workoutWeekXp,
    todayWorkoutXp,
    goalTotalXp,
    goalMonthXp,
    urgeTotalXp,
    urgeMonthXp,
    urgeWeekXp,
    urgeTodayXp,
    focusTotalXp,
    focusMonthXp,
    focusWeekXp,
    focusTodayXp,
    habitTotalXp,
    habitMonthXp,
    habitWeekXp,
    habitTodayXp,
  };
}

export { evaluateAchievementStatuses };
