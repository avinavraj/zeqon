import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  FIXED_GOAL_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  getFixedWorkoutXp,
  HABIT_MISS_MULTIPLIER,
} from '../../../shared/constants';
import {
  ACHIEVEMENTS,
  computePillarScores,
  detectSelfGaps,
  evaluateAchievementStatuses,
  evaluateNonCrownBonusXp,
  getRankTitle,
} from '../../../shared/scoring';
import { DEFAULT_PILLAR_CONFIGS, getDemoState, getDeviceTheme, getInitialState } from '../data/seedData';
import {
  authApi,
  AuthUser,
  SquadInfo,
  workspaceApi,
} from '../services/api';
import {
  AchievementDef,
  DetectedGap,
  ExerciseEntry,
  Goal,
  GoalMilestone,
  Habit,
  LifePillar,
  PillarConfig,
  PillarMeta,
  SelfGapBenchmark,
  SquadMember,
  TodoHorizon,
  TodoItem,
  UserSettings,
  WorkoutSession,
  ZeqonState,
} from '../types/zeqon';
import {
  EPOCH_START_KEY,
  computeStreakFromDates,
  getHabitEffectiveMissDates,
  getRolling7Days,
  toDateKey,
  toMonthKey,
} from '../utils/dateUtils';

export interface PersonalBest {
  key: string;
  name: string;
  bestAmount: number;
  unit: ExerciseEntry['unit'];
  category: WorkoutSession['category'];
  dateISO: string;
}

const STORAGE_KEY = 'zeqon_state_v5';

export {
  ACHIEVEMENTS,
  FIXED_GOAL_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  getFixedWorkoutXp,
  getRankTitle,
  HABIT_MISS_MULTIPLIER,
};

export type AuthMode = 'loading' | 'authenticated' | 'unauthenticated';
export type AuthThemeMode = 'system' | 'light' | 'dark';
export type SyncStatus = 'idle' | 'saving' | 'synced' | 'error';
export type RealtimeStatus = 'idle' | 'connecting' | 'live' | 'error';

interface ZeqonContextValue {
  state: ZeqonState;
  authMode: AuthMode;
  authThemeMode: AuthThemeMode;
  setAuthThemeMode: (mode: AuthThemeMode) => void;
  authUser: AuthUser | null;
  squadInfo: SquadInfo | null;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  realtimeStatus: RealtimeStatus;
  liveNudgeCount: number;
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
  toastMessage: string | null;
  dismissToast: () => void;
  toggleHabitToday: (id: string) => void;
  toggleHabitDay: (id: string, dayIndex: number) => void;
  toggleHabitDate: (id: string, dateKey: string) => void;
  toggleHabitMissToday: (id: string) => void;
  toggleHabitMissDate: (id: string, dateKey: string) => void;
  checkAllHabitsToday: () => void;
  addHabit: (
    habit: Omit<
      Habit,
      'id' | 'xp' | 'streak' | 'completedToday' | 'completedDates' | 'history7d'
    > & { xp?: number }
  ) => void;
  updateHabit: (
    id: string,
    patch: Partial<Pick<Habit, 'title' | 'pillar' | 'targetDaysPerWeek' | 'cue'>>
  ) => void;
  reorderHabits: (sourceId: string, targetId: string) => void;
  moveHabit: (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => void;
  deleteHabit: (id: string) => void;
  addWorkout: (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => void;
  deleteWorkout: (id: string) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  addGoal: (goal: {
    title: string;
    pillar: LifePillar;
    targetDate: string;
    xpReward?: number;
    milestones: string[];
    metricLabel?: string;
    targetValue?: number;
  }) => void;
  updateGoal: (
    goalId: string,
    patch: {
      title?: string;
      pillar?: LifePillar;
      targetDate?: string;
      milestones?: GoalMilestone[];
    }
  ) => void;
  deleteGoal: (goalId: string) => void;
  updateBenchmark: (id: string, current: number, target?: number) => void;
  addBenchmark: (benchmark: Omit<SelfGapBenchmark, 'id'>) => void;
  deleteBenchmark: (id: string) => void;
  addTodo: (todo: Omit<TodoItem, 'id' | 'done'>) => void;
  toggleTodo: (id: string) => void;
  updateTodo: (id: string, patch: Partial<Omit<TodoItem, 'id'>>) => void;
  reorderTodos: (sourceId: string, targetId: string) => void;
  moveTodo: (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => void;
  deleteTodo: (id: string) => void;
  clearCompletedTodos: (horizon?: TodoHorizon, dateKey?: string) => void;
  carryForwardTodos: (fromDate: string, toDate: string) => void;
  nudgeFriend: (friendId: string) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  updatePillarConfig: (id: LifePillar, patch: Partial<PillarConfig>) => void;
  addPillar: (cfg: {
    label: string;
    shortLabel?: string;
    color: string;
    description?: string;
  }) => void;
  deletePillar: (id: LifePillar) => void;
  clearAllData: () => void;
  resetProgressKeepHabits: () => void;
  resetDemoData: () => void;
  loginAccount: (payload: { email: string; password: string }) => Promise<void>;
  signupAccount: (payload: {
    email: string;
    password: string;
    displayName: string;
    handle?: string;
    inviteCode?: string;
    squadName?: string;
  }) => Promise<void>;
  logoutAccount: () => void;
  joinSquadByCode: (inviteCode: string) => Promise<void>;
  createSquad: (name: string) => Promise<void>;
  leaveSquad: () => Promise<void>;
  refreshSquad: () => Promise<void>;
  syncNow: () => Promise<void>;
  setRealtimeStatus: (status: RealtimeStatus, nudgeCount: number) => void;
  setAvatarUrl: (avatarUrl: string | null) => void;
}

function hydrateWorkspaceState(parsed: Partial<ZeqonState>): ZeqonState {
  const fresh = getInitialState();
  const friends = Array.isArray(parsed.friends)
    ? parsed.friends
      .filter((f) => f && typeof f.id === 'string' && !f.id.startsWith('friend-'))
      .map((f) => ({
        ...f,
        monthlyXp: typeof f.monthlyXp === 'number' ? f.monthlyXp : 0,
        weeklyXp: typeof f.weeklyXp === 'number' ? f.weeklyXp : 0,
        totalXp: typeof f.totalXp === 'number' ? f.totalXp : 0,
      }))
    : fresh.friends;

  const rolling = getRolling7Days();
  const todayKey = toDateKey();
  const hydratedHabits = Array.isArray(parsed.habits)
    ? parsed.habits.map((h) => {
      const rawDates = Array.isArray(h.completedDates)
        ? h.completedDates
        : Array.isArray(h.history7d)
          ? rolling.filter((_, i) => h.history7d[i]).map((d) => d.key)
          : [];
      const completedDates = rawDates.filter((d) => d >= EPOCH_START_KEY);
      const completedSet = new Set(completedDates);
      const rawMissed = Array.isArray(h.missedDates) ? h.missedDates : [];
      const missedDates = rawMissed.filter(
        (d) => d >= EPOCH_START_KEY && !completedSet.has(d)
      );
      const createdAt =
        h.createdAt && h.createdAt >= EPOCH_START_KEY ? h.createdAt : todayKey;
      return {
        ...h,
        xp: FIXED_HABIT_XP,
        completedDates,
        missedDates,
        createdAt,
        completedToday: completedDates.includes(todayKey),
        missedToday: missedDates.includes(todayKey),
        history7d: rolling.map((d) => completedDates.includes(d.key)),
        streak: completedDates.length > 0 ? computeStreakFromDates(completedDates) : 0,
      };
      })
    : fresh.habits;

  const hydratedWorkouts = Array.isArray(parsed.workouts)
    ? parsed.workouts
        .filter((w) => String(w.dateISO || '') >= EPOCH_START_KEY)
        .map((w) => ({
          ...w,
          xpEarned: getFixedWorkoutXp(w.intensity),
        }))
    : fresh.workouts;

  const hydratedGoals = Array.isArray(parsed.goals)
    ? parsed.goals.map((g) => {
        const ms = Array.isArray(g.milestones) ? g.milestones : [];
        const allDone = ms.length > 0 && ms.every((m) => m.done);
        return {
          ...g,
          xpReward: FIXED_GOAL_XP,
          status: (allDone ? 'completed' : 'active') as Goal['status'],
        };
      })
    : fresh.goals;

  const hydratedTodos: TodoItem[] = Array.isArray(parsed.todos)
    ? parsed.todos.map((t) => ({
        id: String(t.id),
        title: String(t.title ?? '').trim(),
        horizon:
          t.horizon === 'daily' ||
          t.horizon === 'weekly' ||
          t.horizon === 'monthly' ||
          t.horizon === 'yearly' ||
          t.horizon === 'lifetime'
            ? t.horizon
            : 'daily',
        pillar: t.pillar || 'productivity',
        priority:
          t.priority === 'low' || t.priority === 'high'
            ? t.priority
            : 'medium',
        done: Boolean(t.done),
        dueDate: t.dueDate || undefined,
        scheduledTime: t.scheduledTime || undefined,
        notes: t.notes || undefined,
      }))
    : fresh.todos;

  return {
    ...fresh,
    ...parsed,
    habits: hydratedHabits,
    workouts: hydratedWorkouts,
    goals: hydratedGoals,
    todos: hydratedTodos,
    baseXp: typeof parsed.baseXp === 'number' ? parsed.baseXp : fresh.baseXp,
    baseMonthlyXp:
      typeof parsed.baseMonthlyXp === 'number'
        ? parsed.baseMonthlyXp
        : fresh.baseMonthlyXp,
    baseWeeklyXp:
      typeof parsed.baseWeeklyXp === 'number'
        ? parsed.baseWeeklyXp
        : fresh.baseWeeklyXp,
    baseStreak:
      typeof parsed.baseStreak === 'number' ? parsed.baseStreak : fresh.baseStreak,
    friends,
    settings: {
      ...fresh.settings,
      ...(parsed.settings ?? {}),
      pillarConfigs:
        parsed.settings?.pillarConfigs &&
          Object.keys(parsed.settings.pillarConfigs).length > 0
          ? parsed.settings.pillarConfigs
          : DEFAULT_PILLAR_CONFIGS,
    },
  };
}

const ZeqonContext = createContext<ZeqonContextValue | null>(null);

export const ZeqonProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<ZeqonState>(() => {
    const fresh = getInitialState();
    if (typeof window === 'undefined') return fresh;
    try {
      localStorage.removeItem('zeqon_state_v4');
      localStorage.removeItem('zeqon_guest_mode');
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return hydrateWorkspaceState(JSON.parse(saved) as Partial<ZeqonState>);
      }
    } catch {
      // ignore corrupted storage
    }
    return fresh;
  });

  const [authMode, setAuthMode] = useState<AuthMode>(() => {
    if (typeof window === 'undefined') return 'unauthenticated';
    return 'loading';
  });
  const [authThemeMode, setAuthThemeMode] = useState<AuthThemeMode>('system');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [squadInfo, setSquadInfo] = useState<SquadInfo | null>(null);
  const [liveFriends, setLiveFriends] = useState<SquadMember[] | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatusState] =
    useState<RealtimeStatus>('idle');
  const [liveNudgeCount, setLiveNudgeCount] = useState<number>(0);
  const skipNextSyncRef = useRef(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const dismissToast = useCallback(() => setToastMessage(null), []);

  const setRealtimeStatus = useCallback(
    (status: RealtimeStatus, nudgeCount: number) => {
      setRealtimeStatusState(status);
      setLiveNudgeCount(nudgeCount);
    },
    []
  );

  const setAvatarUrl = useCallback((avatarUrl: string | null) => {
    setAuthUser((prev) => (prev ? { ...prev, avatarUrl } : prev));
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // ignore quota errors
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [state]);

  // Verify HTTP-only session cookie and hydrate Neon workspace on startup
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    (async () => {
      try {
        const me = await authApi.me();
        if (!active) return;
        const ws = await workspaceApi.load();
        if (!active) return;
        skipNextSyncRef.current = true;
        setAuthUser(me.user);
        setSquadInfo(ws.squad ?? me.squad);
        setLiveFriends(null);
        setState(hydrateWorkspaceState(ws.state));
        setAuthMode('authenticated');
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (!active) return;
        const status =
          err && typeof err === 'object' && 'status' in err
            ? Number((err as { status: number }).status)
            : 0;
        if (status === 401 || status === 403) {
          setAuthUser(null);
          setSquadInfo(null);
          setAuthMode('unauthenticated');
        } else {
          setAuthUser(null);
          setSquadInfo(null);
          setAuthMode('unauthenticated');
          setSyncStatus('error');
          const isLocalHost =
            window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1';
          notify(
            isLocalHost
              ? 'Local server offline — run `npm run dev`'
              : 'Service temporarily unavailable. Please try again shortly.'
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Debounced sync to Neon Postgres when signed in
  useEffect(() => {
    if (authMode !== 'authenticated') return;

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    setSyncStatus('saving');
    const timer = setTimeout(() => {
      workspaceApi
        .save(state)
        .then((res) => {
          setSyncStatus('synced');
          setLastSyncedAt(res.syncedAt);
          workspaceApi
            .squad()
            .then((sq) => {
              setSquadInfo(sq.squad);
              setLiveFriends(sq.friends);
            })
            .catch(() => {});
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }, 900);

    return () => clearTimeout(timer);
  }, [state, authMode]);

  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = (theme: 'light' | 'dark') => {
      if (theme === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    if (authMode === 'authenticated') {
      applyTheme(state.settings.theme);
      return;
    }

    if (authThemeMode === 'system') {
      applyTheme(getDeviceTheme());
      if (typeof window !== 'undefined' && window.matchMedia) {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = (e: MediaQueryListEvent) => {
          applyTheme(e.matches ? 'dark' : 'light');
        };
        media.addEventListener('change', handleChange);
        return () => media.removeEventListener('change', handleChange);
      }
      return;
    }

    applyTheme(authThemeMode);
  }, [authMode, authThemeMode, state.settings.theme]);

  const derived = useMemo(() => {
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

    // Keep habits synced to real calendar dates (>= 2026-12-21)
    const syncedHabits = state.habits.map((h) => {
      const dates = (h.completedDates ?? []).filter((d) => d >= EPOCH_START_KEY);
      const createdAt =
        h.createdAt && h.createdAt >= EPOCH_START_KEY ? h.createdAt : EPOCH_START_KEY;
      const effectiveMissDates = getHabitEffectiveMissDates({
        completedDates: dates,
        missedDates: h.missedDates,
        createdAt,
        todayKey,
      });
      const history7d = rolling.map((d) => dates.includes(d.key));
      const completedToday = dates.includes(todayKey);
      const missedToday = effectiveMissDates.includes(todayKey);
      const calcStreak = computeStreakFromDates(dates);
      return {
        ...h,
        completedDates: dates,
        effectiveMissDates,
        history7d,
        completedToday,
        missedToday,
        streak: calcStreak,
      };
    });

    const completedHabitsToday = syncedHabits.filter((h) => h.completedToday);
    const missedHabitsToday = syncedHabits.filter((h) => h.missedToday);
    const todayHabitXp =
      completedHabitsToday.reduce((acc, h) => acc + h.xp, 0) -
      missedHabitsToday.length * FIXED_HABIT_MISS_XP;

    const todayWorkoutXp = state.workouts
      .filter((w) => w.dateISO === todayKey)
      .reduce((acc, w) => acc + w.xpEarned, 0);

    const todayXpEarned = todayHabitXp + todayWorkoutXp;

    // Month-synced habit + workout XP (strictly current calendar YYYY-MM)
    const monthlyHabitXp = syncedHabits.reduce(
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

    const habitTotalXp = syncedHabits.reduce(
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
            completedGoalsXp +
            milestoneXp -
            320
        )
      : monthlyHabitXp + monthlyWorkoutXp + completedGoalsXp + milestoneXp;
    const userWeeklyXp =
      (state.baseWeeklyXp ?? 0) +
      syncedHabits.reduce(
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
    const allHabitDates = syncedHabits.flatMap((h) => h.completedDates);
    const userStreak =
      state.baseStreak > 0
        ? state.baseStreak + (completedHabitsToday.length >= 2 ? 1 : 0)
        : computeStreakFromDates(allHabitDates);

    // Calisthenics & Yoga Personal Bests (chronological scan)
    const chronoWorkouts = [...state.workouts].sort((a, b) =>
      a.dateISO.localeCompare(b.dateISO)
    );
    const bestMap = new Map<string, PersonalBest>();
    const prIds: string[] = [];
    for (const wo of chronoWorkouts) {
      for (const ex of wo.exercises) {
        const clean = ex.name.trim();
        if (!clean || ex.amount <= 0) continue;
        const mapKey = `${clean.toLowerCase()}::${ex.unit}`;
        const prevBest = bestMap.get(mapKey);
        if (!prevBest || ex.amount > prevBest.bestAmount) {
          if (prevBest) {
            prIds.push(ex.id);
          }
          bestMap.set(mapKey, {
            key: mapKey,
            name: clean,
            bestAmount: ex.amount,
            unit: ex.unit,
            category: wo.category,
            dateISO: wo.dateISO,
          });
        }
      }
    }
    const personalBests = Array.from(bestMap.values()).sort(
      (a, b) => b.bestAmount - a.bestAmount
    );

    const pillarScores = computePillarScores({
      pillarIds: pillarList.map((p) => p.id),
      habits: syncedHabits,
      benchmarks: state.benchmarks,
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
      benchmarks: state.benchmarks,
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
      squadRank: preliminaryRank,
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
      avatarUrl: authUser?.avatarUrl ?? null,
      accentColor: '#2081f9',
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

    // Pass 2: Re-evaluate rank/XP dependent achievements with credited bonus XP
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
  }, [state, authUser?.avatarUrl, liveFriends]);

  // Toast whenever a new achievement unlocks after initial mount
  const prevUnlockedRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const unlockedNow = new Set(
      derived.achievementStatuses.filter((a) => a.unlocked).map((a) => a.def.id)
    );
    if (prevUnlockedRef.current === null) {
      prevUnlockedRef.current = unlockedNow;
      return;
    }
    const newlyUnlocked = derived.achievementStatuses.find(
      (a) => a.unlocked && !prevUnlockedRef.current?.has(a.def.id)
    );
    prevUnlockedRef.current = unlockedNow;
    if (newlyUnlocked) {
      notify(
        `Trophy Unlocked: ${newlyUnlocked.def.title} (+${newlyUnlocked.def.xpBonus} XP)`
      );
    }
  }, [derived.achievementStatuses]);

  const toggleHabitToday = (id: string) => {
    toggleHabitDate(id, toDateKey());
  };

  const toggleHabitDay = (id: string, dayIndex: number) => {
    const rolling = getRolling7Days();
    const day = rolling[dayIndex];
    if (day) {
      toggleHabitDate(id, day.key);
    }
  };

  const toggleHabitDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    setState((prev) => {
      const target = prev.habits.find((h) => h.id === id);
      if (!target) return prev;
      const existing = target.completedDates ?? [];
      const existingMissed = target.missedDates ?? [];
      const wasDone = existing.includes(dateKey);
      const nextDates = wasDone
        ? existing.filter((d) => d !== dateKey)
        : [...existing, dateKey].sort();
      const nextMissed = wasDone
        ? existingMissed
        : existingMissed.filter((d) => d !== dateKey);

      if (dateKey === todayKey) {
        notify(
          !wasDone
            ? `+${target.xp} XP • "${target.title}" checked`
            : `Unchecked "${target.title}"`
        );
      } else {
        notify(
          !wasDone
            ? `+${target.xp} XP • "${target.title}" (${dateKey}) checked`
            : `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" (${dateKey})`
        );
      }

      const rolling = getRolling7Days();
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== id) return h;
          return {
            ...h,
            completedDates: nextDates,
            missedDates: nextMissed,
            completedToday: nextDates.includes(todayKey),
            missedToday: nextMissed.includes(todayKey),
            history7d: rolling.map((d) => nextDates.includes(d.key)),
            streak: computeStreakFromDates(nextDates),
          };
        }),
      };
    });
  };

  const toggleHabitMissDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    setState((prev) => {
      const target = prev.habits.find((h) => h.id === id);
      if (!target) return prev;
      const existingDone = target.completedDates ?? [];
      const existingMissed = target.missedDates ?? [];
      const effectiveBefore = getHabitEffectiveMissDates({
        completedDates: existingDone,
        missedDates: existingMissed,
        createdAt: target.createdAt,
        todayKey,
      });
      const wasMissed = effectiveBefore.includes(dateKey);
      const wasExplicitMissed = existingMissed.includes(dateKey);

      let nextDone = existingDone;
      let nextMissed = existingMissed;

      if (dateKey < todayKey) {
        // Past date: toggle between Missed (unchecked) and Completed (+25 XP)
        if (wasMissed) {
          nextDone = [...existingDone, dateKey].sort();
          nextMissed = existingMissed.filter((d) => d !== dateKey);
          notify(`+${target.xp} XP • "${target.title}" (${dateKey}) checked`);
        } else {
          nextDone = existingDone.filter((d) => d !== dateKey);
          notify(`−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" (${dateKey})`);
        }
      } else {
        // Today: toggle explicit Missed (-38 XP) vs Pending
        if (wasExplicitMissed) {
          nextMissed = existingMissed.filter((d) => d !== dateKey);
          notify(`Cleared miss penalty for "${target.title}"`);
        } else {
          nextDone = existingDone.filter((d) => d !== dateKey);
          nextMissed = [...existingMissed, dateKey].sort();
          notify(`−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" marked missed`);
        }
      }

      const rolling = getRolling7Days();
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== id) return h;
          return {
            ...h,
            completedDates: nextDone,
            missedDates: nextMissed,
            completedToday: nextDone.includes(todayKey),
            missedToday: nextMissed.includes(todayKey),
            history7d: rolling.map((d) => nextDone.includes(d.key)),
            streak: computeStreakFromDates(nextDone),
          };
        }),
      };
    });
  };

  const toggleHabitMissToday = (id: string) => {
    toggleHabitMissDate(id, toDateKey());
  };

  const checkAllHabitsToday = () => {
    const todayKey = toDateKey();
    const rolling = getRolling7Days();
    setState((prev) => {
      const pending = prev.habits.filter(
        (h) => !(h.completedDates ?? []).includes(todayKey)
      ).length;
      if (pending === 0) return prev;
      notify(`Locked ${pending} remaining habits for today!`);
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          const existing = h.completedDates ?? [];
          const nextMissed = (h.missedDates ?? []).filter((d) => d !== todayKey);
          if (existing.includes(todayKey)) {
            return { ...h, missedDates: nextMissed, missedToday: false };
          }
          const nextDates = [...existing, todayKey].sort();
          return {
            ...h,
            completedDates: nextDates,
            missedDates: nextMissed,
            completedToday: true,
            missedToday: false,
            history7d: rolling.map((d) => nextDates.includes(d.key)),
            streak: computeStreakFromDates(nextDates),
          };
        }),
      };
    });
  };

  const addHabit = (
    habit: Omit<
      Habit,
      'id' | 'xp' | 'streak' | 'completedToday' | 'completedDates' | 'history7d'
    > & { xp?: number }
  ) => {
    const todayKey = toDateKey();
    const newHabit: Habit = {
      ...habit,
      xp: FIXED_HABIT_XP,
      id: `hab-${Date.now()}`,
      streak: 0,
      completedToday: false,
      missedToday: false,
      completedDates: [],
      missedDates: [],
      createdAt: todayKey,
      history7d: [false, false, false, false, false, false, false],
    };
    setState((prev) => ({
      ...prev,
      habits: [...prev.habits, newHabit],
    }));
    notify(
      `Habit "${habit.title}" added (+${FIXED_HABIT_XP} XP) to ${
        derived.pillars[habit.pillar]?.label ?? 'your tracker'
      }`
    );
  };

  const updateHabit = (
    id: string,
    patch: Partial<Pick<Habit, 'title' | 'pillar' | 'targetDaysPerWeek' | 'cue'>>
  ) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id ? { ...h, ...patch, xp: FIXED_HABIT_XP } : h
      ),
    }));
    notify('Habit updated');
  };

  const reorderHabits = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setState((prev) => {
      const fromIdx = prev.habits.findIndex((h) => h.id === sourceId);
      const toIdx = prev.habits.findIndex((h) => h.id === targetId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const next = [...prev.habits];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, habits: next };
    });
  };

  const moveHabit = (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => {
    setState((prev) => {
      const next = [...prev.habits];
      if (visibleIds && visibleIds.length > 1) {
        const visIdx = visibleIds.indexOf(id);
        const swapVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
        if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= visibleIds.length) {
          return prev;
        }
        const aIdx = next.findIndex((h) => h.id === id);
        const bIdx = next.findIndex((h) => h.id === visibleIds[swapVisIdx]);
        if (aIdx < 0 || bIdx < 0) return prev;
        [next[aIdx], next[bIdx]] = [next[bIdx], next[aIdx]];
        return { ...prev, habits: next };
      }
      const idx = next.findIndex((h) => h.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= next.length) return prev;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return { ...prev, habits: next };
    });
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
  };

  const addWorkout = (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => {
    const xpEarned = getFixedWorkoutXp(workout.intensity);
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
    xpReward?: number;
    milestones: string[];
    metricLabel?: string;
    targetValue?: number;
  }) => {
    const created: Goal = {
      id: `goal-${Date.now()}`,
      title: goal.title,
      pillar: goal.pillar,
      targetDate: goal.targetDate,
      xpReward: FIXED_GOAL_XP,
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

  const updateGoal = (
    goalId: string,
    patch: {
      title?: string;
      pillar?: LifePillar;
      targetDate?: string;
      milestones?: GoalMilestone[];
    }
  ) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        const nextTitle =
          patch.title !== undefined && patch.title.trim()
            ? patch.title.trim()
            : g.title;
        const nextDate =
          patch.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.targetDate)
            ? patch.targetDate
            : g.targetDate;
        const nextMilestones =
          patch.milestones !== undefined
            ? patch.milestones
                .map((m, i) => ({
                  id: m.id || `ms-${Date.now()}-${i}`,
                  title: m.title.trim(),
                  done: Boolean(m.done),
                }))
                .filter((m) => m.title.length > 0)
            : g.milestones;
        const allDone =
          nextMilestones.length > 0 && nextMilestones.every((m) => m.done);
        return {
          ...g,
          title: nextTitle,
          pillar: patch.pillar ?? g.pillar,
          targetDate: nextDate,
          milestones: nextMilestones,
          status: allDone ? 'completed' : 'active',
        };
      }),
    }));
    notify('Goal updated');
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
    notify(`Added gap target: "${benchmark.metric}"`);
  };

  const deleteBenchmark = (id: string) => {
    setState((prev) => ({
      ...prev,
      benchmarks: prev.benchmarks.filter((b) => b.id !== id),
    }));
  };

  const addTodo = (todo: Omit<TodoItem, 'id' | 'done'>) => {
    const cleanTitle = todo.title.trim();
    if (!cleanTitle) return;
    const resolvedDueDate =
      todo.dueDate || (todo.horizon === 'daily' ? toDateKey() : undefined);
    const created: TodoItem = {
      ...todo,
      title: cleanTitle,
      dueDate: resolvedDueDate,
      scheduledTime: todo.scheduledTime || undefined,
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      done: false,
    };
    setState((prev) => ({
      ...prev,
      todos: [created, ...(prev.todos ?? [])],
    }));
    notify(
      resolvedDueDate
        ? `Logged task for ${resolvedDueDate}: "${cleanTitle}"`
        : `Added ${todo.horizon} task: "${cleanTitle}"`
    );
  };

  const toggleTodo = (id: string) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        t.id === id ? { ...t, done: !t.done } : t
      ),
    }));
  };

  const updateTodo = (id: string, patch: Partial<Omit<TodoItem, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        t.id === id ? { ...t, ...patch } : t
      ),
    }));
  };

  const reorderTodos = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setState((prev) => {
      const list = [...(prev.todos ?? [])];
      const fromIdx = list.findIndex((t) => t.id === sourceId);
      const toIdx = list.findIndex((t) => t.id === targetId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, todos: list };
    });
  };

  const moveTodo = (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => {
    setState((prev) => {
      const next = [...(prev.todos ?? [])];
      if (visibleIds && visibleIds.length > 1) {
        const visIdx = visibleIds.indexOf(id);
        const swapVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
        if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= visibleIds.length) {
          return prev;
        }
        const aIdx = next.findIndex((t) => t.id === id);
        const bIdx = next.findIndex((t) => t.id === visibleIds[swapVisIdx]);
        if (aIdx < 0 || bIdx < 0) return prev;
        [next[aIdx], next[bIdx]] = [next[bIdx], next[aIdx]];
        return { ...prev, todos: next };
      }
      const idx = next.findIndex((t) => t.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= next.length) return prev;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return { ...prev, todos: next };
    });
  };

  const deleteTodo = (id: string) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).filter((t) => t.id !== id),
    }));
  };

  const clearCompletedTodos = (horizon?: TodoHorizon, dateKey?: string) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).filter((t) => {
        if (!t.done) return true;
        if (dateKey) return t.dueDate !== dateKey;
        if (horizon) return t.horizon !== horizon;
        return false;
      }),
    }));
    notify(
      dateKey
        ? `Cleared completed tasks for ${dateKey}`
        : horizon
          ? `Cleared completed ${horizon} tasks`
          : 'Cleared all completed tasks'
    );
  };

  const carryForwardTodos = (fromDate: string, toDate: string) => {
    if (!fromDate || !toDate || fromDate === toDate) return;
    let movedCount = 0;
    setState((prev) => {
      const nextTodos = (prev.todos ?? []).map((t) => {
        if (!t.done && t.dueDate === fromDate) {
          movedCount += 1;
          return {
            ...t,
            horizon: 'daily' as const,
            dueDate: toDate,
          };
        }
        return t;
      });
      return movedCount > 0 ? { ...prev, todos: nextTodos } : prev;
    });
    if (movedCount > 0) {
      notify(
        `Moved ${movedCount} open task${movedCount === 1 ? '' : 's'} to ${toDate}`
      );
    }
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
    if (authMode === 'authenticated' && !friendId.startsWith('friend-')) {
      workspaceApi.nudge(friendId).catch(() => { });
    }
    notify(`Sent competitive nudge to ${friend.name}!`);
  };

  const updateSettings = (partial: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
  };

  const updatePillarConfig = (id: LifePillar, patch: Partial<PillarConfig>) => {
    setState((prev) => {
      if (!prev.settings.pillarConfigs[id]) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          pillarConfigs: {
            ...prev.settings.pillarConfigs,
            [id]: {
              ...prev.settings.pillarConfigs[id],
              ...patch,
            },
          },
        },
      };
    });
  };

  const addPillar = (cfg: {
    label: string;
    shortLabel?: string;
    color: string;
    description?: string;
  }) => {
    const cleanLabel = cfg.label.trim();
    if (!cleanLabel) return;
    const baseSlug =
      cleanLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'pillar';
    const id = `${baseSlug}-${Date.now().toString(36)}`;
    const shortLabel = (
      cfg.shortLabel?.trim() || cleanLabel.slice(0, 4)
    ).toUpperCase();

    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        activePillars: [...prev.settings.activePillars, id],
        pillarConfigs: {
          ...prev.settings.pillarConfigs,
          [id]: {
            label: cleanLabel,
            shortLabel,
            color: cfg.color || '#2081f9',
            description: cfg.description?.trim() || 'Custom life pillar.',
          },
        },
      },
    }));
    notify(`Added pillar "${cleanLabel}"`);
  };

  const deletePillar = (id: LifePillar) => {
    setState((prev) => {
      const keys = Object.keys(prev.settings.pillarConfigs);
      if (keys.length <= 1) return prev;
      const nextConfigs = { ...prev.settings.pillarConfigs };
      const removedLabel = nextConfigs[id]?.label ?? id;
      delete nextConfigs[id];
      const remainingKeys = Object.keys(nextConfigs);
      const fallback = remainingKeys[0];
      const nextActive = prev.settings.activePillars.filter((p) => p !== id);

      notify(`Deleted pillar "${removedLabel}"`);
      return {
        ...prev,
        habits: prev.habits.map((h) =>
          h.pillar === id ? { ...h, pillar: fallback } : h
        ),
        workouts: prev.workouts.map((w) =>
          w.pillar === id ? { ...w, pillar: fallback } : w
        ),
        goals: prev.goals.map((g) =>
          g.pillar === id ? { ...g, pillar: fallback } : g
        ),
        benchmarks: prev.benchmarks.map((b) =>
          b.pillar === id ? { ...b, pillar: fallback } : b
        ),
        todos: (prev.todos ?? []).map((t) =>
          t.pillar === id ? { ...t, pillar: fallback } : t
        ),
        settings: {
          ...prev.settings,
          pillarConfigs: nextConfigs,
          activePillars: nextActive.length > 0 ? nextActive : [fallback],
        },
      };
    });
  };

  const clearAllData = () => {
    const cleanFriends = getInitialState().friends;
    setState((prev) => ({
      ...prev,
      habits: [],
      workouts: [],
      goals: [],
      benchmarks: [],
      todos: [],
      friends: cleanFriends,
      baseXp: 0,
      baseMonthlyXp: 0,
      baseWeeklyXp: 0,
      baseStreak: 0,
      nudgedFriendIds: [],
    }));
    notify('All personal data cleared — starting fresh at 0 XP');
  };

  const resetProgressKeepHabits = () => {
    const todayKey = toDateKey();
    if (authMode === 'authenticated') {
      void workspaceApi.resetProgress().catch(() => {});
    }
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => ({
        ...h,
        streak: 0,
        completedToday: false,
        missedToday: false,
        completedDates: [],
        missedDates: [],
        createdAt: todayKey,
        history7d: [false, false, false, false, false, false, false],
      })),
      workouts: [],
      goals: [],
      benchmarks: [],
      baseXp: 0,
      baseMonthlyXp: 0,
      baseWeeklyXp: 0,
      baseStreak: 0,
      nudgedFriendIds: [],
    }));
    notify('XP & activity reset to 0 — your Habit Tracker rows are kept');
  };

  const resetDemoData = () => {
    const demo = getDemoState();
    setState(demo);
    notify('Sample demo data loaded');
  };

  const loginAccount = async (payload: { email: string; password: string }) => {
    const res = await authApi.login(payload);
    setAuthUser(res.user);
    setSquadInfo(res.squad);
    const ws = await workspaceApi.load();
    skipNextSyncRef.current = true;
    setSquadInfo(ws.squad ?? res.squad);
    setLiveFriends(null);
    setState(hydrateWorkspaceState(ws.state));
    setAuthMode('authenticated');
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toISOString());
    notify(`Welcome back, ${res.user.displayName}!`);
  };

  const signupAccount = async (payload: {
    email: string;
    password: string;
    displayName: string;
    handle?: string;
    inviteCode?: string;
    squadName?: string;
  }) => {
    const initialTheme: 'light' | 'dark' =
      authThemeMode === 'system' ? getDeviceTheme() : authThemeMode;
    const res = await authApi.signup({ ...payload, theme: initialTheme });
    setAuthUser(res.user);
    setSquadInfo(res.squad);
    skipNextSyncRef.current = true;
    if (payload.inviteCode) {
      const ws = await workspaceApi.load();
      setSquadInfo(ws.squad ?? res.squad);
      const hydrated = hydrateWorkspaceState(ws.state);
      setState({
        ...hydrated,
        settings: {
          ...hydrated.settings,
          theme: initialTheme,
        },
      });
    } else {
      const fresh = getInitialState();
      setState({
        ...fresh,
        settings: {
          ...fresh.settings,
          displayName: res.user.displayName,
          handle: res.user.handle,
          squadName: res.squad?.name || 'Inner Circle 4',
          theme: initialTheme,
        },
      });
    }
    setAuthMode('authenticated');
    setSyncStatus('synced');
    setLastSyncedAt(new Date().toISOString());
    notify('Account created — welcome to Zeqon!');
  };

  const logoutAccount = () => {
    authApi.logout().catch(() => { });
    setAuthUser(null);
    setSquadInfo(null);
    setLiveFriends(null);
    setSyncStatus('idle');
    setLastSyncedAt(null);
    setAuthThemeMode('system');
    setAuthMode('unauthenticated');
    notify('Signed out & session revoked');
  };

  const refreshSquad = useCallback(async () => {
    if (authMode !== 'authenticated') return;
    try {
      const res = await workspaceApi.squad();
      setSquadInfo(res.squad);
      setLiveFriends(res.friends);
    } catch {
      // Ignore transient network errors when refreshing squad
    }
  }, [authMode]);

  const joinSquadByCode = async (inviteCode: string) => {
    const res = await workspaceApi.joinSquad(inviteCode);
    setSquadInfo(res.squad);
    setLiveFriends(res.friends);
    setState((prev) => ({
      ...prev,
      friends: res.friends,
      settings: {
        ...prev.settings,
        squadName: res.squad.name,
      },
    }));
    notify(`Joined squad "${res.squad.name}"`);
  };

  const createSquad = async (name: string) => {
    const res = await workspaceApi.createSquad(name);
    setSquadInfo(res.squad);
    setLiveFriends(res.friends);
    setState((prev) => ({
      ...prev,
      friends: res.friends,
      settings: {
        ...prev.settings,
        squadName: res.squad.name,
      },
    }));
    notify(`Created squad "${res.squad.name}" (${res.squad.inviteCode})`);
  };

  const leaveSquad = async () => {
    const res = await workspaceApi.leaveSquad();
    setSquadInfo(res.squad);
    setLiveFriends(res.friends);
    setState((prev) => ({
      ...prev,
      friends: res.friends,
      nudgedFriendIds: [],
      settings: {
        ...prev.settings,
        squadName: res.squad?.name ?? 'Solo Mode',
      },
    }));
    notify('Left squad — switched to Solo Mode');
  };

  const syncNow = async () => {
    if (authMode !== 'authenticated') return;
    setSyncStatus('saving');
    try {
      const res = await workspaceApi.save(state);
      setSyncStatus('synced');
      setLastSyncedAt(res.syncedAt);
      notify('Workspace synced');
    } catch {
      setSyncStatus('error');
      notify('Sync failed — check your connection');
    }
  };

  return (
    <ZeqonContext.Provider
      value={{
        state,
        authMode,
        authThemeMode,
        setAuthThemeMode,
        authUser,
        squadInfo,
        syncStatus,
        lastSyncedAt,
        realtimeStatus,
        liveNudgeCount,
        ...derived,
        toastMessage,
        dismissToast,
        toggleHabitToday,
        toggleHabitDay,
        toggleHabitDate,
        toggleHabitMissToday,
        toggleHabitMissDate,
        checkAllHabitsToday,
        addHabit,
        updateHabit,
        reorderHabits,
        moveHabit,
        deleteHabit,
        addWorkout,
        deleteWorkout,
        toggleMilestone,
        addGoal,
        updateGoal,
        deleteGoal,
        updateBenchmark,
        addBenchmark,
        deleteBenchmark,
        addTodo,
        toggleTodo,
        updateTodo,
        reorderTodos,
        moveTodo,
        deleteTodo,
        clearCompletedTodos,
        carryForwardTodos,
        nudgeFriend,
        updateSettings,
        updatePillarConfig,
        addPillar,
        deletePillar,
        clearAllData,
        resetProgressKeepHabits,
        resetDemoData,
        loginAccount,
        signupAccount,
        logoutAccount,
        joinSquadByCode,
        createSquad,
        leaveSquad,
        refreshSquad,
        syncNow,
        setRealtimeStatus,
        setAvatarUrl,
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
