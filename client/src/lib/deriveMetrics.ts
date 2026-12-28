import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_HABIT_MISS_XP,
} from '../../../shared/constants';
import {
  computeStreakFromDates,
  getHabitEffectiveMissDates,
  getRolling7Days,
  monthKeyFromDate,
  toDateKey,
  toMonthKey,
} from '../../../shared/dateUtils';
import {
  ACHIEVEMENTS,
  computePillarScores,
  detectSelfGaps,
  evaluateAchievementStatuses,
  evaluateNonCrownBonusXp,
} from '../../../shared/scoring';
import { DEFAULT_PILLAR_CONFIGS } from './seedData';
import type {
  AchievementDef,
  DetectedGap,
  ExerciseEntry,
  LifePillar,
  PillarMeta,
  SquadMember,
  WorkoutSession,
  ZeqonState,
} from '../types/zeqon';

export interface PersonalBest {
  key: string;
  name: string;
  bestAmount: number;
  unit: ExerciseEntry['unit'];
  category: WorkoutSession['category'];
  dateISO: string;
  bestWeightKg?: number;
  estimated1Rm?: number;
}

export interface DerivedZeqonMetrics {
  pillars: Record<LifePillar, PillarMeta>;
  pillarList: PillarMeta[];
  userTotalXp: number;
  userMonthlyXp: number;
  userWeeklyXp: number;
  todayXpEarned: number;
  userStreak: number;
  achievementBonusXp: number;
  personalBests: PersonalBest[];
  workoutPrExerciseIds: string[];
  squadLeaderboard: SquadMember[];
  currentUserMember: SquadMember;
  currentUserRank: number;
  detectedGaps: DetectedGap[];
  pillarScores: Record<LifePillar, number>;
  achievementStatuses: Array<{
    def: AchievementDef;
    unlocked: boolean;
    progress: number;
    max: number;
  }>;
}

/**
 * Pure selector computing pillar metadata, XP, streaks, personal bests,
 * gaps, squad ranking, and achievements from the workspace state.
 */
export function deriveZeqonMetrics(opts: {
  state: ZeqonState;
  avatarUrl?: string | null;
  liveFriends: SquadMember[] | null;
}): DerivedZeqonMetrics {
  const { state, avatarUrl, liveFriends } = opts;

  const rawConfigs =
    state.settings.pillarConfigs &&
    Object.keys(state.settings.pillarConfigs).length > 0
      ? state.settings.pillarConfigs
      : DEFAULT_PILLAR_CONFIGS;

  const pillars = {} as Record<LifePillar, PillarMeta>;
  Object.keys(rawConfigs).forEach((pid) => {
    const cfg = rawConfigs[pid];
    pillars[pid] = {
      id: pid,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      color: cfg.color,
      description: cfg.description,
      glow: `${cfg.color}26`,
    };
  });
  const pillarList = Object.values(pillars);

  const rolling = getRolling7Days();
  const windowDays = Math.max(1, rolling.length);
  const weekKeySet = new Set(rolling.map((d) => d.key));
  const todayKey = toDateKey();
  const monthKey = toMonthKey();

  const datesByLineage = new Map<string, Set<string>>();
  for (const h of state.habits) {
    const lin = h.lineageId || h.id;
    const set = datesByLineage.get(lin) ?? new Set<string>();
    for (const d of h.completedDates ?? []) {
      if (d >= EPOCH_START_KEY) set.add(d);
    }
    datesByLineage.set(lin, set);
  }

  const syncedAllHabits = state.habits.map((h) => {
    const dates = (h.completedDates ?? []).filter((d) => d >= EPOCH_START_KEY);
    const createdAt =
      h.createdAt && h.createdAt >= EPOCH_START_KEY ? h.createdAt : EPOCH_START_KEY;
    const habitMonthKey =
      h.monthKey && /^\d{4}-\d{2}$/.test(h.monthKey)
        ? h.monthKey < EPOCH_MONTH_KEY
          ? EPOCH_MONTH_KEY
          : h.monthKey
        : monthKeyFromDate(createdAt);
    const lineageId = h.lineageId || h.id;
    const lineageDates = Array.from(datesByLineage.get(lineageId) ?? dates);
    const effectiveMissDates = getHabitEffectiveMissDates({
      completedDates: dates,
      missedDates: h.missedDates,
      createdAt,
      monthKey: habitMonthKey,
      todayKey,
    });
    const history7d = rolling.map((d) => dates.includes(d.key));
    const completedToday = dates.includes(todayKey);
    const missedToday = effectiveMissDates.includes(todayKey);
    const calcStreak = computeStreakFromDates(lineageDates);
    return {
      ...h,
      monthKey: habitMonthKey,
      lineageId,
      completedDates: dates,
      effectiveMissDates,
      history7d,
      completedToday,
      missedToday,
      streak: calcStreak,
    };
  });

  // Current month's isolated sheet drives live daily/gap/pillar telemetry
  const syncedHabits = syncedAllHabits.filter((h) => h.monthKey === monthKey);
  const currentBenchmarks = state.benchmarks.filter(
    (b) => (b.monthKey || EPOCH_MONTH_KEY) === monthKey
  );

  const completedHabitsToday = syncedHabits.filter((h) => h.completedToday);
  const missedHabitsToday = syncedHabits.filter((h) => h.missedToday);
  const todayHabitXp =
    completedHabitsToday.reduce((acc, h) => acc + h.xp, 0) -
    missedHabitsToday.length * FIXED_HABIT_MISS_XP;

  const todayWorkoutXp = state.workouts
    .filter((w) => w.dateISO === todayKey)
    .reduce((acc, w) => acc + w.xpEarned, 0);

  const todayXpEarned = todayHabitXp + todayWorkoutXp;

  const monthlyHabitXp = syncedAllHabits.reduce(
    (sum, h) =>
      sum +
      h.completedDates.filter((d) => d.startsWith(monthKey)).length * h.xp -
      h.effectiveMissDates.filter((d) => d.startsWith(monthKey)).length *
        FIXED_HABIT_MISS_XP,
    0
  );
  const monthlyWorkoutXp = state.workouts
    .filter((w) => w.dateISO.startsWith(monthKey))
    .reduce((sum, w) => sum + w.xpEarned, 0);

  const workoutTotalXp = state.workouts.reduce((acc, w) => acc + w.xpEarned, 0);
  const completedGoalsXp = state.goals
    .filter((g) => g.status === 'completed')
    .reduce((acc, g) => acc + g.xpReward, 0);
  const milestoneXp = state.goals.reduce(
    (acc, g) => acc + g.milestones.filter((m) => m.done).length * 25,
    0
  );
  const monthlyGoalXp = state.goals
    .filter((g) => (g.monthKey || EPOCH_MONTH_KEY) === monthKey)
    .reduce(
      (acc, g) =>
        acc +
        (g.status === 'completed' ? g.xpReward : 0) +
        g.milestones.filter((m) => m.done).length * 25,
      0
    );

  const habitTotalXp = syncedAllHabits.reduce(
    (sum, h) =>
      sum +
      h.completedDates.length * h.xp -
      h.effectiveMissDates.length * FIXED_HABIT_MISS_XP,
    0
  );

  const hasBaseline = state.baseXp > 0;
  const baseUserXp = hasBaseline
    ? Math.max(
        0,
        (state.baseXp ?? 0) +
          todayHabitXp +
          workoutTotalXp +
          completedGoalsXp +
          milestoneXp -
          320
      )
    : habitTotalXp + workoutTotalXp + completedGoalsXp + milestoneXp;
  const baseMonthlyUserXp = hasBaseline
    ? Math.max(
        0,
        (state.baseMonthlyXp ?? 0) +
          monthlyHabitXp +
          monthlyWorkoutXp +
          monthlyGoalXp -
          320
      )
    : monthlyHabitXp + monthlyWorkoutXp + monthlyGoalXp;
  const userWeeklyXp =
    (state.baseWeeklyXp ?? 0) +
    syncedAllHabits.reduce(
      (sum, h) =>
        sum +
        h.completedDates.filter((d) => weekKeySet.has(d)).length * h.xp -
        h.effectiveMissDates.filter((d) => weekKeySet.has(d)).length *
          FIXED_HABIT_MISS_XP,
      0
    ) +
    state.workouts
      .filter((w) => weekKeySet.has(w.dateISO))
      .reduce((sum, w) => sum + w.xpEarned, 0);
  const allHabitDates = syncedAllHabits.flatMap((h) => h.completedDates);
  const userStreak =
    state.baseStreak > 0
      ? state.baseStreak + (completedHabitsToday.length >= 2 ? 1 : 0)
      : computeStreakFromDates(allHabitDates);

  const chronoWorkouts = [...state.workouts].sort((a, b) =>
    a.dateISO.localeCompare(b.dateISO)
  );
  const bestMap = new Map<string, PersonalBest>();
  const prIds: string[] = [];
  for (const wo of chronoWorkouts) {
    for (const ex of wo.exercises) {
      const clean = ex.name.trim();
      if (!clean) continue;

      let candidateAmount = 0;
      let candidateWeightKg: number | undefined;
      let candidate1Rm: number | undefined;

      if (ex.setEntries && ex.setEntries.length > 0) {
        const doneSets = ex.setEntries.filter(
          (s) => s.completed && s.value > 0
        );
        if (doneSets.length === 0) continue;
        for (const s of doneSets) {
          if (s.value > candidateAmount) candidateAmount = s.value;
          const load = typeof s.weightKg === 'number' && s.weightKg > 0 ? s.weightKg : 0;
          if (load > 0) {
            if (candidateWeightKg === undefined || load > candidateWeightKg) {
              candidateWeightKg = load;
            }
            if (ex.unit === 'reps') {
              // Epley 1RM formula: load * (1 + reps / 30)
              const e1rm = Math.round(load * (1 + s.value / 30) * 10) / 10;
              if (candidate1Rm === undefined || e1rm > candidate1Rm) {
                candidate1Rm = e1rm;
              }
            }
          }
        }
      } else {
        if (ex.amount <= 0) continue;
        candidateAmount = ex.amount;
      }

      const mapKey = `${clean.toLowerCase()}::${ex.unit}`;
      const prevBest = bestMap.get(mapKey);
      const isBetter =
        !prevBest ||
        (candidate1Rm !== undefined
          ? prevBest.estimated1Rm === undefined ||
            candidate1Rm > prevBest.estimated1Rm
          : prevBest.estimated1Rm === undefined &&
            candidateAmount > prevBest.bestAmount);

      if (isBetter) {
        if (prevBest) prIds.push(ex.id);
        bestMap.set(mapKey, {
          key: mapKey,
          name: clean,
          bestAmount: candidateAmount,
          unit: ex.unit,
          category: wo.category,
          dateISO: wo.dateISO,
          bestWeightKg: candidateWeightKg,
          estimated1Rm: candidate1Rm,
        });
      }
    }
  }
  const personalBests = Array.from(bestMap.values()).sort(
    (a, b) =>
      (b.estimated1Rm ?? b.bestAmount) - (a.estimated1Rm ?? a.bestAmount)
  );

  const pillarScores = computePillarScores({
    pillarIds: pillarList.map((p) => p.id),
    habits: syncedHabits,
    benchmarks: currentBenchmarks,
    workouts: state.workouts,
    weekKeys: weekKeySet,
    windowDays,
  });

  const habitRatePct =
    syncedHabits.length > 0
      ? Math.round(
          (syncedHabits.reduce(
            (acc, h) => acc + h.history7d.filter(Boolean).length / windowDays,
            0
          ) /
            syncedHabits.length) *
            100
        )
      : 0;

  const activeFriends = liveFriends ?? state.friends;
  const initials =
    state.settings.displayName
      .trim()
      .split(/\s+/)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2) || 'ZQ';

  const detectedGaps = detectSelfGaps({
    habits: syncedHabits,
    benchmarks: currentBenchmarks,
    workouts: state.workouts,
    weekKeys: weekKeySet,
    windowDays,
  });

  const nonCrownBonusXp = evaluateNonCrownBonusXp({
    habits: syncedHabits,
    workouts: state.workouts,
    goals: state.goals,
    benchmarks: state.benchmarks,
    userStreak,
    userXp: baseUserXp,
    todayXp: todayXpEarned,
    dailyXpTarget: state.settings.dailyXpTarget,
    detectedGapCount: detectedGaps.length,
    pillarCount: pillarList.length,
  });

  const myNonCrownXp = baseUserXp + nonCrownBonusXp;
  const preliminaryRank =
    [
      { isCurrentUser: true, score: myNonCrownXp },
      ...activeFriends.map((f) => ({
        isCurrentUser: false,
        score: typeof f.nonCrownXp === 'number' ? f.nonCrownXp : f.totalXp,
      })),
    ]
      .sort((a, b) => b.score - a.score)
      .findIndex((m) => m.isCurrentUser) + 1;

  // Only award Squad #1 Crown when competing in a real squad (>= 2 members)
  const effectiveSquadRank = activeFriends.length > 0 ? preliminaryRank : 99;

  const pass1 = evaluateAchievementStatuses({
    habits: syncedHabits,
    workouts: state.workouts,
    goals: state.goals,
    benchmarks: state.benchmarks,
    userStreak,
    userXp: baseUserXp,
    todayXp: todayXpEarned,
    dailyXpTarget: state.settings.dailyXpTarget,
    detectedGapCount: detectedGaps.length,
    squadRank: effectiveSquadRank,
    pillarCount: pillarList.length,
  });

  const achievementBonusXp =
    baseUserXp > 0
      ? pass1
          .filter((a) => a.unlocked)
          .reduce((sum, a) => sum + a.def.xpBonus, 0)
      : 0;

  const userTotalXp = baseUserXp + achievementBonusXp;
  const userMonthlyXp = baseMonthlyUserXp + achievementBonusXp;

  const currentUserMember: SquadMember = {
    id: 'current-user',
    name: state.settings.displayName,
    handle: state.settings.handle,
    avatarInitials: initials,
    avatarUrl: avatarUrl ?? null,
    accentColor: '#6de8e3',
    isCurrentUser: true,
    totalXp: userTotalXp,
    monthlyXp: userMonthlyXp,
    weeklyXp: userWeeklyXp,
    nonCrownXp: myNonCrownXp,
    streakDays: userStreak,
    workoutsThisWeek: state.workouts.length,
    habitRatePct,
    lastAction:
      completedHabitsToday.length > 0
        ? `Completed "${completedHabitsToday[0].title}" today`
        : 'Ready to lock in today’s first win',
    pillarScores,
  };

  const squadLeaderboard = [currentUserMember, ...activeFriends]
    .sort((a, b) => b.totalXp - a.totalXp)
    .slice(0, 4);
  const currentUserRank =
    squadLeaderboard.findIndex((m) => m.isCurrentUser) + 1;

  const achievementStatuses = ACHIEVEMENTS.map((def) => {
    const res = def.check({
      habits: syncedHabits,
      workouts: state.workouts,
      goals: state.goals,
      benchmarks: state.benchmarks,
      userStreak,
      userXp: userTotalXp,
      todayXp: todayXpEarned,
      dailyXpTarget: state.settings.dailyXpTarget,
      detectedGapCount: detectedGaps.length,
      squadRank: currentUserRank,
      pillarCount: pillarList.length,
    });
    return { def, ...res };
  });

  return {
    pillars,
    pillarList,
    userTotalXp,
    userMonthlyXp,
    userWeeklyXp,
    todayXpEarned,
    userStreak,
    achievementBonusXp,
    personalBests,
    workoutPrExerciseIds: prIds,
    squadLeaderboard,
    currentUserMember,
    currentUserRank,
    detectedGaps,
    pillarScores,
    achievementStatuses,
  };
}
