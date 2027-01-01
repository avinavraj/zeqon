import {
  MAX_STREAK_SHIELDS_PER_MONTH,
  SHIELD_EARN_STREAK_DAYS,
  SQUAD_CROWN_BONUS_XP,
} from './constants';
import type {
  AchievementCheckContext,
  AchievementDef,
  CorrelationInsight,
  DailyCalibration,
  DetectedGap,
  Goal,
  Habit,
  LifePillar,
  SelfGapBenchmark,
  WorkoutSession,
} from './types';

function getUniqueHabitCount(habits: Habit[]): number {
  return new Set(habits.map((h) => h.lineageId || h.id)).size;
}

function getLatestMonthHabits(habits: Habit[], currentMonthKey?: string): Habit[] {
  if (habits.length === 0) return [];
  if (currentMonthKey) {
    const exact = habits.filter((h) => (h.monthKey || '') === currentMonthKey);
    if (exact.length > 0) return exact;
    const upTo = habits.filter((h) => (h.monthKey || '') <= currentMonthKey);
    if (upTo.length > 0) {
      let latest = '';
      for (const h of upTo) {
        const mk = h.monthKey || '';
        if (mk > latest) latest = mk;
      }
      return latest ? upTo.filter((h) => (h.monthKey || '') === latest) : upTo;
    }
    return [];
  }
  let latest = '';
  for (const h of habits) {
    const mk = h.monthKey || '';
    if (mk > latest) latest = mk;
  }
  return latest ? habits.filter((h) => (h.monthKey || '') === latest) : habits;
}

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
    id: 'ach-habit-2-today',
    title: 'Double Tap',
    description: 'Complete 2 habits in a single day.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 30,
    check: ({ habits }) => {
      const done = habits.filter((h) => h.completedToday).length;
      return { unlocked: done >= 2, progress: Math.min(done, 2), max: 2 };
    },
  },
  {
    id: 'ach-habit-3-defined',
    title: 'Routine Builder',
    description: 'Set up 3 or more habits in your tracker.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 30,
    check: ({ habits }) => {
      const count = getUniqueHabitCount(habits);
      return {
        unlocked: count >= 3,
        progress: Math.min(count, 3),
        max: 3,
      };
    },
  },
  {
    id: 'ach-total-checks-5',
    title: 'Five Checks In',
    description: 'Log 5 total lifetime habit check-ins.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 40,
    check: ({ habits }) => {
      const total = habits.reduce((s, h) => s + (h.completedDates?.length ?? 0), 0);
      return { unlocked: total >= 5, progress: Math.min(total, 5), max: 5 };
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
    check: ({ habits, currentMonthKey }) => {
      const active = getLatestMonthHabits(habits, currentMonthKey);
      const total = active.length;
      const done = active.filter((h) => h.completedToday).length;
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
  {
    id: 'ach-first-500-xp',
    title: 'Signal Online',
    description: 'Reach 500 lifetime transformation XP.',
    category: 'small-wins',
    rarity: 'Common',
    xpBonus: 50,
    check: ({ userXp }) => ({
      unlocked: userXp >= 500,
      progress: Math.max(0, Math.min(userXp, 500)),
      max: 500,
    }),
  },

  // --- Habits & Discipline ---
  {
    id: 'ach-clean-sweep',
    title: 'Clean Sweep',
    description: 'Tick 100% of your daily habits in one day.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 110,
    check: ({ habits, currentMonthKey }) => {
      const active = getLatestMonthHabits(habits, currentMonthKey);
      const total = active.length;
      const done = active.filter((h) => h.completedToday).length;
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
    check: ({ habits }) => {
      const count = getUniqueHabitCount(habits);
      return {
        unlocked:
          count >= 10 && habits.some((h) => (h.completedDates?.length ?? 0) > 0),
        progress: Math.min(count, 10),
        max: 10,
      };
    },
  },
  {
    id: 'ach-checks-25',
    title: 'Steady Hands',
    description: 'Log 25 total habit check-ins this month.',
    category: 'habits',
    rarity: 'Common',
    xpBonus: 65,
    check: ({ habits }) => {
      const total = habits.reduce((s, h) => s + (h.completedDates?.length ?? 0), 0);
      return { unlocked: total >= 25, progress: Math.min(total, 25), max: 25 };
    },
  },
  {
    id: 'ach-checks-50',
    title: 'Fifty Reps',
    description: 'Log 50 total habit check-ins this month.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 110,
    check: ({ habits }) => {
      const total = habits.reduce((s, h) => s + (h.completedDates?.length ?? 0), 0);
      return { unlocked: total >= 50, progress: Math.min(total, 50), max: 50 };
    },
  },
  {
    id: 'ach-checks-100',
    title: 'Century Club',
    description: 'Log 100 total habit check-ins this month.',
    category: 'habits',
    rarity: 'Epic',
    xpBonus: 180,
    check: ({ habits }) => {
      const total = habits.reduce((s, h) => s + (h.completedDates?.length ?? 0), 0);
      return { unlocked: total >= 100, progress: Math.min(total, 100), max: 100 };
    },
  },
  {
    id: 'ach-checks-200',
    title: 'Relentless Machine',
    description: 'Log 200 total habit check-ins this month.',
    category: 'habits',
    rarity: 'Apex',
    xpBonus: 280,
    check: ({ habits }) => {
      const total = habits.reduce((s, h) => s + (h.completedDates?.length ?? 0), 0);
      return { unlocked: total >= 200, progress: Math.min(total, 200), max: 200 };
    },
  },
  {
    id: 'ach-active-days-10',
    title: 'Ten-Day Footprint',
    description: 'Show up and check off habits on 10 different days this month.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 100,
    check: ({ habits }) => {
      const days = new Set<string>();
      for (const h of habits) {
        for (const d of h.completedDates ?? []) days.add(d);
      }
      return { unlocked: days.size >= 10, progress: Math.min(days.size, 10), max: 10 };
    },
  },
  {
    id: 'ach-active-days-20',
    title: 'Twenty-Day Standard',
    description: 'Show up and check off habits on 20 different days this month.',
    category: 'habits',
    rarity: 'Epic',
    xpBonus: 210,
    check: ({ habits }) => {
      const days = new Set<string>();
      for (const h of habits) {
        for (const d of h.completedDates ?? []) days.add(d);
      }
      return { unlocked: days.size >= 20, progress: Math.min(days.size, 20), max: 20 };
    },
  },
  {
    id: 'ach-single-habit-7',
    title: 'Locked In',
    description: 'Reach a 7-day streak on any single habit.',
    category: 'habits',
    rarity: 'Rare',
    xpBonus: 85,
    check: ({ habits }) => {
      const best = habits.reduce((m, h) => Math.max(m, h.streak ?? 0), 0);
      return { unlocked: best >= 7, progress: Math.min(best, 7), max: 7 };
    },
  },
  {
    id: 'ach-single-habit-21',
    title: 'Wired Habit',
    description: 'Build a 21-day streak on any single habit.',
    category: 'habits',
    rarity: 'Epic',
    xpBonus: 200,
    check: ({ habits }) => {
      const best = habits.reduce((m, h) => Math.max(m, h.streak ?? 0), 0);
      return { unlocked: best >= 21, progress: Math.min(best, 21), max: 21 };
    },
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
  {
    id: 'ach-streak-30',
    title: 'Unbreakable Month',
    description: 'Hold a 30-day overall consistency streak.',
    category: 'habits',
    rarity: 'Apex',
    xpBonus: 320,
    check: ({ userStreak }) => ({
      unlocked: userStreak >= 30,
      progress: Math.min(userStreak, 30),
      max: 30,
    }),
  },

  // --- Body & Flow (Calisthenics or Yoga — User's Choice) ---
  {
    id: 'ach-cali-first',
    title: 'Gravity Check',
    description: 'Log your first Calisthenics session.',
    category: 'practice',
    rarity: 'Common',
    xpBonus: 40,
    check: ({ workouts }) => {
      const n = workouts.filter((w) => w.category === 'calisthenics').length;
      return { unlocked: n >= 1, progress: Math.min(n, 1), max: 1 };
    },
  },
  {
    id: 'ach-yoga-first',
    title: 'First Flow',
    description: 'Log your first Yoga session.',
    category: 'practice',
    rarity: 'Common',
    xpBonus: 40,
    check: ({ workouts }) => {
      const n = workouts.filter((w) => w.category === 'yoga').length;
      return { unlocked: n >= 1, progress: Math.min(n, 1), max: 1 };
    },
  },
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
    id: 'ach-dual-discipline',
    title: 'Strength & Stillness',
    description: 'Log both a Calisthenics and a Yoga session.',
    category: 'practice',
    rarity: 'Rare',
    xpBonus: 110,
    check: ({ workouts }) => {
      const hasCali = workouts.some((w) => w.category === 'calisthenics');
      const hasYoga = workouts.some((w) => w.category === 'yoga');
      const count = (hasCali ? 1 : 0) + (hasYoga ? 1 : 0);
      return { unlocked: count === 2, progress: count, max: 2 };
    },
  },
  {
    id: 'ach-long-session-45',
    title: 'Deep Session',
    description: 'Complete a single practice lasting 45 minutes or longer.',
    category: 'practice',
    rarity: 'Rare',
    xpBonus: 80,
    check: ({ workouts }) => {
      const longest = workouts.reduce((m, w) => Math.max(m, w.durationMin), 0);
      return { unlocked: longest >= 45, progress: Math.min(longest, 45), max: 45 };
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
    id: 'ach-workouts-10',
    title: 'Ten Sessions Deep',
    description: 'Log 10 training sessions in your logbook.',
    category: 'practice',
    rarity: 'Epic',
    xpBonus: 200,
    check: ({ workouts }) => ({
      unlocked: workouts.length >= 10,
      progress: Math.min(workouts.length, 10),
      max: 10,
    }),
  },
  {
    id: 'ach-workouts-25',
    title: 'Iron Regular',
    description: 'Log 25 training sessions in your logbook.',
    category: 'practice',
    rarity: 'Apex',
    xpBonus: 320,
    check: ({ workouts }) => ({
      unlocked: workouts.length >= 25,
      progress: Math.min(workouts.length, 25),
      max: 25,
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
  {
    id: 'ach-600-mins',
    title: '10-Hour Athlete',
    description: 'Accumulate 600+ minutes (10 hours) of Yoga or Calisthenics.',
    category: 'practice',
    rarity: 'Apex',
    xpBonus: 300,
    check: ({ workouts }) => {
      const mins = workouts.reduce((s, w) => s + w.durationMin, 0);
      return { unlocked: mins >= 600, progress: Math.min(mins, 600), max: 600 };
    },
  },

  // --- Goals & Gap Closure ---
  {
    id: 'ach-goals-3',
    title: 'Blueprint Maker',
    description: 'Define 3 or more transformation goals.',
    category: 'goals-gaps',
    rarity: 'Common',
    xpBonus: 55,
    check: ({ goals }) => ({
      unlocked: goals.length >= 3,
      progress: Math.min(goals.length, 3),
      max: 3,
    }),
  },
  {
    id: 'ach-benchmarks-3',
    title: 'Deep Audit',
    description: 'Track 3 or more Self-Gap benchmarks.',
    category: 'goals-gaps',
    rarity: 'Common',
    xpBonus: 60,
    check: ({ benchmarks }) => ({
      unlocked: benchmarks.length >= 3,
      progress: Math.min(benchmarks.length, 3),
      max: 3,
    }),
  },
  {
    id: 'ach-gap-first-80',
    title: 'First Leak Patched',
    description: 'Bring any 1 Self-Gap benchmark above 80% of target.',
    category: 'goals-gaps',
    rarity: 'Rare',
    xpBonus: 90,
    check: ({ benchmarks }) => {
      const above80 = benchmarks.filter(
        (b) => b.target > 0 && b.current / b.target >= 0.8
      ).length;
      return { unlocked: above80 >= 1, progress: Math.min(above80, 1), max: 1 };
    },
  },
  {
    id: 'ach-bench-100',
    title: 'Target Reached',
    description: 'Hit 100% of your target on at least 1 Self-Gap benchmark.',
    category: 'goals-gaps',
    rarity: 'Rare',
    xpBonus: 140,
    check: ({ benchmarks }) => {
      const hit = benchmarks.filter(
        (b) => b.target > 0 && b.current / b.target >= 1
      ).length;
      return { unlocked: hit >= 1, progress: Math.min(hit, 1), max: 1 };
    },
  },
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
    id: 'ach-milestone-15',
    title: 'Milestone Machine',
    description: 'Check off 15 or more goal milestones.',
    category: 'goals-gaps',
    rarity: 'Epic',
    xpBonus: 210,
    check: ({ goals }) => {
      const done = goals.reduce(
        (s, g) => s + g.milestones.filter((m) => m.done).length,
        0
      );
      return { unlocked: done >= 15, progress: Math.min(done, 15), max: 15 };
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
    id: 'ach-goals-completed-3',
    title: 'Hat Trick',
    description: 'Complete 3 full transformation goals.',
    category: 'goals-gaps',
    rarity: 'Apex',
    xpBonus: 320,
    check: ({ goals }) => {
      const completed = goals.filter((g) => g.status === 'completed').length;
      return { unlocked: completed >= 3, progress: Math.min(completed, 3), max: 3 };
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
    id: 'ach-xp-1000',
    title: 'Rising Signal',
    description: 'Cross 1,000 lifetime transformation XP.',
    category: 'squad-xp',
    rarity: 'Common',
    xpBonus: 80,
    check: ({ userXp }) => ({
      unlocked: userXp >= 1000,
      progress: Math.max(0, Math.min(userXp, 1000)),
      max: 1000,
    }),
  },
  {
    id: 'ach-xp-2000',
    title: 'Momentum Builder',
    description: 'Cross 2,000 lifetime transformation XP.',
    category: 'squad-xp',
    rarity: 'Rare',
    xpBonus: 150,
    check: ({ userXp }) => ({
      unlocked: userXp >= 2000,
      progress: Math.max(0, Math.min(userXp, 2000)),
      max: 2000,
    }),
  },
  {
    id: 'ach-3-pillars',
    title: 'Tri-Pillar Core',
    description: 'Build active habits or goals across at least 3 life pillars.',
    category: 'squad-xp',
    rarity: 'Rare',
    xpBonus: 95,
    check: ({ habits, goals }) => {
      const covered = new Set<LifePillar>([
        ...habits.map((h) => h.pillar),
        ...goals.map((g) => g.pillar),
      ]);
      return {
        unlocked: covered.size >= 3,
        progress: Math.min(covered.size, 3),
        max: 3,
      };
    },
  },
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
    id: 'ach-daily-double',
    title: 'XP Overdrive',
    description: 'Reach 200% of your Daily XP Target in a single day.',
    category: 'squad-xp',
    rarity: 'Epic',
    xpBonus: 180,
    check: ({ todayXp, dailyXpTarget }) => {
      const goal = Math.max(1, dailyXpTarget) * 2;
      return {
        unlocked: todayXp >= goal,
        progress: Math.max(0, Math.min(todayXp, goal)),
        max: goal,
      };
    },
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
    id: 'ach-xp-5000',
    title: 'Apex 5000',
    description: 'Cross 5,000 lifetime transformation XP.',
    category: 'squad-xp',
    rarity: 'Apex',
    xpBonus: 350,
    check: ({ userXp }) => ({
      unlocked: userXp >= 5000,
      progress: Math.max(0, Math.min(userXp, 5000)),
      max: 5000,
    }),
  },
  {
    id: 'ach-xp-10000',
    title: 'Ten Grand Legend',
    description: 'Cross 10,000 lifetime transformation XP.',
    category: 'squad-xp',
    rarity: 'Apex',
    xpBonus: 500,
    check: ({ userXp }) => ({
      unlocked: userXp >= 10000,
      progress: Math.max(0, Math.min(userXp, 10000)),
      max: 10000,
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
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  const level = Math.floor(safeXp / 400) + 1;
  const currentFloor = (level - 1) * 400;
  const nextLevelXp = level * 400;
  const levelProgressPct = Math.round(((safeXp - currentFloor) / 400) * 100);

  let tier = 'Initiate';
  if (safeXp >= 15000) tier = 'Legend';
  else if (safeXp >= 11500) tier = 'Apex Sovereign';
  else if (safeXp >= 8500) tier = 'Apex';
  else if (safeXp >= 6000) tier = 'Vanguard Prime';
  else if (safeXp >= 4000) tier = 'Vanguard';
  else if (safeXp >= 2400) tier = 'Kinetic';
  else if (safeXp >= 1200) tier = 'Momentum';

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
    const pWorkouts = opts.workouts.filter(
      (w) => w.pillar === pillar && opts.weekKeys.has(w.dateISO)
    ).length;

    if (pHabits.length === 0 && pBench.length === 0 && pWorkouts === 0) {
      scores[pillar] = 0;
      continue;
    }

    const habitConsistency =
      pHabits.length > 0
        ? pHabits.reduce((sum, h) => {
            const hitSet = new Set<string>();
            for (const d of h.completedDates ?? []) {
              if (opts.weekKeys.has(d)) hitSet.add(d);
            }
            for (const d of h.floorDates ?? []) {
              if (opts.weekKeys.has(d)) hitSet.add(d);
            }
            for (const d of h.shieldDates ?? []) {
              if (opts.weekKeys.has(d)) hitSet.add(d);
            }
            return sum + (hitSet.size / denom) * 100;
          }, 0) / pHabits.length
        : 0;

    const benchPct =
      pBench.length > 0
        ? pBench.reduce(
            (sum, b) =>
              sum +
              (b.target > 0
                ? Math.min(100, (Math.max(0, b.current) / Math.max(b.target, 0.001)) * 100)
                : 0),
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
  goals?: Goal[];
  activePillars?: LifePillar[];
  weekKeys: Set<string>;
  windowDays: number;
  nowMs?: number;
  todayKey?: string;
}): DetectedGap[] {
  const detected: DetectedGap[] = [];
  const denom = Math.max(1, opts.windowDays);
  const now = opts.nowMs ?? Date.now();
  const workoutPillarFallback =
    opts.workouts[0]?.pillar ||
    (opts.activePillars && opts.activePillars.includes('physical')
      ? 'physical'
      : opts.activePillars?.[0] ?? 'physical');

  for (const h of opts.habits) {
    const protectedDays = new Set<string>([
      ...(h.completedDates ?? []),
      ...(h.floorDates ?? []),
      ...(h.shieldDates ?? []),
    ]);
    const hits = Array.from(protectedDays).filter((d) =>
      opts.weekKeys.has(d)
    ).length;
    const minHitsNeeded = Math.min(denom, Math.max(3, h.targetDaysPerWeek - 2));

    if (h.habitType === 'break' && (h.triggers?.length ?? 0) >= 2) {
      const moodCounts = new Map<string, number>();
      for (const tr of h.triggers ?? []) {
        const key = (tr.mood || 'stressed').toLowerCase();
        moodCounts.set(key, (moodCounts.get(key) ?? 0) + 1);
      }
      const top = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      if (top) {
        detected.push({
          id: `leak-trig-${h.id}`,
          pillar: h.pillar,
          severity: top[1] >= 3 ? 'high' : 'medium',
          source: 'trigger',
          entityId: h.id,
          title: `Loop Trigger: ${h.title}`,
          detail: `"${top[0]}" sparked ${top[1]} of ${h.triggers?.length ?? 0} logged urges.`,
          suggestedFix:
            'Use the 60s Urge Surf pause timer next time this cue appears.',
        });
      }
    }

    if (hits < minHitsNeeded) {
      detected.push({
        id: `leak-hab-${h.id}`,
        pillar: h.pillar,
        severity: hits <= 2 ? 'high' : 'medium',
        source: 'habit',
        entityId: h.id,
        title: `Habit Drift: ${h.title}`,
        detail: `Hit ${hits}/${denom} days (${Math.round((hits / denom) * 100)}% consistency).`,
        suggestedFix: h.completedToday || h.floorToday
          ? h.cue
            ? `Protected today. Keep tomorrow’s cue "${h.cue}" locked.`
            : 'Protected today — lock tomorrow’s check-in to build the streak.'
          : h.floorVersion
            ? `Short on time? Do the floor rep ("${h.floorVersion}") to save the streak.`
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
        entityId: b.id,
        title: `Target Deficit: ${b.metric}`,
        detail: `Currently at ${b.current} ${b.unit} vs ${b.target} ${b.unit} target (${Math.round(
          ratio * 100
        )}%).`,
        suggestedFix: b.actionStep,
      });
    }
  }

  const todayUtcKey =
    opts.todayKey && /^\d{4}-\d{2}-\d{2}/.test(opts.todayKey)
      ? opts.todayKey.slice(0, 10)
      : new Date(now).toISOString().slice(0, 10);
  const keyToUtcDays = (key: string): number | null => {
    const clean = key.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
    const [y, m, d] = clean.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };
  const todayDays = keyToUtcDays(todayUtcKey) ?? Math.floor(now / 86400000);

  for (const g of opts.goals ?? []) {
    if (g.status === 'completed') continue;
    const totalMs = g.milestones.length;
    if (totalMs === 0) continue;
    const doneMs = g.milestones.filter((m) => m.done).length;
    const pct = doneMs / totalMs;
    const targetDays = keyToUtcDays(g.targetDate);
    const daysLeft = targetDays !== null ? targetDays - todayDays : 30;
    if (daysLeft <= 14 && pct < 0.7) {
      detected.push({
        id: `leak-goal-${g.id}`,
        pillar: g.pillar,
        severity: daysLeft <= 5 || pct < 0.35 ? 'high' : 'medium',
        source: 'goal',
        entityId: g.id,
        title: `Goal At Risk: ${g.title}`,
        detail: `${doneMs}/${totalMs} milestones done (${Math.round(
          pct * 100
        )}%) with ${daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d left`}.`,
        suggestedFix:
          'Schedule the next open milestone as a daily task or link a supporting habit.',
      });
    }
  }

  const mostRecentWorkout = opts.workouts.reduce<WorkoutSession | null>(
    (latest, w) => (!latest || w.dateISO > latest.dateISO ? w : latest),
    null
  );
  if (mostRecentWorkout) {
    const workoutDays = keyToUtcDays(mostRecentWorkout.dateISO);
    const daysSince = workoutDays !== null ? Math.max(0, todayDays - workoutDays) : 0;
    if (daysSince >= 2) {
      detected.push({
        id: 'leak-wo-gap',
        pillar: workoutPillarFallback,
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

export function computeAvailableShields(habits: Habit[], monthKey: string): {
  earned: number;
  used: number;
  available: number;
} {
  const bestStreak = habits.reduce((m, h) => Math.max(m, h.streak ?? 0), 0);
  const earned = Math.min(
    MAX_STREAK_SHIELDS_PER_MONTH,
    Math.floor(bestStreak / SHIELD_EARN_STREAK_DAYS)
  );
  const used = habits.reduce(
    (sum, h) =>
      sum +
      (h.shieldDates ?? []).filter((d) => d.startsWith(monthKey)).length,
    0
  );
  return {
    earned,
    used,
    available: Math.max(0, earned - used),
  };
}

export function computeCorrelationInsights(opts: {
  habits: Habit[];
  workouts: WorkoutSession[];
  calibrations: DailyCalibration[];
}): CorrelationInsight[] {
  const insights: CorrelationInsight[] = [];
  if (opts.habits.length === 0) return insights;

  const totalHabits = opts.habits.length;
  const completionByDate = (dateKey: string): number => {
    let done = 0;
    for (const h of opts.habits) {
      if (
        (h.completedDates ?? []).includes(dateKey) ||
        (h.floorDates ?? []).includes(dateKey)
      ) {
        done += 1;
      }
    }
    return done / totalHabits;
  };

  // Sleep correlation (< 6h vs >= 6.5h)
  const withSleep = opts.calibrations.filter(
    (c) => typeof c.sleepHours === 'number' && c.sleepHours > 0
  );
  if (withSleep.length >= 2) {
    const low = withSleep.filter((c) => (c.sleepHours ?? 0) < 6);
    const high = withSleep.filter((c) => (c.sleepHours ?? 0) >= 6.5);
    if (low.length >= 1 && high.length >= 1) {
      const lowAvg = Math.round(
        (low.reduce((s, c) => s + completionByDate(c.dateKey), 0) / low.length) *
          100
      );
      const highAvg = Math.round(
        (high.reduce((s, c) => s + completionByDate(c.dateKey), 0) /
          high.length) *
          100
      );
      const delta = highAvg - lowAvg;
      if (Math.abs(delta) >= 10) {
        insights.push({
          id: 'corr-sleep',
          title: delta > 0 ? 'Sleep fuels consistency' : 'Sleep pattern shift',
          detail: `On days with ≥6.5h sleep you hit ${highAvg}% of habits vs ${lowAvg}% when under 6h.`,
          tone: delta > 0 ? 'positive' : 'warning',
          deltaPct: delta,
        });
      }
    }
  }

  // Workout-day habit correlation (scoped to active dates within same months as opts.habits)
  const habitMonths = new Set(opts.habits.map((h) => h.monthKey).filter(Boolean));
  const workoutDates = new Set(
    opts.workouts
      .filter((w) => habitMonths.size === 0 || habitMonths.has(w.dateISO.slice(0, 7)))
      .map((w) => w.dateISO)
  );
  if (workoutDates.size >= 1) {
    const activeDates = new Set<string>();
    for (const h of opts.habits) {
      for (const d of h.completedDates ?? []) activeDates.add(d);
    }
    const woArr = Array.from(workoutDates);
    const restArr = Array.from(activeDates).filter((d) => !workoutDates.has(d));
    if (woArr.length >= 1 && restArr.length >= 1) {
      const woAvg = Math.round(
        (woArr.reduce((s, d) => s + completionByDate(d), 0) / woArr.length) * 100
      );
      const restAvg = Math.round(
        (restArr.reduce((s, d) => s + completionByDate(d), 0) / restArr.length) *
          100
      );
      const delta = woAvg - restAvg;
      if (Math.abs(delta) >= 10) {
        insights.push({
          id: 'corr-workout',
          title:
            delta > 0
              ? 'Training days lift all habits'
              : 'Rest days outperform training days',
          detail: `Habit completion averages ${woAvg}% on workout days vs ${restAvg}% on non-workout days.`,
          tone: delta > 0 ? 'positive' : 'neutral',
          deltaPct: delta,
        });
      }
    }
  }

  // Low energy correlation
  const withEnergy = opts.calibrations.filter(
    (c) => typeof c.eveningEnergy === 'number'
  );
  if (withEnergy.length >= 2) {
    const avgEnergy =
      withEnergy.reduce((s, c) => s + (c.eveningEnergy ?? 0), 0) /
      withEnergy.length;
    insights.push({
      id: 'corr-energy',
      title: `Avg Energy: ${avgEnergy.toFixed(1)} / 5`,
      detail: `Logged across ${withEnergy.length} evening ${
        withEnergy.length === 1 ? 'shutdown' : 'shutdowns'
      }.`,
      tone: avgEnergy >= 3.5 ? 'positive' : avgEnergy >= 2.5 ? 'neutral' : 'warning',
    });
  }

  return insights;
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
