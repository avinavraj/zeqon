import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FIXED_GOAL_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  getFixedWorkoutXp,
  HABIT_MISS_MULTIPLIER,
} from '../../../shared/constants';
import { ACHIEVEMENTS, getRankTitle } from '../../../shared/scoring';
import {
  DEFAULT_PILLAR_CONFIGS,
  getDemoState,
  getDeviceTheme,
  getInitialState,
} from '../data/seedData';
import {
  authApi,
  AuthUser,
  entitiesApi,
  SquadInfo,
  workspaceApi,
} from '../services/api';
import {
  AchievementDef,
  DetectedGap,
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
} from '../utils/dateUtils';
import {
  deriveZeqonMetrics,
  type PersonalBest,
} from '../utils/deriveMetrics';

const STORAGE_KEY = 'zeqon_state_v5';

export type { PersonalBest };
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
          streak:
            completedDates.length > 0 ? computeStreakFromDates(completedDates) : 0,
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
          t.priority === 'low' || t.priority === 'high' ? t.priority : 'medium',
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
  const queryClient = useQueryClient();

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

  const stateRef = useRef(state);
  stateRef.current = state;

  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    typeof window === 'undefined' ? 'unauthenticated' : 'loading'
  );
  const [authThemeMode, setAuthThemeMode] = useState<AuthThemeMode>('system');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [squadInfo, setSquadInfo] = useState<SquadInfo | null>(null);
  const [liveFriends, setLiveFriends] = useState<SquadMember[] | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatusState] =
    useState<RealtimeStatus>('idle');
  const [liveNudgeCount, setLiveNudgeCount] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingWritesRef = useRef(0);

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

  const refreshSquad = useCallback(async () => {
    if (authMode !== 'authenticated') return;
    try {
      const res = await queryClient.fetchQuery({
        queryKey: ['squad'],
        queryFn: () => workspaceApi.squad(),
        staleTime: 5000,
      });
      setSquadInfo(res.squad);
      setLiveFriends(res.friends);
    } catch {
      // Ignore transient network errors when refreshing squad
    }
  }, [authMode, queryClient]);

  // Serialized TanStack Query mutation runner for granular API writes
  const { mutateAsync: executeRemoteOp } = useMutation({
    mutationFn: async (task: {
      op: () => Promise<unknown>;
      refreshRankings?: boolean;
    }) => {
      await task.op();
      if (task.refreshRankings) {
        await queryClient.invalidateQueries({ queryKey: ['squad'] });
        const sq = await workspaceApi.squad();
        setSquadInfo(sq.squad);
        setLiveFriends(sq.friends);
      }
    },
  });

  const enqueueSync = useCallback(
    (op: () => Promise<unknown>, refreshRankings = false) => {
      if (authMode !== 'authenticated') return;
      pendingWritesRef.current += 1;
      setSyncStatus('saving');

      const next = mutationQueueRef.current
        .catch(() => {})
        .then(async () => {
          try {
            await executeRemoteOp({ op, refreshRankings });
            setLastSyncedAt(new Date().toISOString());
          } catch {
            setSyncStatus('error');
            notify('Sync failed — check your connection');
          } finally {
            pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
            if (pendingWritesRef.current === 0) {
              setSyncStatus((prev) => (prev === 'error' ? 'error' : 'synced'));
            }
          }
        });

      mutationQueueRef.current = next;
    },
    [authMode, executeRemoteOp, notify]
  );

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

  // Hydrate HTTP-only session + Neon workspace via TanStack Query cache
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    (async () => {
      try {
        const me = await authApi.me();
        if (!active) return;
        const ws = await queryClient.fetchQuery({
          queryKey: ['workspace'],
          queryFn: () => workspaceApi.load(),
          staleTime: 0,
        });
        if (!active) return;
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
        setAuthUser(null);
        setSquadInfo(null);
        setAuthMode('unauthenticated');
        if (status !== 401 && status !== 403) {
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
  }, [queryClient, notify]);

  // Apply theme CSS class cleanly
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

  const derived = useMemo(
    () =>
      deriveZeqonMetrics({
        state,
        avatarUrl: authUser?.avatarUrl,
        liveFriends,
      }),
    [state, authUser?.avatarUrl, liveFriends]
  );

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
  }, [derived.achievementStatuses, notify]);

  // ---------- Habits (Granular REST Mutations) ----------

  const toggleHabitDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;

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
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id !== id
          ? h
          : {
              ...h,
              completedDates: nextDates,
              missedDates: nextMissed,
              completedToday: nextDates.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => nextDates.includes(d.key)),
              streak: computeStreakFromDates(nextDates),
            }
      ),
    }));

    enqueueSync(
      () =>
        entitiesApi.toggleHabitDate(id, {
          dateKey,
          mode: 'complete',
          active: !wasDone,
        }),
      true
    );
  };

  const toggleHabitToday = (id: string) => toggleHabitDate(id, toDateKey());

  const toggleHabitDay = (id: string, dayIndex: number) => {
    const day = getRolling7Days()[dayIndex];
    if (day) toggleHabitDate(id, day.key);
  };

  const toggleHabitMissDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;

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
    let remoteMode: 'complete' | 'miss' = 'miss';
    let remoteActive = false;

    if (dateKey < todayKey) {
      if (wasMissed) {
        nextDone = [...existingDone, dateKey].sort();
        nextMissed = existingMissed.filter((d) => d !== dateKey);
        remoteMode = 'complete';
        remoteActive = true;
        notify(`+${target.xp} XP • "${target.title}" (${dateKey}) checked`);
      } else {
        nextDone = existingDone.filter((d) => d !== dateKey);
        remoteMode = 'complete';
        remoteActive = false;
        notify(
          `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" (${dateKey})`
        );
      }
    } else if (wasExplicitMissed) {
      nextMissed = existingMissed.filter((d) => d !== dateKey);
      remoteMode = 'miss';
      remoteActive = false;
      notify(`Cleared miss penalty for "${target.title}"`);
    } else {
      nextDone = existingDone.filter((d) => d !== dateKey);
      nextMissed = [...existingMissed, dateKey].sort();
      remoteMode = 'miss';
      remoteActive = true;
      notify(
        `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" marked missed`
      );
    }

    const rolling = getRolling7Days();
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id !== id
          ? h
          : {
              ...h,
              completedDates: nextDone,
              missedDates: nextMissed,
              completedToday: nextDone.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => nextDone.includes(d.key)),
              streak: computeStreakFromDates(nextDone),
            }
      ),
    }));

    enqueueSync(
      () =>
        entitiesApi.toggleHabitDate(id, {
          dateKey,
          mode: remoteMode,
          active: remoteActive,
        }),
      true
    );
  };

  const toggleHabitMissToday = (id: string) =>
    toggleHabitMissDate(id, toDateKey());

  const checkAllHabitsToday = () => {
    const todayKey = toDateKey();
    const rolling = getRolling7Days();
    const pending = stateRef.current.habits.filter(
      (h) => !(h.completedDates ?? []).includes(todayKey)
    ).length;
    if (pending === 0) return;

    notify(`Locked ${pending} remaining habits for today!`);
    setState((prev) => ({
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
    }));
    enqueueSync(() => entitiesApi.checkAllHabits(todayKey), true);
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
      id: `hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
      habits: [newHabit, ...prev.habits],
    }));
    notify(
      `Habit "${habit.title}" added (+${FIXED_HABIT_XP} XP) to ${
        derived.pillars[habit.pillar]?.label ?? 'your tracker'
      }`
    );
    enqueueSync(() => entitiesApi.createHabit(newHabit), true);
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
    enqueueSync(() =>
      entitiesApi.patchHabit(id, {
        title: patch.title,
        pillar: patch.pillar,
        targetDaysPerWeek: patch.targetDaysPerWeek,
        cue: patch.cue === undefined ? undefined : patch.cue || null,
      })
    );
  };

  const reorderHabits = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const list = [...stateRef.current.habits];
    const fromIdx = list.findIndex((h) => h.id === sourceId);
    const toIdx = list.findIndex((h) => h.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setState((prev) => ({ ...prev, habits: list }));
    enqueueSync(() => entitiesApi.reorderHabits(list.map((h) => h.id)));
  };

  const moveHabit = (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => {
    const next = [...stateRef.current.habits];
    if (visibleIds && visibleIds.length > 1) {
      const visIdx = visibleIds.indexOf(id);
      const swapVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
      if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= visibleIds.length) return;
      const aIdx = next.findIndex((h) => h.id === id);
      const bIdx = next.findIndex((h) => h.id === visibleIds[swapVisIdx]);
      if (aIdx < 0 || bIdx < 0) return;
      [next[aIdx], next[bIdx]] = [next[bIdx], next[aIdx]];
    } else {
      const idx = next.findIndex((h) => h.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= next.length) return;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    }
    setState((prev) => ({ ...prev, habits: next }));
    enqueueSync(() => entitiesApi.reorderHabits(next.map((h) => h.id)));
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteHabit(id), true);
  };

  // ---------- Workouts ----------

  const addWorkout = (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => {
    const xpEarned = getFixedWorkoutXp(workout.intensity);
    const created: WorkoutSession = {
      ...workout,
      id: `wo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      xpEarned,
    };
    setState((prev) => ({
      ...prev,
      workouts: [created, ...prev.workouts],
    }));
    notify(`+${xpEarned} XP • Workout "${workout.title}" logged!`);
    enqueueSync(() => entitiesApi.createWorkout(created), true);
  };

  const deleteWorkout = (id: string) => {
    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteWorkout(id), true);
  };

  // ---------- Goals ----------

  const toggleMilestone = (goalId: string, milestoneId: string) => {
    const target = stateRef.current.goals.find((g) => g.id === goalId);
    if (!target) return;
    const milestones = target.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const allDone = milestones.length > 0 && milestones.every((m) => m.done);
    if (allDone && target.status !== 'completed') {
      notify(`Goal Complete! +${target.xpReward} XP • ${target.title}`);
    }
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id !== goalId
          ? g
          : {
              ...g,
              milestones,
              status: allDone ? 'completed' : 'active',
            }
      ),
    }));
    enqueueSync(() => entitiesApi.patchGoal(goalId, { milestones }), true);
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
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
        .map((m, i) => ({
          id: `ms-${Date.now()}-${i}`,
          title: m.trim(),
          done: false,
        })),
    };
    setState((prev) => ({
      ...prev,
      goals: [created, ...prev.goals],
    }));
    notify(`Goal locked: "${goal.title}"`);
    enqueueSync(() => entitiesApi.createGoal(created), true);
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
    const existing = stateRef.current.goals.find((g) => g.id === goalId);
    if (!existing) return;

    const nextTitle =
      patch.title !== undefined && patch.title.trim()
        ? patch.title.trim()
        : existing.title;
    const nextDate =
      patch.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.targetDate)
        ? patch.targetDate
        : existing.targetDate;
    const nextMilestones =
      patch.milestones !== undefined
        ? patch.milestones
            .map((m, i) => ({
              id: m.id || `ms-${Date.now()}-${i}`,
              title: m.title.trim(),
              done: Boolean(m.done),
            }))
            .filter((m) => m.title.length > 0)
        : existing.milestones;
    const nextPillar = patch.pillar ?? existing.pillar;
    const allDone =
      nextMilestones.length > 0 && nextMilestones.every((m) => m.done);

    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id !== goalId
          ? g
          : {
              ...g,
              title: nextTitle,
              pillar: nextPillar,
              targetDate: nextDate,
              milestones: nextMilestones,
              status: allDone ? 'completed' : 'active',
            }
      ),
    }));
    notify('Goal updated');
    enqueueSync(
      () =>
        entitiesApi.patchGoal(goalId, {
          title: nextTitle,
          pillar: nextPillar,
          targetDate: nextDate,
          milestones: nextMilestones,
        }),
      true
    );
  };

  const deleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
    enqueueSync(() => entitiesApi.deleteGoal(goalId), true);
  };

  // ---------- Benchmarks ----------

  const updateBenchmark = (id: string, current: number, target?: number) => {
    const cleanCurrent = Math.max(0, current);
    const cleanTarget = target !== undefined ? Math.max(1, target) : undefined;
    setState((prev) => ({
      ...prev,
      benchmarks: prev.benchmarks.map((b) =>
        b.id === id
          ? {
              ...b,
              current: cleanCurrent,
              target: cleanTarget !== undefined ? cleanTarget : b.target,
            }
          : b
      ),
    }));
    enqueueSync(() =>
      entitiesApi.patchBenchmark(id, {
        current: cleanCurrent,
        target: cleanTarget,
      })
    );
  };

  const addBenchmark = (benchmark: Omit<SelfGapBenchmark, 'id'>) => {
    const created: SelfGapBenchmark = {
      ...benchmark,
      id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      benchmarks: [created, ...prev.benchmarks],
    }));
    notify(`Added gap target: "${benchmark.metric}"`);
    enqueueSync(() => entitiesApi.createBenchmark(created));
  };

  const deleteBenchmark = (id: string) => {
    setState((prev) => ({
      ...prev,
      benchmarks: prev.benchmarks.filter((b) => b.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteBenchmark(id));
  };

  // ---------- Todos ----------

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
    enqueueSync(() => entitiesApi.createTodo(created));
  };

  const toggleTodo = (id: string) => {
    const target = (stateRef.current.todos ?? []).find((t) => t.id === id);
    if (!target) return;
    const nextDone = !target.done;
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        t.id === id ? { ...t, done: nextDone } : t
      ),
    }));
    enqueueSync(() => entitiesApi.patchTodo(id, { done: nextDone }));
  };

  const updateTodo = (id: string, patch: Partial<Omit<TodoItem, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        t.id === id ? { ...t, ...patch } : t
      ),
    }));
    enqueueSync(() =>
      entitiesApi.patchTodo(id, {
        title: patch.title,
        horizon: patch.horizon,
        pillar: patch.pillar,
        priority: patch.priority,
        done: patch.done,
        dueDate: patch.dueDate === undefined ? undefined : patch.dueDate || null,
        scheduledTime:
          patch.scheduledTime === undefined ? undefined : patch.scheduledTime || null,
        notes: patch.notes === undefined ? undefined : patch.notes || null,
      })
    );
  };

  const reorderTodos = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const list = [...(stateRef.current.todos ?? [])];
    const fromIdx = list.findIndex((t) => t.id === sourceId);
    const toIdx = list.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setState((prev) => ({ ...prev, todos: list }));
    enqueueSync(() => entitiesApi.reorderTodos(list.map((t) => t.id)));
  };

  const moveTodo = (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => {
    const next = [...(stateRef.current.todos ?? [])];
    if (visibleIds && visibleIds.length > 1) {
      const visIdx = visibleIds.indexOf(id);
      const swapVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
      if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= visibleIds.length) return;
      const aIdx = next.findIndex((t) => t.id === id);
      const bIdx = next.findIndex((t) => t.id === visibleIds[swapVisIdx]);
      if (aIdx < 0 || bIdx < 0) return;
      [next[aIdx], next[bIdx]] = [next[bIdx], next[aIdx]];
    } else {
      const idx = next.findIndex((t) => t.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= next.length) return;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    }
    setState((prev) => ({ ...prev, todos: next }));
    enqueueSync(() => entitiesApi.reorderTodos(next.map((t) => t.id)));
  };

  const deleteTodo = (id: string) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).filter((t) => t.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteTodo(id));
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
    enqueueSync(() => entitiesApi.clearCompletedTodos({ horizon, dateKey }));
  };

  const carryForwardTodos = (fromDate: string, toDate: string) => {
    if (!fromDate || !toDate || fromDate === toDate) return;
    const movedCount = (stateRef.current.todos ?? []).filter(
      (t) => !t.done && t.dueDate === fromDate
    ).length;
    if (movedCount === 0) return;

    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        !t.done && t.dueDate === fromDate
          ? { ...t, horizon: 'daily' as const, dueDate: toDate }
          : t
      ),
    }));
    notify(
      `Moved ${movedCount} open task${movedCount === 1 ? '' : 's'} to ${toDate}`
    );
    enqueueSync(() => entitiesApi.carryForwardTodos(fromDate, toDate));
  };

  // ---------- Social & Settings ----------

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
      workspaceApi.nudge(friendId).catch(() => {});
    }
    notify(`Sent competitive nudge to ${friend.name}!`);
  };

  const updateSettings = (partial: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
    enqueueSync(() => entitiesApi.patchSettings(partial), Boolean(partial.displayName));
  };

  const updatePillarConfig = (id: LifePillar, patch: Partial<PillarConfig>) => {
    const cur = stateRef.current.settings.pillarConfigs;
    if (!cur[id]) return;
    const nextConfigs = {
      ...cur,
      [id]: { ...cur[id], ...patch },
    };
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, pillarConfigs: nextConfigs },
    }));
    enqueueSync(() => entitiesApi.patchSettings({ pillarConfigs: nextConfigs }));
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

    const nextActive = [...stateRef.current.settings.activePillars, id];
    const nextConfigs = {
      ...stateRef.current.settings.pillarConfigs,
      [id]: {
        label: cleanLabel,
        shortLabel,
        color: cfg.color || '#2081f9',
        description: cfg.description?.trim() || 'Custom life pillar.',
      },
    };

    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        activePillars: nextActive,
        pillarConfigs: nextConfigs,
      },
    }));
    notify(`Added pillar "${cleanLabel}"`);
    enqueueSync(() =>
      entitiesApi.patchSettings({
        activePillars: nextActive,
        pillarConfigs: nextConfigs,
      })
    );
  };

  const deletePillar = (id: LifePillar) => {
    const prev = stateRef.current;
    const keys = Object.keys(prev.settings.pillarConfigs);
    if (keys.length <= 1) return;
    const nextConfigs = { ...prev.settings.pillarConfigs };
    const removedLabel = nextConfigs[id]?.label ?? id;
    delete nextConfigs[id];
    const remainingKeys = Object.keys(nextConfigs);
    const fallback = remainingKeys[0];
    const nextActive = prev.settings.activePillars.filter((p) => p !== id);

    const nextState: ZeqonState = {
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

    setState(nextState);
    notify(`Deleted pillar "${removedLabel}"`);
    enqueueSync(() => workspaceApi.save(nextState), true);
  };

  const clearAllData = () => {
    const cleanFriends = getInitialState().friends;
    const nextState: ZeqonState = {
      ...stateRef.current,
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
    };
    setState(nextState);
    notify('All personal data cleared — starting fresh at 0 XP');
    enqueueSync(() => workspaceApi.save(nextState), true);
  };

  const resetProgressKeepHabits = () => {
    const todayKey = toDateKey();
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
    enqueueSync(() => workspaceApi.resetProgress(), true);
  };

  const resetDemoData = () => {
    const demo = getDemoState();
    setState(demo);
    notify('Sample demo data loaded');
    enqueueSync(() => workspaceApi.save(demo), true);
  };

  // ---------- Auth & Squad ----------

  const loginAccount = async (payload: { email: string; password: string }) => {
    const res = await authApi.login(payload);
    setAuthUser(res.user);
    setSquadInfo(res.squad);
    const ws = await queryClient.fetchQuery({
      queryKey: ['workspace'],
      queryFn: () => workspaceApi.load(),
      staleTime: 0,
    });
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
    authApi.logout().catch(() => {});
    queryClient.clear();
    setAuthUser(null);
    setSquadInfo(null);
    setLiveFriends(null);
    setSyncStatus('idle');
    setLastSyncedAt(null);
    setAuthThemeMode('system');
    setAuthMode('unauthenticated');
    notify('Signed out & session revoked');
  };

  const joinSquadByCode = async (inviteCode: string) => {
    const res = await workspaceApi.joinSquad(inviteCode);
    setSquadInfo(res.squad);
    setLiveFriends(res.friends);
    queryClient.invalidateQueries({ queryKey: ['squad'] }).catch(() => {});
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
    queryClient.invalidateQueries({ queryKey: ['squad'] }).catch(() => {});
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
    queryClient.invalidateQueries({ queryKey: ['squad'] }).catch(() => {});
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
      await mutationQueueRef.current.catch(() => {});
      const ws = await queryClient.fetchQuery({
        queryKey: ['workspace'],
        queryFn: () => workspaceApi.load(),
        staleTime: 0,
      });
      setSquadInfo(ws.squad);
      setState(hydrateWorkspaceState(ws.state));
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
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
