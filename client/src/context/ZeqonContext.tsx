import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { getInitialState, PILLARS } from '../data/seedData';
import {
  AchievementDef,
  DetectedGap,
  Goal,
  Habit,
  LifePillar,
  SelfGapBenchmark,
  SquadMember,
  UserSettings,
  WorkoutSession,
  ZeqonState,
} from '../types/zeqon';

const STORAGE_KEY = 'zeqon_state_v3';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach-spark',
    title: 'First Spark',
    description: 'Complete at least 3 daily habits in a single day.',
    rarity: 'Common',
    xpBonus: 50,
    check: ({ habits }) => {
      const doneToday = habits.filter((h) => h.completedToday).length;
      return { unlocked: doneToday >= 3, progress: doneToday, max: 3 };
    },
  },
  {
    id: 'ach-iron-chain',
    title: 'Iron Chain',
    description: 'Maintain a 7+ day overall discipline streak.',
    rarity: 'Rare',
    xpBonus: 120,
    pillar: 'discipline',
    check: ({ userStreak }) => ({
      unlocked: userStreak >= 7,
      progress: Math.min(userStreak, 7),
      max: 7,
    }),
  },
  {
    id: 'ach-iron-temple',
    title: 'Iron Temple',
    description: 'Log 4 or more training sessions in your logbook.',
    rarity: 'Rare',
    xpBonus: 140,
    pillar: 'physical',
    check: ({ workouts }) => ({
      unlocked: workouts.length >= 4,
      progress: Math.min(workouts.length, 4),
      max: 4,
    }),
  },
  {
    id: 'ach-gap-closer',
    title: 'Gap Closer',
    description: 'Bring at least 2 Self-Gap benchmarks above 80% target.',
    rarity: 'Epic',
    xpBonus: 180,
    pillar: 'productivity',
    check: ({ benchmarks }) => {
      const above80 = benchmarks.filter(
        (b) => b.target > 0 && b.current / b.target >= 0.8
      ).length;
      return { unlocked: above80 >= 2, progress: Math.min(above80, 2), max: 2 };
    },
  },
  {
    id: 'ach-polymath',
    title: 'Six-Pillar Polymath',
    description: 'Hold active habits or goals across all 6 life pillars.',
    rarity: 'Epic',
    xpBonus: 200,
    check: ({ habits, goals }) => {
      const covered = new Set<LifePillar>([
        ...habits.map((h) => h.pillar),
        ...goals.map((g) => g.pillar),
      ]);
      return { unlocked: covered.size >= 6, progress: covered.size, max: 6 };
    },
  },
  {
    id: 'ach-apex-crown',
    title: 'Squad #1 Crown',
    description: 'Overtake all 3 friends to claim #1 on the Zeqon Leaderboard.',
    rarity: 'Apex',
    xpBonus: 350,
    check: ({ squadRank }) => ({
      unlocked: squadRank === 1,
      progress: squadRank === 1 ? 1 : 0,
      max: 1,
    }),
  },
  {
    id: 'ach-xp-3000',
    title: 'Vanguard 3000',
    description: 'Cross 3,000 lifetime transformation XP.',
    rarity: 'Apex',
    xpBonus: 250,
    check: ({ userXp }) => ({
      unlocked: userXp >= 3000,
      progress: Math.min(userXp, 3000),
      max: 3000,
    }),
  },
];

export function getRankTitle(xp: number): {
  tier: string;
  level: number;
  nextLevelXp: number;
  levelProgressPct: number;
} {
  const level = Math.floor(xp / 400) + 1;
  const currentFloor = (level - 1) * 400;
  const nextLevelXp = level * 400;
  const levelProgressPct = Math.round(((xp - currentFloor) / 400) * 100);

  let tier = 'Initiate';
  if (xp >= 3400) tier = 'Apex Sovereign';
  else if (xp >= 2800) tier = 'Vanguard Prime';
  else if (xp >= 2000) tier = 'Kinetic Elite';
  else if (xp >= 1200) tier = 'Momentum';

  return { tier, level, nextLevelXp, levelProgressPct };
}

interface ZeqonContextValue {
  state: ZeqonState;
  userTotalXp: number;
  userMonthlyXp: number;
  userWeeklyXp: number;
  todayXpEarned: number;
  userStreak: number;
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
  toastMessage: string | null;
  dismissToast: () => void;
  toggleHabitToday: (id: string) => void;
  toggleHabitDay: (id: string, dayIndex: number) => void;
  checkAllHabitsToday: () => void;
  addHabit: (habit: Omit<Habit, 'id' | 'streak' | 'completedToday' | 'history7d'>) => void;
  deleteHabit: (id: string) => void;
  addWorkout: (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => void;
  deleteWorkout: (id: string) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  addGoal: (goal: {
    title: string;
    pillar: LifePillar;
    targetDate: string;
    xpReward: number;
    milestones: string[];
    metricLabel?: string;
    targetValue?: number;
  }) => void;
  deleteGoal: (goalId: string) => void;
  updateBenchmark: (id: string, current: number, target?: number) => void;
  addBenchmark: (benchmark: Omit<SelfGapBenchmark, 'id'>) => void;
  nudgeFriend: (friendId: string) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  resetDemoData: () => void;
}

const ZeqonContext = createContext<ZeqonContextValue | null>(null);

export const ZeqonProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<ZeqonState>(() => {
    const fresh = getInitialState();
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ZeqonState>;
        const friends = Array.isArray(parsed.friends)
          ? parsed.friends.map((f, idx) => ({
              ...(fresh.friends[idx] ?? fresh.friends[0]),
              ...f,
              monthlyXp:
                typeof f.monthlyXp === 'number'
                  ? f.monthlyXp
                  : fresh.friends[idx]?.monthlyXp ?? 1500,
              weeklyXp:
                typeof f.weeklyXp === 'number'
                  ? f.weeklyXp
                  : fresh.friends[idx]?.weeklyXp ?? 600,
              totalXp:
                typeof f.totalXp === 'number'
                  ? f.totalXp
                  : fresh.friends[idx]?.totalXp ?? 2500,
            }))
          : fresh.friends;

        return {
          ...fresh,
          ...parsed,
          baseXp:
            typeof parsed.baseXp === 'number' ? parsed.baseXp : fresh.baseXp,
          baseMonthlyXp:
            typeof parsed.baseMonthlyXp === 'number'
              ? parsed.baseMonthlyXp
              : fresh.baseMonthlyXp,
          baseWeeklyXp:
            typeof parsed.baseWeeklyXp === 'number'
              ? parsed.baseWeeklyXp
              : fresh.baseWeeklyXp,
          baseStreak:
            typeof parsed.baseStreak === 'number'
              ? parsed.baseStreak
              : fresh.baseStreak,
          friends,
          settings: { ...fresh.settings, ...(parsed.settings ?? {}) },
        };
      }
    } catch {
      // ignore corrupted storage
    }
    return fresh;
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.settings.theme]);

  const derived = useMemo(() => {
    const completedHabitsToday = state.habits.filter((h) => h.completedToday);
    const todayHabitXp = completedHabitsToday.reduce((acc, h) => acc + h.xp, 0);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayWorkoutXp = state.workouts
      .filter((w) => w.dateISO === todayStr)
      .reduce((acc, w) => acc + w.xpEarned, 0);

    const todayXpEarned = todayHabitXp + todayWorkoutXp;

    const workoutTotalXp = state.workouts.reduce(
      (acc, w) => acc + w.xpEarned,
      0
    );
    const completedGoalsXp = state.goals
      .filter((g) => g.status === 'completed')
      .reduce((acc, g) => acc + g.xpReward, 0);
    const milestoneXp = state.goals.reduce(
      (acc, g) => acc + g.milestones.filter((m) => m.done).length * 25,
      0
    );

    const userTotalXp =
      (state.baseXp ?? 2680) + todayHabitXp + workoutTotalXp + completedGoalsXp + milestoneXp - 320;
    const userMonthlyXp =
      (state.baseMonthlyXp ?? 1580) + todayHabitXp + workoutTotalXp + completedGoalsXp + milestoneXp - 320;
    const userWeeklyXp = (state.baseWeeklyXp ?? 610) + todayHabitXp + todayWorkoutXp;
    const userStreak = state.baseStreak + (completedHabitsToday.length >= 2 ? 1 : 0);

    // Pillar scores dynamically calculated from habits, benchmarks, workouts, and goals
    const pillarScores = {} as Record<LifePillar, number>;
    (Object.keys(PILLARS) as LifePillar[]).forEach((pillar) => {
      const pHabits = state.habits.filter((h) => h.pillar === pillar);
      const habitConsistency =
        pHabits.length > 0
          ? pHabits.reduce((sum, h) => {
              const hits = h.history7d.filter(Boolean).length;
              return sum + (hits / 7) * 100;
            }, 0) / pHabits.length
          : 55;

      const pBench = state.benchmarks.filter((b) => b.pillar === pillar);
      const benchPct =
        pBench.length > 0
          ? pBench.reduce(
              (sum, b) => sum + Math.min(100, (b.current / Math.max(b.target, 1)) * 100),
              0
            ) / pBench.length
          : habitConsistency;

      const pWorkouts = state.workouts.filter((w) => w.pillar === pillar).length;
      const bonus = Math.min(12, pWorkouts * 4);
      pillarScores[pillar] = Math.min(
        99,
        Math.round(habitConsistency * 0.5 + benchPct * 0.5 + bonus * 0.4)
      );
    });

    const habitRatePct =
      state.habits.length > 0
        ? Math.round(
            (state.habits.reduce(
              (acc, h) => acc + h.history7d.filter(Boolean).length / 7,
              0
            ) /
              state.habits.length) *
              100
          )
        : 0;

    const initials = state.settings.displayName
      .trim()
      .split(/\s+/)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2) || 'ZQ';

    const currentUserMember: SquadMember = {
      id: 'current-user',
      name: state.settings.displayName,
      handle: state.settings.handle,
      avatarInitials: initials,
      accentColor: '#2081f9',
      isCurrentUser: true,
      totalXp: userTotalXp,
      monthlyXp: userMonthlyXp,
      weeklyXp: userWeeklyXp,
      streakDays: userStreak,
      workoutsThisWeek: state.workouts.length,
      habitRatePct,
      lastAction:
        completedHabitsToday.length > 0
          ? `Completed "${completedHabitsToday[0].title}" today`
          : 'Ready to lock in today’s first win',
      pillarScores,
    };

    const squadLeaderboard = [currentUserMember, ...state.friends].sort(
      (a, b) => b.totalXp - a.totalXp
    );
    const currentUserRank =
      squadLeaderboard.findIndex((m) => m.isCurrentUser) + 1;

    // Auto-detected Consistency Leaks (Gaps Engine 2)
    const detectedGaps: DetectedGap[] = [];

    state.habits.forEach((h) => {
      const hits = h.history7d.filter(Boolean).length;
      if (hits < Math.max(3, h.targetDaysPerWeek - 2)) {
        detectedGaps.push({
          id: `leak-hab-${h.id}`,
          pillar: h.pillar,
          severity: hits <= 2 ? 'high' : 'medium',
          source: 'habit',
          title: `Habit Drift: ${h.title}`,
          detail: `Hit ${hits}/7 days vs ${h.targetDaysPerWeek}/wk target (${Math.round(
            (hits / 7) * 100
          )}% consistency).`,
          suggestedFix: h.cue
            ? `Anchor to cue "${h.cue}" and lock today’s +${h.xp} XP.`
            : `Complete this habit today to stop the streak leak.`,
        });
      }
    });

    state.benchmarks.forEach((b) => {
      const ratio = b.target > 0 ? b.current / b.target : 1;
      if (ratio < 0.72) {
        detectedGaps.push({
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
    });

    const mostRecentWorkout = state.workouts[0];
    if (mostRecentWorkout) {
      const daysSince = Math.floor(
        (Date.now() - new Date(mostRecentWorkout.dateISO).getTime()) / 86400000
      );
      if (daysSince >= 2) {
        detectedGaps.push({
          id: 'leak-wo-gap',
          pillar: 'physical',
          severity: daysSince >= 4 ? 'high' : 'low',
          source: 'workout',
          title: `Training Gap: ${daysSince} Days Since Last Session`,
          detail: `Last logged "${mostRecentWorkout.title}" on ${mostRecentWorkout.dateISO}.`,
          suggestedFix: 'Log a 35–45 min session in Workout Logger to protect physical momentum.',
        });
      }
    }

    const achievementStatuses = ACHIEVEMENTS.map((def) => {
      const res = def.check({
        habits: state.habits,
        workouts: state.workouts,
        goals: state.goals,
        benchmarks: state.benchmarks,
        userStreak,
        userXp: userTotalXp,
        squadRank: currentUserRank,
      });
      return { def, ...res };
    });

    return {
      userTotalXp,
      userMonthlyXp,
      userWeeklyXp,
      todayXpEarned,
      userStreak,
      squadLeaderboard,
      currentUserMember,
      currentUserRank,
      detectedGaps,
      pillarScores,
      achievementStatuses,
    };
  }, [state]);

  const toggleHabitToday = (id: string) => {
    toggleHabitDay(id, 6);
  };

  const toggleHabitDay = (id: string, dayIndex: number) => {
    setState((prev) => {
      const target = prev.habits.find((h) => h.id === id);
      if (!target || dayIndex < 0 || dayIndex >= target.history7d.length) {
        return prev;
      }
      const nextVal = !target.history7d[dayIndex];
      if (dayIndex === target.history7d.length - 1) {
        notify(
          nextVal
            ? `+${target.xp} XP • "${target.title}" checked`
            : `Unchecked "${target.title}"`
        );
      }
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== id) return h;
          const updatedHistory = [...h.history7d];
          updatedHistory[dayIndex] = nextVal;
          const isToday = dayIndex === updatedHistory.length - 1;
          return {
            ...h,
            completedToday: isToday ? nextVal : h.completedToday,
            streak: isToday
              ? nextVal
                ? h.streak + 1
                : Math.max(0, h.streak - 1)
              : h.streak,
            history7d: updatedHistory,
          };
        }),
      };
    });
  };

  const checkAllHabitsToday = () => {
    setState((prev) => {
      const pending = prev.habits.filter((h) => !h.completedToday).length;
      if (pending === 0) return prev;
      notify(`Locked ${pending} remaining habits for today!`);
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.completedToday) return h;
          const updatedHistory = [...h.history7d];
          updatedHistory[updatedHistory.length - 1] = true;
          return {
            ...h,
            completedToday: true,
            streak: h.streak + 1,
            history7d: updatedHistory,
          };
        }),
      };
    });
  };

  const addHabit = (
    habit: Omit<Habit, 'id' | 'streak' | 'completedToday' | 'history7d'>
  ) => {
    const newHabit: Habit = {
      ...habit,
      id: `hab-${Date.now()}`,
      streak: 0,
      completedToday: false,
      history7d: [false, false, false, false, false, false, false],
    };
    setState((prev) => ({
      ...prev,
      habits: [newHabit, ...prev.habits],
    }));
    notify(`Habit "${habit.title}" added to ${PILLARS[habit.pillar].label}`);
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
  };

  const addWorkout = (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => {
    const intensityMultiplier =
      workout.intensity === 'max' ? 1.35 : workout.intensity === 'high' ? 1.15 : 1;
    const xpEarned = Math.round(
      (45 + workout.durationMin * 1.1 + workout.exercises.length * 8) *
        intensityMultiplier
    );
    const created: WorkoutSession = {
      ...workout,
      id: `wo-${Date.now()}`,
      xpEarned,
    };
    setState((prev) => ({
      ...prev,
      workouts: [created, ...prev.workouts],
    }));
    notify(`+${xpEarned} XP • Workout "${workout.title}" logged!`);
  };

  const deleteWorkout = (id: string) => {
    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== id),
    }));
  };

  const toggleMilestone = (goalId: string, milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        const milestones = g.milestones.map((m) =>
          m.id === milestoneId ? { ...m, done: !m.done } : m
        );
        const allDone = milestones.length > 0 && milestones.every((m) => m.done);
        if (allDone && g.status !== 'completed') {
          notify(`Goal Complete! +${g.xpReward} XP • ${g.title}`);
        }
        return {
          ...g,
          milestones,
          status: allDone ? 'completed' : 'active',
        };
      }),
    }));
  };

  const addGoal = (goal: {
    title: string;
    pillar: LifePillar;
    targetDate: string;
    xpReward: number;
    milestones: string[];
    metricLabel?: string;
    targetValue?: number;
  }) => {
    const created: Goal = {
      id: `goal-${Date.now()}`,
      title: goal.title,
      pillar: goal.pillar,
      targetDate: goal.targetDate,
      xpReward: goal.xpReward,
      status: 'active',
      metricLabel: goal.metricLabel,
      currentValue: goal.targetValue ? 0 : undefined,
      targetValue: goal.targetValue,
      milestones: goal.milestones
        .filter((m) => m.trim().length > 0)
        .map((m, i) => ({ id: `ms-${Date.now()}-${i}`, title: m.trim(), done: false })),
    };
    setState((prev) => ({
      ...prev,
      goals: [created, ...prev.goals],
    }));
    notify(`Goal locked: "${goal.title}"`);
  };

  const deleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  };

  const updateBenchmark = (id: string, current: number, target?: number) => {
    setState((prev) => ({
      ...prev,
      benchmarks: prev.benchmarks.map((b) =>
        b.id === id
          ? {
              ...b,
              current: Math.max(0, current),
              target: target !== undefined ? Math.max(1, target) : b.target,
            }
          : b
      ),
    }));
  };

  const addBenchmark = (benchmark: Omit<SelfGapBenchmark, 'id'>) => {
    setState((prev) => ({
      ...prev,
      benchmarks: [
        { ...benchmark, id: `gap-${Date.now()}` },
        ...prev.benchmarks,
      ],
    }));
    notify(`Added gap benchmark: "${benchmark.metric}"`);
  };

  const nudgeFriend = (friendId: string) => {
    const friend = state.friends.find((f) => f.id === friendId);
    if (!friend) return;
    setState((prev) => ({
      ...prev,
      nudgedFriendIds: prev.nudgedFriendIds.includes(friendId)
        ? prev.nudgedFriendIds
        : [...prev.nudgedFriendIds, friendId],
    }));
    notify(`Sent competitive nudge to ${friend.name}!`);
  };

  const updateSettings = (partial: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  };

  const resetDemoData = () => {
    const fresh = getInitialState();
    setState(fresh);
    notify('Zeqon workspace reset to fresh squad baseline');
  };

  return (
    <ZeqonContext.Provider
      value={{
        state,
        ...derived,
        toastMessage,
        dismissToast: () => setToastMessage(null),
        toggleHabitToday,
        toggleHabitDay,
        checkAllHabitsToday,
        addHabit,
        deleteHabit,
        addWorkout,
        deleteWorkout,
        toggleMilestone,
        addGoal,
        deleteGoal,
        updateBenchmark,
        addBenchmark,
        nudgeFriend,
        updateSettings,
        resetDemoData,
      }}
    >
      {children}
    </ZeqonContext.Provider>
  );
};

export function useZeqon(): ZeqonContextValue {
  const ctx = useContext(ZeqonContext);
  if (!ctx) throw new Error('useZeqon must be used inside ZeqonProvider');
  return ctx;
}
