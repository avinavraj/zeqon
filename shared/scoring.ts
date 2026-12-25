import { SQUAD_CROWN_BONUS_XP } from './constants';
import type {
  AchievementCheckContext,
  AchievementDef,
  DetectedGap,
  Habit,
  LifePillar,
  SelfGapBenchmark,
  WorkoutSession,
} from './types';

export const ACHIEVEMENTS: AchievementDef[] = [
  // --- Small Wins & First Steps ---
  {
    id: 'ach-day-one',
    title: 'Day One Signal',
    description: 'Check off your very first daily habit today.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 25,
    check: ({ habits }) => {
      const done = habits.filter((h) => h.completedToday).length;
      return { unlocked: done >= 1, progress: Math.min(done, 1), max: 1 };
    },
  },
  {
    id: 'ach-first-practice',
    title: 'First Practice',
    description: 'Log your first Calisthenics or Yoga session.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 35,
    check: ({ workouts }) => ({
      unlocked: workouts.length >= 1,
      progress: Math.min(workouts.length, 1),
      max: 1,
    }),
  },
  {
    id: 'ach-target-locked',
    title: 'Target Locked',
    description: 'Define at least 1 active transformation goal.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 30,
    check: ({ goals }) => ({
      unlocked: goals.length >= 1,
      progress: Math.min(goals.length, 1),
      max: 1,
    }),
  },
  {
    id: 'ach-self-audit',
    title: 'Honest Mirror',
    description: 'Set up at least 1 Current vs. Target Self benchmark in Gaps.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 30,
    check: ({ benchmarks }) => ({
      unlocked: benchmarks.length >= 1,
      progress: Math.min(benchmarks.length, 1),
      max: 1,
    }),
  },
  {
    id: 'ach-first-milestone',
    title: 'Brick by Brick',
    description: 'Complete your first goal milestone.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 40,
    check: ({ goals }) => {
      const done = goals.reduce(
        (s, g) => s + g.milestones.filter((m) => m.done).length,
        0
      );
      return { unlocked: done >= 1, progress: Math.min(done, 1), max: 1 };
    },
  },
  {
    id: 'ach-halfway-today',
    title: 'Halfway Clean',
    description: 'Complete at least 50% of your habits for today.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 45,
    check: ({ habits }) => {
      const total = habits.length;
      const done = habits.filter((h) => h.completedToday).length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return {
        unlocked: total > 0 && pct >= 50,
        progress: Math.min(pct, 50),
        max: 50,
      };
    },
  },
  {
    id: 'ach-streak-3',
    title: '3-Day Momentum',
    description: 'Hold a 3-day consistency streak.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 50,
    check: ({ userStreak }) => ({
      unlocked: userStreak >= 3,
      progress: Math.min(userStreak, 3),
      max: 3,
    }),
  },
  {
    id: 'ach-spark',
    title: 'First Spark',
    description: 'Complete at least 3 daily habits in a single day.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 50,
    check: ({ habits }) => {
      const doneToday = habits.filter((h) => h.completedToday).length;
      return { unlocked: doneToday >= 3, progress: Math.min(doneToday, 3), max: 3 };
    },
  },

  // --- Habits & Discipline ---
  {
    id: 'ach-clean-sweep',
    title: 'Clean Sweep',
    description: 'Tick 100% of your daily habits in one day.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 110,
    check: ({ habits }) => {
      const total = habits.length;
      const done = habits.filter((h) => h.completedToday).length;
      return {
        unlocked: total > 0 && done === total,
        progress: done,
        max: Math.max(1, total),
      };
    },
  },
  {
    id: 'ach-sheet-architect',
    title: 'Sheet Architect',
    description: 'Track 10+ habits and log at least 1 check-in in your Habit Matrix.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 90,
    check: ({ habits }) => ({
      unlocked:
        habits.length >= 10 && habits.some((h) => h.completedDates.length > 0),
      progress: Math.min(habits.length, 10),
      max: 10,
    }),
  },
  {
    id: 'ach-iron-chain',
    title: 'Iron Chain',
    description: 'Maintain a 7+ day overall discipline streak.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 120,
    check: ({ userStreak }) => ({
      unlocked: userStreak >= 7,
      progress: Math.min(userStreak, 7),
      max: 7,
    }),
  },
  {
    id: 'ach-unbreakable-14',
    title: 'Two-Week Lock',
    description: 'Push your streak to 14 consecutive days.',
    category: 'habits',
    rarity: 'Epic',
    xpBonus: 220,
    check: ({ userStreak }) => ({
      unlocked: userStreak >= 14,
      progress: Math.min(userStreak, 14),
      max: 14,
    }),
  },

  // --- Body & Flow (Calisthenics or Yoga — User's Choice) ---
  {
    id: 'ach-peak-effort',
    title: 'Peak Effort',
    description: 'Complete a High or Max intensity Yoga or Calisthenics session.',
    category: 'practice',
    rarity: 'Common',
    xpBonus: 45,
    check: ({ workouts }) => {
      const n = workouts.filter(
        (w) =>
          w.intensity === 'high' ||
          w.intensity === 'max' ||
          (w.intensity as string) === 'peak'
      ).length;
      return { unlocked: n >= 1, progress: Math.min(n, 1), max: 1 };
    },
  },
  {
    id: 'ach-steady-practice',
    title: 'Consistent Mover',
    description: 'Train across 2 different days in Yoga or Calisthenics.',
    category: 'practice',
    rarity: 'Rare',
    xpBonus: 100,
    check: ({ workouts }) => {
      const days = new Set(workouts.map((w) => w.dateISO).filter(Boolean)).size;
      return { unlocked: days >= 2, progress: Math.min(days, 2), max: 2 };
    },
  },
  {
    id: 'ach-iron-temple',
    title: 'Practice Cadence',
    description: 'Log 4 or more training sessions in your logbook.',
    category: 'practice',
    rarity: 'Rare',
    xpBonus: 140,
    check: ({ workouts }) => ({
      unlocked: workouts.length >= 4,
      progress: Math.min(workouts.length, 4),
      max: 4,
    }),
  },
  {
    id: 'ach-180-mins',
    title: '3-Hour Engine',
    description: 'Accumulate 180+ total minutes of Yoga or Calisthenics.',
    category: 'practice',
    rarity: 'Epic',
    xpBonus: 180,
    check: ({ workouts }) => {
      const mins = workouts.reduce((s, w) => s + w.durationMin, 0);
      return { unlocked: mins >= 180, progress: Math.min(mins, 180), max: 180 };
    },
  },

  // --- Goals & Gap Closure ---
  {
    id: 'ach-milestone-5',
    title: 'Milestone Hunter',
    description: 'Check off 5 or more goal milestones.',
    category: 'goals-gaps',
    rarity: 'Rare',
    xpBonus: 120,
    check: ({ goals }) => {
      const done = goals.reduce(
        (s, g) => s + g.milestones.filter((m) => m.done).length,
        0
      );
      return { unlocked: done >= 5, progress: Math.min(done, 5), max: 5 };
    },
  },
  {
    id: 'ach-goal-finisher',
    title: 'Goal Finisher',
    description: 'Complete all milestones for at least 1 goal.',
    category: 'goals-gaps',
    rarity: 'Epic',
    xpBonus: 200,
    check: ({ goals }) => {
      const completed = goals.filter((g) => g.status === 'completed').length;
      return { unlocked: completed >= 1, progress: Math.min(completed, 1), max: 1 };
    },
  },
  {
    id: 'ach-gap-closer',
    title: 'Gap Closer',
    description: 'Bring at least 2 Self-Gap benchmarks above 80% target.',
    category: 'goals-gaps',
    rarity: 'Epic',
    xpBonus: 180,
    check: ({ benchmarks }) => {
      const above80 = benchmarks.filter(
        (b) => b.target > 0 && b.current / b.target >= 0.8
      ).length;
      return { unlocked: above80 >= 2, progress: Math.min(above80, 2), max: 2 };
    },
  },
  {
    id: 'ach-zero-leaks',
    title: 'Leak-Proof',
    description: 'Complete habits today and resolve all consistency leaks to 0.',
    category: 'goals-gaps',
    rarity: 'Apex',
    xpBonus: 260,
    check: ({ habits, detectedGapCount }) => {
      const clean =
        habits.length > 0 &&
        habits.some((h) => h.completedToday) &&
        detectedGapCount === 0;
      return { unlocked: clean, progress: clean ? 1 : 0, max: 1 };
    },
  },

  // --- Squad & Transformation XP ---
  {
    id: 'ach-polymath',
    title: 'Pillar Polymath',
    description: 'Hold active habits or goals across all pillars with logged XP.',
    category: 'squad-xp',
    rarity: 'Epic',
    xpBonus: 200,
    check: ({ habits, goals, pillarCount, userXp }) => {
      const target = Math.max(1, pillarCount);
      const covered = new Set<LifePillar>([
        ...habits.map((h) => h.pillar),
        ...goals.map((g) => g.pillar),
      ]);
      return {
        unlocked: userXp > 0 && covered.size >= target,
        progress: Math.min(covered.size, target),
        max: target,
      };
    },
  },
  {
    id: 'ach-daily-quota',
    title: 'Daily Quota Hit',
    description: 'Reach 100% of your Daily XP Target.',
    category: 'squad-xp',
    rarity: 'Rare',
    xpBonus: 100,
    check: ({ todayXp, dailyXpTarget }) => ({
      unlocked: todayXp >= Math.max(1, dailyXpTarget),
      progress: Math.max(0, Math.min(todayXp, Math.max(1, dailyXpTarget))),
      max: Math.max(1, dailyXpTarget),
    }),
  },
  {
    id: 'ach-xp-3000',
    title: 'Vanguard 3000',
    description: 'Cross 3,000 lifetime transformation XP.',
    category: 'squad-xp',
    rarity: 'Apex',
    xpBonus: 250,
    check: ({ userXp }) => ({
      unlocked: userXp >= 3000,
      progress: Math.max(0, Math.min(userXp, 3000)),
      max: 3000,
    }),
  },
  {
    id: 'ach-apex-crown',
    title: 'Squad #1 Crown',
    description: 'Hold #1 on the Leaderboard with earned transformation XP.',
    category: 'squad-xp',
    rarity: 'Apex',
    xpBonus: SQUAD_CROWN_BONUS_XP,
    check: ({ squadRank, userXp }) => {
      const won = userXp > 0 && squadRank === 1;
      return { unlocked: won, progress: won ? 1 : 0, max: 1 };
    },
  },
];

export function getRankTitle(xp: number): {
  tier: string;
  level: number;
  nextLevelXp: number;
  levelProgressPct: number;
} {
  const safeXp = Math.max(0, xp);
  const level = Math.floor(safeXp / 400) + 1;
  const currentFloor = (level - 1) * 400;
  const nextLevelXp = level * 400;
  const levelProgressPct = Math.round(((safeXp - currentFloor) / 400) * 100);

  let tier = 'Initiate';
  if (xp >= 3400) tier = 'Apex Sovereign';
  else if (xp >= 2800) tier = 'Vanguard Prime';
  else if (xp >= 2000) tier = 'Kinetic Elite';
  else if (xp >= 1200) tier = 'Momentum';

  return { tier, level, nextLevelXp, levelProgressPct };
}

export function computePillarScores(opts: {
  pillarIds: LifePillar[];
  habits: Habit[];
  benchmarks: SelfGapBenchmark[];
  workouts: WorkoutSession[];
  weekKeys: Set<string>;
  windowDays: number;
}): Record<LifePillar, number> {
  const scores: Record<LifePillar, number> = {};
  const denom = Math.max(1, opts.windowDays);

  for (const pillar of opts.pillarIds) {
    const pHabits = opts.habits.filter((h) => h.pillar === pillar);
    const pBench = opts.benchmarks.filter((b) => b.pillar === pillar);
    const pWorkouts = opts.workouts.filter((w) => w.pillar === pillar).length;

    if (pHabits.length === 0 && pBench.length === 0 && pWorkouts === 0) {
      scores[pillar] = 0;
      continue;
    }

    const habitConsistency =
      pHabits.length > 0
        ? pHabits.reduce((sum, h) => {
            const hits = (h.completedDates ?? []).filter((d) =>
              opts.weekKeys.has(d)
            ).length;
            return sum + (hits / denom) * 100;
          }, 0) / pHabits.length
        : 0;

    const benchPct =
      pBench.length > 0
        ? pBench.reduce(
            (sum, b) =>
              sum + Math.min(100, (b.current / Math.max(b.target, 1)) * 100),
            0
          ) / pBench.length
        : habitConsistency;

    const weightDivisor =
      (pHabits.length > 0 ? 0.5 : 0) + (pBench.length > 0 ? 0.5 : 0);
    const baseScore =
      weightDivisor > 0
        ? ((pHabits.length > 0 ? habitConsistency * 0.5 : 0) +
            (pBench.length > 0 ? benchPct * 0.5 : 0)) /
          weightDivisor
        : 0;

    const bonus = Math.min(20, pWorkouts * 8);
    scores[pillar] = Math.min(99, Math.round(baseScore + bonus * 0.6));
  }

  return scores;
}

export function detectSelfGaps(opts: {
  habits: Habit[];
  benchmarks: SelfGapBenchmark[];
  workouts: WorkoutSession[];
  weekKeys: Set<string>;
  windowDays: number;
  nowMs?: number;
}): DetectedGap[] {
  const detected: DetectedGap[] = [];
  const denom = Math.max(1, opts.windowDays);

  for (const h of opts.habits) {
    const hits = (h.completedDates ?? []).filter((d) =>
      opts.weekKeys.has(d)
    ).length;
    const minHitsNeeded = Math.min(denom, Math.max(3, h.targetDaysPerWeek - 2));
    if (hits < minHitsNeeded) {
      detected.push({
        id: `leak-hab-${h.id}`,
        pillar: h.pillar,
        severity: hits <= 2 ? 'high' : 'medium',
        source: 'habit',
        title: `Habit Drift: ${h.title}`,
        detail: `Hit ${hits}/${denom} days (${Math.round((hits / denom) * 100)}% consistency).`,
        suggestedFix: h.completedToday
          ? h.cue
            ? `Done today. Keep tomorrow’s cue "${h.cue}" locked.`
            : 'Done today — lock tomorrow’s check-in to build the streak.'
          : h.cue
            ? `Anchor to cue "${h.cue}" and lock today’s +${h.xp} XP.`
            : 'Complete this habit today to stop the streak leak.',
      });
    }
  }

  for (const b of opts.benchmarks) {
    const ratio = b.target > 0 ? b.current / b.target : 1;
    if (ratio < 0.72) {
      detected.push({
        id: `leak-bench-${b.id}`,
        pillar: b.pillar,
        severity: ratio < 0.45 ? 'high' : 'medium',
        source: 'pillar',
        title: `Target Deficit: ${b.metric}`,
        detail: `Currently at ${b.current} ${b.unit} vs ${b.target} ${b.unit} target (${Math.round(
          ratio * 100
        )}%).`,
        suggestedFix: b.actionStep,
      });
    }
  }

  const mostRecentWorkout = opts.workouts[0];
  if (mostRecentWorkout) {
    const now = opts.nowMs ?? Date.now();
    const daysSince = Math.floor(
      (now - new Date(mostRecentWorkout.dateISO).getTime()) / 86400000
    );
    if (daysSince >= 2) {
      detected.push({
        id: 'leak-wo-gap',
        pillar: 'physical',
        severity: daysSince >= 4 ? 'high' : 'low',
        source: 'workout',
        title: `Training Gap: ${daysSince} Days Since Last Session`,
        detail: `Last logged "${mostRecentWorkout.title}" on ${mostRecentWorkout.dateISO}.`,
        suggestedFix:
          'Log a 35–45 min session in Workout Logger to protect physical momentum.',
      });
    }
  }

  return detected;
}

export function evaluateNonCrownBonusXp(
  ctx: Omit<AchievementCheckContext, 'squadRank'>
): number {
  if (ctx.userXp <= 0) return 0;
  return ACHIEVEMENTS.filter((def) => def.id !== 'ach-apex-crown').reduce(
    (sum, def) => {
      const res = def.check({ ...ctx, squadRank: 99 });
      return sum + (res.unlocked ? def.xpBonus : 0);
    },
    0
  );
}

export function evaluateAchievementStatuses(ctx: AchievementCheckContext) {
  return ACHIEVEMENTS.map((def) => ({
    def,
    ...def.check(ctx),
  }));
}
