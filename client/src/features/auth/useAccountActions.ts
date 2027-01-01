import { useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { getMonthBounds, toDateKey, toMonthKey } from '../../../../shared/dateUtils';
import {
  getDemoState,
  getDeviceTheme,
  getInitialState,
} from '../../lib/seedData';
import {
  authApi,
  AuthUser,
  entitiesApi,
  setCsrfToken,
  SquadInfo,
  workspaceApi,
} from '../../lib/api';
import type {
  LifePillar,
  PillarConfig,
  SquadMember,
  UserSettings,
  ZeqonState,
} from '../../types/zeqon';
import { navigateSpa } from '../../app/routes';
import {
  ONBOARDING_DISMISSED_KEY,
  SETTINGS_STORAGE_KEY,
  WORKSPACE_STORAGE_KEY,
} from '../../lib/storageKeys';
import {
  clearOfflineMutations,
  setOfflineQueueUserId,
} from '../../lib/offlineQueue';
import { hydrateWorkspaceState } from '../../lib/hydrateWorkspace';

const EXTRA_USER_STORAGE_KEYS = [
  'zeqon_active_workout_draft_v1',
  'zeqon_weekly_plan_v1',
  'zeqon_exercise_prefs_v1',
  'zeqon_custom_yoga_flows_v1',
  'zeqon_focus_youtube_v1',
  'zeqon_focus_yt_presets_v1',
  'zeqon_state_v4',
] as const;

export function clearLocalUserData() {
  setCsrfToken(null);
  setOfflineQueueUserId(null);
  void clearOfflineMutations();
  try {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
    localStorage.removeItem(SETTINGS_STORAGE_KEY);
    localStorage.removeItem(ONBOARDING_DISMISSED_KEY);
    for (const k of EXTRA_USER_STORAGE_KEYS) {
      localStorage.removeItem(k);
    }
  } catch {
    // ignore storage restrictions
  }
}

export type AuthMode = 'loading' | 'authenticated' | 'unauthenticated';
export type AuthThemeMode = 'system' | 'light' | 'dark';
export type SyncStatus = 'idle' | 'saving' | 'synced' | 'error';

export function useAccountActions(deps: {
  queryClient: QueryClient;
  stateRef: MutableRefObject<ZeqonState>;
  setState: Dispatch<SetStateAction<ZeqonState>>;
  authMode: AuthMode;
  authThemeMode: AuthThemeMode;
  setAuthMode: Dispatch<SetStateAction<AuthMode>>;
  setAuthThemeMode: (mode: AuthThemeMode) => void;
  setAuthUser: Dispatch<SetStateAction<AuthUser | null>>;
  setSquadInfo: Dispatch<SetStateAction<SquadInfo | null>>;
  setLiveFriends: Dispatch<SetStateAction<SquadMember[] | null>>;
  setSyncStatus: Dispatch<SetStateAction<SyncStatus>>;
  setLastSyncedAt: Dispatch<SetStateAction<string | null>>;
  enqueueSync: (op: () => Promise<unknown>, refreshRankings?: boolean) => void;
  notify: (msg: string) => void;
  bumpSessionEpoch?: () => void;
  resetMutationQueue?: () => void;
}) {
  const {
    queryClient,
    stateRef,
    setState,
    authMode,
    authThemeMode,
    setAuthMode,
    setAuthThemeMode,
    setAuthUser,
    setSquadInfo,
    setLiveFriends,
    setSyncStatus,
    setLastSyncedAt,
    enqueueSync,
    notify,
    bumpSessionEpoch,
    resetMutationQueue,
  } = deps;

  return useMemo(() => {
  const nudgeFriend = (friendId: string) => {
    const friend = stateRef.current.friends.find((f) => f.id === friendId);
    if (!friend) return;
    if (authMode !== 'authenticated' || friendId.startsWith('friend-')) {
      setState((prev) => ({
        ...prev,
        nudgedFriendIds: prev.nudgedFriendIds.includes(friendId)
          ? prev.nudgedFriendIds
          : [...prev.nudgedFriendIds, friendId],
      }));
      notify(`Sent competitive nudge to ${friend.name}!`);
      return;
    }
    workspaceApi
      .nudge(friendId)
      .then(() => {
        setState((prev) => ({
          ...prev,
          nudgedFriendIds: prev.nudgedFriendIds.includes(friendId)
            ? prev.nudgedFriendIds
            : [...prev.nudgedFriendIds, friendId],
        }));
        notify(`Sent competitive nudge to ${friend.name}!`);
      })
      .catch((err) => {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not send nudge right now.';
        notify(msg);
      });
  };

  const updateSettings = (partial: Partial<UserSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
    enqueueSync(
      () => entitiesApi.patchSettings(partial),
      Boolean(partial.displayName)
    );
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
    const cleanLabel = cfg.label.trim().slice(0, 40);
    if (!cleanLabel) return;
    const baseSlug = (
      cleanLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'pillar'
    ).slice(0, 60);
    const id = `${baseSlug}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`.slice(0, 80);
    const shortLabel = (
      cfg.shortLabel?.trim() || cleanLabel.slice(0, 4)
    )
      .toUpperCase()
      .slice(0, 8);

    const nextActive = [...stateRef.current.settings.activePillars, id];
    const nextConfigs = {
      ...stateRef.current.settings.pillarConfigs,
      [id]: {
        label: cleanLabel,
        shortLabel,
        color: cfg.color || '#6de8e3',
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
    const rawActive = prev.settings.activePillars.filter((p) => p !== id);
    const nextActive = rawActive.length > 0 ? rawActive : [fallback];

    setState((prev) => ({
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
        activePillars: nextActive,
      },
    }));
    notify(`Deleted pillar "${removedLabel}"`);
    enqueueSync(
      () =>
        entitiesApi.deletePillar(id, {
          fallbackPillar: fallback,
          activePillars: nextActive,
          pillarConfigs: nextConfigs,
        }),
      true
    );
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
      calibrations: [],
      focusSessions: [],
      friends: cleanFriends,
      baseXp: 0,
      baseMonthlyXp: 0,
      baseWeeklyXp: 0,
      baseStreak: 0,
      nudgedFriendIds: [],
    }));
    queryClient.clear();
    void clearOfflineMutations();
    try {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      localStorage.removeItem(SETTINGS_STORAGE_KEY);
      localStorage.removeItem(ONBOARDING_DISMISSED_KEY);
      for (const k of EXTRA_USER_STORAGE_KEYS) {
        localStorage.removeItem(k);
      }
    } catch {
      // ignore storage restrictions
    }
    notify('All personal data cleared — starting fresh at 0 XP');
    enqueueSync(() => workspaceApi.clearAll(), true);
  };

  const resetProgressKeepHabits = () => {
    const todayKey = toDateKey();
    const curMonth = toMonthKey();
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        const bounds = getMonthBounds(h.monthKey || curMonth);
        const clampedCreated = todayKey < bounds.end ? todayKey : bounds.end;
        return {
          ...h,
          streak: 0,
          completedToday: false,
          floorToday: false,
          shieldToday: false,
          missedToday: false,
          completedDates: [],
          floorDates: [],
          shieldDates: [],
          missedDates: [],
          triggers: [],
          urgeSurfs: [],
          createdAt: clampedCreated,
          history7d: [false, false, false, false, false, false, false],
        };
      }),
      workouts: [],
      goals: [],
      benchmarks: [],
      calibrations: [],
      focusSessions: [],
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
    const raw = getDemoState();
    const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    // Assign unique per-load IDs so multiple users never collide on global PKs
    const demo: ZeqonState = {
      ...raw,
      habits: raw.habits.map((h, i) => ({
        ...h,
        id: `hab-${tag}-${i}`,
        lineageId: `hab-${tag}-${i}`,
      })),
      workouts: raw.workouts.map((w, i) => ({ ...w, id: `wo-${tag}-${i}` })),
      goals: raw.goals.map((g, i) => ({ ...g, id: `goal-${tag}-${i}` })),
      benchmarks: raw.benchmarks.map((b, i) => ({ ...b, id: `gap-${tag}-${i}` })),
      todos: (raw.todos ?? []).map((t, i) => ({ ...t, id: `todo-${tag}-${i}` })),
    };
    setState(demo);
    notify('Sample demo data loaded');
    enqueueSync(() => workspaceApi.loadDemo(demo, true), true);
  };

  const loginAccount = async (payload: { email: string; password: string }) => {
    bumpSessionEpoch?.();
    resetMutationQueue?.();
    queryClient.clear();
    const res = await authApi.login(payload);
    setOfflineQueueUserId(res.user.id);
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
    bumpSessionEpoch?.();
    resetMutationQueue?.();
    queryClient.clear();
    const res = await authApi.signup({ ...payload, theme: initialTheme });
    setOfflineQueueUserId(res.user.id);
    setAuthUser(res.user);
    setSquadInfo(res.squad);
    setLiveFriends(null);
    if (payload.inviteCode) {
      try {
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
      } catch {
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
        notify('Account created — could not load squad data yet, retry sync shortly.');
      }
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
    // Synchronously invalidate in-flight syncs & offline queue BEFORE awaiting logout
    bumpSessionEpoch?.();
    resetMutationQueue?.();
    setOfflineQueueUserId(null);
    setCsrfToken(null);
    void (async () => {
      let revokedOnServer = true;
      try {
        await authApi.logout();
      } catch {
        revokedOnServer = false;
      }
      await clearOfflineMutations();
      clearLocalUserData();
      queryClient.clear();
      setState(getInitialState());
      setAuthUser(null);
      setSquadInfo(null);
      setLiveFriends(null);
      setSyncStatus('idle');
      setLastSyncedAt(null);
      setAuthThemeMode('system');
      setAuthMode('unauthenticated');
      navigateSpa('/');
      notify(
        revokedOnServer
          ? 'Signed out & session revoked'
          : 'Signed out locally — server session revocation failed (check connection)'
      );
    })();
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

  const rotateSquadInvite = async () => {
    const res = await workspaceApi.rotateSquadInvite();
    setSquadInfo(res.squad);
    setLiveFriends(res.friends);
    queryClient.invalidateQueries({ queryKey: ['squad'] }).catch(() => {});
    notify(`New invite code generated: ${res.squad.inviteCode}`);
  };

  const deleteAccount = async (payload: {
    password: string;
    confirmation: 'DELETE';
  }) => {
    await authApi.deleteAccount(payload);
    clearLocalUserData();
    queryClient.clear();
    setState(getInitialState());
    setAuthUser(null);
    setSquadInfo(null);
    setLiveFriends(null);
    setSyncStatus('idle');
    setLastSyncedAt(null);
    setAuthThemeMode('system');
    setAuthMode('unauthenticated');
    navigateSpa('/');
    notify('Your account and all data have been permanently deleted');
  };

  return {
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
    deleteAccount,
    joinSquadByCode,
    createSquad,
    leaveSquad,
    rotateSquadInvite,
  };
  }, [
    queryClient,
    stateRef,
    setState,
    authMode,
    authThemeMode,
    setAuthMode,
    setAuthThemeMode,
    setAuthUser,
    setSquadInfo,
    setLiveFriends,
    setSyncStatus,
    setLastSyncedAt,
    enqueueSync,
    notify,
    bumpSessionEpoch,
    resetMutationQueue,
  ]);
}
