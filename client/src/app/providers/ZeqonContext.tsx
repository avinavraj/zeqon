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
} from '../../../../shared/constants';
import { ACHIEVEMENTS, getRankTitle } from '../../../../shared/scoring';
import {
  computeStreakFromDates,
  getRolling7Days,
  toDateKey,
} from '../../../../shared/dateUtils';
import { getDeviceTheme, getInitialState } from '../../lib/seedData';
import {
  clearLocalUserData,
  useAccountActions,
  type AuthMode,
  type AuthThemeMode,
  type SyncStatus,
} from '../../features/auth/useAccountActions';
import { useHabitActions } from '../../features/habits/useHabitActions';
import { usePlannerActions } from '../../features/todos/usePlannerActions';
import {
  authApi,
  AuthUser,
  entitiesApi,
  replayOfflineQueue,
  SquadInfo,
  workspaceApi,
} from '../../lib/api';
import { setOfflineQueueUserId } from '../../lib/offlineQueue';
import {
  AchievementDef,
  CorrelationInsight,
  DailyCalibration,
  DetectedGap,
  FocusSession,
  GoalMilestone,
  Habit,
  LifePillar,
  PillarConfig,
  PillarMeta,
  SelfGapBenchmark,
  SquadUser,
  TodoHorizon,
  TodoItem,
  UserSettings,
  WorkoutSession,
  ZeqonState,
} from '../../types/zeqon';
import {
  FIXED_HABIT_FLOOR_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
} from '../../../../shared/constants';
import {
  deriveZeqonMetrics,
  type PersonalBest,
} from '../../lib/deriveMetrics';
import {
  AUTH_THEME_STORAGE_KEY,
  LEGACY_GUEST_MODE_KEY,
  LEGACY_WORKSPACE_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '../../lib/storageKeys';
import { hydrateWorkspaceState } from '../../lib/hydrateWorkspace';

export type { AuthMode, AuthThemeMode, PersonalBest, SyncStatus };
export {
  ACHIEVEMENTS,
  FIXED_GOAL_XP,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
  getRankTitle,
  HABIT_MISS_MULTIPLIER,
};

export type RealtimeStatus = 'idle' | 'connecting' | 'live' | 'error';

interface ZeqonStatusValue {
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  realtimeStatus: RealtimeStatus;
  liveNudgeCount: number;
  toastMessage: string | null;
  dismissToast: () => void;
}

interface ZeqonDataValue {
  state: ZeqonState;
  authMode: AuthMode;
  authThemeMode: AuthThemeMode;
  authUser: AuthUser | null;
  squadInfo: SquadInfo | null;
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
  squadLeaderboard: SquadUser[];
  currentSquadUser: SquadUser;
  currentUserRank: number;
  detectedGaps: DetectedGap[];
  correlationInsights: CorrelationInsight[];
  streakShields: { earned: number; used: number; available: number };
  pillarScores: Record<LifePillar, number>;
  achievementStatuses: Array<{
    def: AchievementDef;
    unlocked: boolean;
    progress: number;
    max: number;
  }>;
}

interface ZeqonActionsValue {
  notify: (msg: string) => void;
  setAuthThemeMode: (mode: AuthThemeMode) => void;
  toggleHabitToday: (id: string) => void;
  toggleHabitDay: (id: string, dayIndex: number) => void;
  toggleHabitDate: (id: string, dateKey: string) => void;
  toggleHabitMissToday: (id: string) => void;
  toggleHabitMissDate: (id: string, dateKey: string) => void;
  toggleHabitFloorDate: (id: string, dateKey: string) => void;
  toggleHabitShieldDate: (id: string, dateKey: string) => void;
  logHabitTrigger: (id: string, mood: string, cueNote?: string) => void;
  logUrgeSurf: (id: string, durationSec?: number) => void;
  checkAllHabitsToday: (monthKey?: string) => void;
  copyHabitsFromMonth: (fromMonth: string, toMonth: string) => void;
  addHabit: (
    habit: Omit<
      Habit,
      'id' | 'xp' | 'streak' | 'completedToday' | 'completedDates' | 'history7d'
    > & { xp?: number }
  ) => void;
  updateHabit: (
    id: string,
    patch: Partial<
      Pick<
        Habit,
        | 'title'
        | 'pillar'
        | 'targetDaysPerWeek'
        | 'cue'
        | 'habitType'
        | 'floorVersion'
        | 'phase'
        | 'anchorHabitId'
        | 'goalId'
        | 'linkedWorkoutCategory'
      >
    >
  ) => void;
  reorderHabits: (sourceId: string, targetId: string) => void;
  moveHabit: (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => void;
  deleteHabit: (id: string) => void;
  addWorkout: (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => void;
  updateWorkout: (
    id: string,
    patch: Partial<Omit<WorkoutSession, 'id' | 'xpEarned'>>
  ) => void;
  deleteWorkout: (id: string) => void;
  toggleMilestone: (goalId: string, milestoneId: string) => void;
  addGoal: (goal: {
    title: string;
    pillar: LifePillar;
    targetDate: string;
    xpReward?: number;
    milestones: string[];
    monthKey?: string;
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
  copyBenchmarksFromMonth: (fromMonth: string, toMonth: string) => void;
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
  deleteAccount: (payload: {
    password: string;
    confirmation: 'DELETE';
  }) => Promise<void>;
  joinSquadByCode: (inviteCode: string) => Promise<void>;
  createSquad: (name: string) => Promise<void>;
  leaveSquad: () => Promise<void>;
  rotateSquadInvite: () => Promise<void>;
  refreshSquad: () => Promise<void>;
  syncNow: () => Promise<void>;
  saveCalibration: (payload: DailyCalibration) => void;
  recordFocusSession: (
    payload: Omit<FocusSession, 'id' | 'xpEarned' | 'completedAt'> & {
      markLinkedComplete?: boolean;
    }
  ) => void;
  setRealtimeStatus: (status: RealtimeStatus, nudgeCount: number) => void;
  setAvatarUrl: (avatarUrl: string | null) => void;
  getSessionEpoch: () => number;
}

type ZeqonContextValue = ZeqonDataValue & ZeqonActionsValue;

const ZeqonDataContext = createContext<ZeqonDataValue | null>(null);
const ZeqonActionsContext = createContext<ZeqonActionsValue | null>(null);
const ZeqonStatusContext = createContext<ZeqonStatusValue | null>(null);

let didCleanLegacyKeys = false;

export const ZeqonProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const queryClient = useQueryClient();

  const [state, setState] = useState<ZeqonState>(() => {
    const fresh = getInitialState();
    if (typeof window === 'undefined') return fresh;
    try {
      if (!didCleanLegacyKeys) {
        didCleanLegacyKeys = true;
        localStorage.removeItem(LEGACY_WORKSPACE_STORAGE_KEY);
        localStorage.removeItem(LEGACY_GUEST_MODE_KEY);
        localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      }
      const savedSettings = localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const mergedSettings: UserSettings = {
            ...fresh.settings,
            ...(parsed as Partial<UserSettings>),
          };
          return hydrateWorkspaceState({ settings: mergedSettings });
        }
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
  const [authThemeMode, setAuthThemeModeState] = useState<AuthThemeMode>(() => {
    if (typeof window === 'undefined') return 'system';
    try {
      const saved = localStorage.getItem(AUTH_THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    } catch {
      // ignore storage restrictions
    }
    return 'system';
  });

  const setAuthThemeMode = useCallback((mode: AuthThemeMode) => {
    setAuthThemeModeState(mode);
    try {
      localStorage.setItem(AUTH_THEME_STORAGE_KEY, mode);
    } catch {
      // ignore storage restrictions
    }
  }, []);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  useEffect(() => {
    setOfflineQueueUserId(authUser?.id ?? null);
  }, [authUser]);
  const [squadInfo, setSquadInfo] = useState<SquadInfo | null>(null);
  const [liveFriends, setLiveFriends] = useState<SquadUser[] | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatusState] =
    useState<RealtimeStatus>('idle');
  const [liveNudgeCount, setLiveNudgeCount] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const mutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingWritesRef = useRef(0);
  const sessionEpochRef = useRef(0);
  const settingsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const getSessionEpoch = useCallback(() => sessionEpochRef.current, []);
  const bumpSessionEpoch = useCallback(() => {
    sessionEpochRef.current += 1;
  }, []);
  const resetMutationQueue = useCallback(() => {
    mutationQueueRef.current = Promise.resolve();
    pendingWritesRef.current = 0;
  }, []);
  const drainMutationQueue = useCallback(async () => {
    await mutationQueueRef.current.catch(() => {});
  }, []);
  const cancelPendingSettingsPersist = useCallback(() => {
    if (settingsTimerRef.current !== null) {
      clearTimeout(settingsTimerRef.current);
      settingsTimerRef.current = null;
    }
  }, []);
  const seedSquadCache = useCallback(
    (ws: { squad: SquadInfo | null; state?: Partial<ZeqonState> }) => {
      if (Array.isArray(ws.state?.friends)) {
        queryClient.setQueryData(['squad'], {
          squad: ws.squad ?? null,
          friends: ws.state.friends,
        });
      }
    },
    [queryClient]
  );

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
    const epoch = sessionEpochRef.current;
    try {
      const res = await queryClient.fetchQuery({
        queryKey: ['squad'],
        queryFn: () => workspaceApi.squad(),
        staleTime: 5000,
      });
      if (sessionEpochRef.current !== epoch) return;
      setSquadInfo(res.squad);
      setLiveFriends(res.friends);
    } catch {
      // Ignore transient network errors when refreshing squad
    }
  }, [authMode, queryClient]);

  const { mutateAsync: executeRemoteOp } = useMutation({
    mutationFn: async (task: {
      op: () => Promise<unknown>;
      refreshRankings?: boolean;
      epoch: number;
    }) => {
      if (sessionEpochRef.current !== task.epoch) return;
      await task.op();
      if (sessionEpochRef.current !== task.epoch) return;
      if (task.refreshRankings) {
        await queryClient.invalidateQueries({ queryKey: ['squad'] });
        const sq = await workspaceApi.squad();
        if (sessionEpochRef.current !== task.epoch) return;
        setSquadInfo(sq.squad);
        setLiveFriends(sq.friends);
      }
    },
  });

  const enqueueSync = useCallback(
    (op: () => Promise<unknown>, refreshRankings = false) => {
      if (authMode !== 'authenticated') return;
      const epoch = sessionEpochRef.current;
      pendingWritesRef.current += 1;
      setSyncStatus('saving');

      const isTransientSyncError = (err: unknown): boolean => {
        if (!err || typeof err !== 'object') return false;
        const status = (err as { status?: unknown }).status;
        return status === 0 || (typeof status === 'number' && status >= 500);
      };

      const next = mutationQueueRef.current
        .catch(() => {})
        .then(async () => {
          if (sessionEpochRef.current !== epoch) return;
          let writeSucceeded = false;
          try {
            try {
              await executeRemoteOp({ op, refreshRankings, epoch });
            } catch (firstErr) {
              if (sessionEpochRef.current !== epoch) return;
              if (!isTransientSyncError(firstErr)) throw firstErr;
              await new Promise((r) => setTimeout(r, 1500));
              if (sessionEpochRef.current !== epoch) return;
              await executeRemoteOp({ op, refreshRankings, epoch });
            }
            if (sessionEpochRef.current === epoch) {
              writeSucceeded = true;
              setLastSyncedAt(new Date().toISOString());
            }
          } catch (err) {
            if (sessionEpochRef.current !== epoch) return;
            setSyncStatus('error');
            const detail =
              err instanceof Error && err.message
                ? ` (${err.message})`
                : '';
            notify(
              `Sync failed${detail} — tap Sync Now in Settings to reload latest data`
            );
          } finally {
            if (sessionEpochRef.current === epoch) {
              pendingWritesRef.current = Math.max(0, pendingWritesRef.current - 1);
              if (pendingWritesRef.current === 0) {
                setSyncStatus(writeSucceeded ? 'synced' : 'error');
              }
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
    if (authMode !== 'authenticated') {
      cancelPendingSettingsPersist();
      return;
    }
    cancelPendingSettingsPersist();
    const timer = setTimeout(() => {
      settingsTimerRef.current = null;
      try {
        localStorage.setItem(
          SETTINGS_STORAGE_KEY,
          JSON.stringify(state.settings)
        );
      } catch {
        // ignore quota errors
      }
    }, 220);
    settingsTimerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (settingsTimerRef.current === timer) {
        settingsTimerRef.current = null;
      }
    };
  }, [state.settings, authMode, cancelPendingSettingsPersist]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;
    const epoch = sessionEpochRef.current;
    (async () => {
      try {
        const me = await authApi.me();
        if (!active || sessionEpochRef.current !== epoch) return;
        const ws = await queryClient.fetchQuery({
          queryKey: ['workspace'],
          queryFn: () => workspaceApi.load(),
          staleTime: 0,
        });
        if (!active || sessionEpochRef.current !== epoch) return;
        setAuthUser(me.user);
        setSquadInfo(ws.squad ?? me.squad);
        seedSquadCache(ws);
        setLiveFriends(null);
        setState(hydrateWorkspaceState(ws.state));
        setAuthMode('authenticated');
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        if (!active || sessionEpochRef.current !== epoch) return;
        const status =
          err && typeof err === 'object' && 'status' in err
            ? Number((err as { status: number }).status)
            : 0;
        if (status === 401 || status === 403) {
          cancelPendingSettingsPersist();
          clearLocalUserData();
        }
        setState(getInitialState());
        setAuthUser(null);
        setSquadInfo(null);
        setLiveFriends(null);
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
  }, [queryClient, notify, seedSquadCache, cancelPendingSettingsPersist]);

  useEffect(() => {
    if (typeof window === 'undefined' || authMode !== 'authenticated') return;
    const epoch = sessionEpochRef.current;
    const flush = async () => {
      if (sessionEpochRef.current !== epoch) return;
      try {
        const res = await replayOfflineQueue();
        if (sessionEpochRef.current !== epoch) return;

        if (res.dropped > 0 || res.flushed > 0) {
          notify(
            res.dropped > 0
              ? res.flushed > 0
                ? `Synced ${res.flushed} offline ${
                    res.flushed === 1 ? 'change' : 'changes'
                  } (${res.dropped} rejected — reloading workspace)`
                : `${res.dropped} offline ${
                    res.dropped === 1 ? 'change was' : 'changes were'
                  } rejected — reloading workspace`
              : `Synced ${res.flushed} offline ${
                  res.flushed === 1 ? 'change' : 'changes'
                }`
          );
          try {
            const ws = await queryClient.fetchQuery({
              queryKey: ['workspace'],
              queryFn: () => workspaceApi.load(),
              staleTime: 0,
            });
            if (sessionEpochRef.current !== epoch) return;
            setSquadInfo(ws.squad);
            setLiveFriends(null);
            setState(hydrateWorkspaceState(ws.state));
            setLastSyncedAt(new Date().toISOString());
            if (Array.isArray(ws.state?.friends)) {
              seedSquadCache(ws);
            } else {
              void refreshSquad();
            }
          } catch {
            if (sessionEpochRef.current !== epoch) return;
            setSyncStatus('error');
            void refreshSquad();
          }
        }
      } catch {
        // ignore flush failure while offline
      }
    };
    void flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [authMode, notify, queryClient, refreshSquad, seedSquadCache]);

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

  const prevUnlockedRef = useRef<Set<string> | null>(null);
  const prevUnlockedUserRef = useRef<string | null>(null);
  useEffect(() => {
    // Only track trophy unlocks while authenticated with the same user (prevents false toast on login/load)
    if (authMode !== 'authenticated' || !authUser?.id) {
      prevUnlockedRef.current = null;
      prevUnlockedUserRef.current = null;
      return;
    }
    const unlockedNow = new Set(
      derived.achievementStatuses.filter((a) => a.unlocked).map((a) => a.def.id)
    );
    if (
      prevUnlockedRef.current === null ||
      prevUnlockedUserRef.current !== authUser.id
    ) {
      prevUnlockedRef.current = unlockedNow;
      prevUnlockedUserRef.current = authUser.id;
      return;
    }
    const newlyUnlocked = derived.achievementStatuses.filter(
      (a) => a.unlocked && !prevUnlockedRef.current?.has(a.def.id)
    );
    prevUnlockedRef.current = unlockedNow;
    if (newlyUnlocked.length === 1) {
      const only = newlyUnlocked[0];
      notify(
        `Trophy Unlocked: ${only.def.title} (+${only.def.xpBonus} XP)`
      );
    } else if (newlyUnlocked.length > 1) {
      const bonusSum = newlyUnlocked.reduce((s, a) => s + a.def.xpBonus, 0);
      notify(
        `${newlyUnlocked.length} Trophies Unlocked (+${bonusSum} XP) — including ${newlyUnlocked[0].def.title}`
      );
    }
  }, [authMode, authUser?.id, derived.achievementStatuses, notify]);

  const pillarsRef = useRef(derived.pillars);
  pillarsRef.current = derived.pillars;

  const habitActions = useHabitActions({
    stateRef,
    setState,
    enqueueSync,
    notify,
    pillarsRef,
  });

  const plannerActions = usePlannerActions({
    stateRef,
    setState,
    enqueueSync,
    notify,
  });

  const accountActions = useAccountActions({
    queryClient,
    stateRef,
    setState,
    authMode,
    authThemeMode,
    authUserId: authUser?.id ?? null,
    setAuthMode,
    setAuthThemeMode,
    setAuthUser,
    setSquadInfo,
    setLiveFriends,
    setSyncStatus,
    setLastSyncedAt,
    enqueueSync,
    notify,
    getSessionEpoch,
    bumpSessionEpoch,
    resetMutationQueue,
    drainMutationQueue,
    cancelPendingSettingsPersist,
  });

  const syncNow = useCallback(async () => {
    if (authMode !== 'authenticated') return;
    const epoch = sessionEpochRef.current;
    setSyncStatus('saving');
    try {
      await mutationQueueRef.current.catch(() => {});
      if (sessionEpochRef.current !== epoch) return;
      const ws = await queryClient.fetchQuery({
        queryKey: ['workspace'],
        queryFn: () => workspaceApi.load(),
        staleTime: 0,
      });
      if (sessionEpochRef.current !== epoch) return;
      setSquadInfo(ws.squad);
      setLiveFriends(null);
      setState(hydrateWorkspaceState(ws.state));

      if (Array.isArray(ws.state?.friends)) {
        seedSquadCache(ws);
      } else {
        const sq = await queryClient
          .fetchQuery({
            queryKey: ['squad'],
            queryFn: () => workspaceApi.squad(),
            staleTime: 0,
          })
          .catch(() => null);
        if (sessionEpochRef.current !== epoch) return;
        if (sq) {
          setSquadInfo(sq.squad);
          setLiveFriends(sq.friends);
        }
      }

      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
      notify('Workspace synced');
    } catch {
      if (sessionEpochRef.current !== epoch) return;
      setSyncStatus('error');
      notify('Sync failed — check your connection');
    }
  }, [authMode, queryClient, notify, seedSquadCache]);

  const saveCalibration = useCallback(
    (payload: DailyCalibration) => {
      // Strip explicit nulls only in local React state while forwarding them to the server so cleared fields persist
      const normalizeLocal = (
        base: DailyCalibration | undefined,
        patch: DailyCalibration
      ): DailyCalibration => {
        const merged: Record<string, unknown> = { ...(base ?? {}), updatedAt: new Date().toISOString() };
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) continue;
          if (v === null) delete merged[k];
          else merged[k] = v;
        }
        return merged as unknown as DailyCalibration;
      };
      setState((prev) => {
        const list = prev.calibrations ?? [];
        const idx = list.findIndex((c) => c.dateKey === payload.dateKey);
        const merged = normalizeLocal(idx >= 0 ? list[idx] : undefined, payload);
        const next =
          idx >= 0
            ? list.map((c, i) => (i === idx ? merged : c))
            : [merged, ...list];
        return { ...prev, calibrations: next };
      });
      notify('Daily calibration saved');
      enqueueSync(() => entitiesApi.upsertCalibration(payload));
    },
    [enqueueSync, notify]
  );

  const recordFocusSession = useCallback(
    (
      payload: Omit<FocusSession, 'id' | 'xpEarned' | 'completedAt'> & {
        markLinkedComplete?: boolean;
      }
    ) => {
      const id = `foc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const xpEarned = getFixedFocusXp(payload.durationMin);
      const session: FocusSession = {
        id,
        title: payload.title,
        mode: payload.mode,
        durationMin: payload.durationMin,
        linkedTodoId: payload.linkedTodoId,
        linkedHabitId: payload.linkedHabitId,
        pillar: payload.pillar,
        dateKey: payload.dateKey,
        xpEarned,
        completedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        focusSessions: [session, ...(prev.focusSessions ?? [])],
        todos:
          payload.markLinkedComplete && payload.linkedTodoId
            ? (prev.todos ?? []).map((t) =>
                t.id === payload.linkedTodoId ? { ...t, done: true } : t
              )
            : prev.todos,
        habits:
          payload.markLinkedComplete && payload.linkedHabitId
            ? prev.habits.map((h) => {
                if (h.id !== payload.linkedHabitId) return h;
                const todayKey = toDateKey();
                const rolling = getRolling7Days();
                const prevDates = h.completedDates ?? [];
                const nextDates = prevDates.includes(payload.dateKey)
                  ? prevDates
                  : [...prevDates, payload.dateKey].sort();
                const nextFloors = (h.floorDates ?? []).filter((d) => d !== payload.dateKey);
                const nextShields = (h.shieldDates ?? []).filter((d) => d !== payload.dateKey);
                const nextMissed = (h.missedDates ?? []).filter((d) => d !== payload.dateKey);
                const protectedSet = new Set([...nextDates, ...nextFloors, ...nextShields]);
                return {
                  ...h,
                  completedDates: nextDates,
                  floorDates: nextFloors,
                  shieldDates: nextShields,
                  missedDates: nextMissed,
                  completedToday: nextDates.includes(todayKey),
                  floorToday: nextFloors.includes(todayKey),
                  shieldToday: nextShields.includes(todayKey),
                  missedToday: nextMissed.includes(todayKey),
                  history7d: rolling.map((d) => protectedSet.has(d.key)),
                  streak: computeStreakFromDates(Array.from(protectedSet)),
                };
              })
            : prev.habits,
      }));
      notify(`+${xpEarned} XP • Focus block complete ("${payload.title}")`);
      enqueueSync(
        () =>
          entitiesApi.createFocusSession({
            id,
            title: payload.title,
            mode: payload.mode,
            durationMin: payload.durationMin,
            linkedTodoId: payload.linkedTodoId,
            linkedHabitId: payload.linkedHabitId,
            pillar: payload.pillar,
            dateKey: payload.dateKey,
            markLinkedComplete: payload.markLinkedComplete,
          }),
        true
      );
    },
    [enqueueSync, notify]
  );

  const statusValue = useMemo<ZeqonStatusValue>(
    () => ({
      syncStatus,
      lastSyncedAt,
      realtimeStatus,
      liveNudgeCount,
      toastMessage,
      dismissToast,
    }),
    [
      syncStatus,
      lastSyncedAt,
      realtimeStatus,
      liveNudgeCount,
      toastMessage,
      dismissToast,
    ]
  );

  const dataValue = useMemo<ZeqonDataValue>(
    () => ({
      state,
      authMode,
      authThemeMode,
      authUser,
      squadInfo,
      ...derived,
    }),
    [state, authMode, authThemeMode, authUser, squadInfo, derived]
  );

  const actionsValue = useMemo<ZeqonActionsValue>(
    () => ({
      notify,
      setAuthThemeMode,
      ...habitActions,
      ...plannerActions,
      ...accountActions,
      refreshSquad,
      syncNow,
      saveCalibration,
      recordFocusSession,
      setRealtimeStatus,
      setAvatarUrl,
      getSessionEpoch,
    }),
    [
      notify,
      setAuthThemeMode,
      habitActions,
      plannerActions,
      accountActions,
      refreshSquad,
      syncNow,
      saveCalibration,
      recordFocusSession,
      setRealtimeStatus,
      setAvatarUrl,
      getSessionEpoch,
    ]
  );

  return (
    <ZeqonDataContext.Provider value={dataValue}>
      <ZeqonActionsContext.Provider value={actionsValue}>
        <ZeqonStatusContext.Provider value={statusValue}>
          {children}
        </ZeqonStatusContext.Provider>
      </ZeqonActionsContext.Provider>
    </ZeqonDataContext.Provider>
  );
};

export function useZeqonData(): ZeqonDataValue {
  const ctx = useContext(ZeqonDataContext);
  if (!ctx) throw new Error('useZeqonData must be used inside ZeqonProvider');
  return ctx;
}

export function useZeqonActions(): ZeqonActionsValue {
  const ctx = useContext(ZeqonActionsContext);
  if (!ctx) {
    throw new Error('useZeqonActions must be used inside ZeqonProvider');
  }
  return ctx;
}

export function useZeqon(): ZeqonContextValue {
  const data = useZeqonData();
  const actions = useZeqonActions();
  return useMemo(() => ({ ...data, ...actions }), [data, actions]);
}

export function useZeqonStatus(): ZeqonStatusValue {
  const ctx = useContext(ZeqonStatusContext);
  if (!ctx) throw new Error('useZeqonStatus must be used inside ZeqonProvider');
  return ctx;
}
