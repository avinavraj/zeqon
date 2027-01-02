/// <reference types="vite/client" />

import type { SealedLiveQuery } from '@neon/realtime/client';
import type {
  DailyCalibration,
  FocusSession,
  GoalMilestone,
  Habit,
  HabitType,
  PillarConfig,
  RoutinePhase,
  SelfGapBenchmark,
  SocialLink,
  SquadActivityItem,
  SquadUser,
  SquadQuest,
  TodoHorizon,
  TodoItem,
  UserSettings,
  WorkoutSession,
  WorkoutTemplate,
  ZeqonState,
} from '../types/zeqon';
import {
  enqueueOfflineMutation,
  flushOfflineMutations,
  isQueueableMutation,
} from './offlineQueue';

export interface PublicDailyActivity {
  dateKey: string;
  habitCount: number;
  workoutCount: number;
  xp: number;
}

export interface PublicProfileResponse {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  bio: string;
  socialLinks: SocialLink[];
  squadName: string | null;
  joinedAt: string;
  isCurrentUser: boolean;
  totalXp: number;
  monthlyXp: number;
  weeklyXp: number;
  streakDays: number;
  habitRatePct: number;
  pillarScores: Record<string, number>;
  dailyActivity: PublicDailyActivity[];
  unlockedTrophies: Array<{
    id: string;
    title: string;
    description: string;
    rarity: 'Common' | 'Rare' | 'Epic' | 'Apex';
    category: string;
    xpBonus: number;
  }>;
  totalTrophyCount: number;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  handle: string;
  avatarUrl?: string | null;
}

export interface SquadInfo {
  id: string;
  name: string;
  inviteCode: string;
}

export interface AuthResponse {
  csrfToken: string;
  user: AuthUser;
  squad: SquadInfo | null;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  database: {
    configured: boolean;
    connected: boolean;
  };
  timestamp: string;
}

export interface LiveNudgeRow {
  id: string;
  from_user_id: string;
  to_user_id: string;
  created_at: string;
}

export interface LiveHabitRow {
  id: string;
  title: string;
  pillar: string;
  xp: number;
  target_days_per_week: number;
}

export interface WorkspaceResponse {
  squad: SquadInfo | null;
  state: ZeqonState;
}

function getApiBase(): string {
  const raw =
    typeof import.meta !== 'undefined' &&
      import.meta.env &&
      typeof import.meta.env.VITE_API_URL === 'string'
      ? import.meta.env.VITE_API_URL.trim()
      : '';
  return raw.replace(/\/+$/, '');
}

let memoryCsrfToken: string | null = null;

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'zeqon_csrf') {
      const raw = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function setCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const REQUEST_TIMEOUT_MS = 15000;
let inflightCsrfRefresh: Promise<string | null> | null = null;

function isCsrfRejection(status: number, message: string): boolean {
  return status === 403 && message.toLowerCase().includes('csrf token');
}

function refreshCsrfToken(): Promise<string | null> {
  if (!inflightCsrfRefresh) {
    inflightCsrfRefresh = request<{ csrfToken?: string }>(
      '/api/auth/me',
      { method: 'GET' },
      true,
      true
    )
      .then((res) => {
        const token = res?.csrfToken ?? null;
        if (token) setCsrfToken(token);
        return token;
      })
      .finally(() => {
        inflightCsrfRefresh = null;
      });
  }
  return inflightCsrfRefresh;
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
  } = {},
  retried = false,
  skipOfflineEnqueue = false
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (isMutation) {
    const csrf = memoryCsrfToken || readCsrfCookie();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  let res: Response;
  try {
    if (
      isMutation &&
      typeof navigator !== 'undefined' &&
      navigator.onLine === false &&
      isQueueableMutation(path, method) &&
      !retried &&
      !skipOfflineEnqueue
    ) {
      const queued = await enqueueOfflineMutation({
        path,
        method,
        body: options.body,
      });
      if (queued) {
        return { ok: true, queuedOffline: true } as T;
      }
      throw new ApiError('Offline storage unavailable — change not saved.', 0);
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort('TimeoutError'), REQUEST_TIMEOUT_MS);
    try {
      res = await fetch(`${getApiBase()}${path}`, {
        method,
        headers,
        credentials: 'include',
        signal: controller.signal,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const errName = (err as { name?: string } | null)?.name;
    const isTimeoutOrAbort = errName === 'TimeoutError' || errName === 'AbortError';
    if (isTimeoutOrAbort) {
      // Do NOT enqueue offline on timeout: the server may already have committed the write
      throw new ApiError('Request timed out. Please try again.', 0);
    }
    if (
      isMutation &&
      isQueueableMutation(path, method) &&
      !retried &&
      !skipOfflineEnqueue
    ) {
      const queued = await enqueueOfflineMutation({
        path,
        method,
        body: options.body,
      });
      if (queued) {
        return { ok: true, queuedOffline: true } as T;
      }
    }
    throw new ApiError('Unable to reach Zeqon API server.', 0);
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errMsg =
      data &&
        typeof data === 'object' &&
        'error' in data &&
        typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;

    if (
      isCsrfRejection(res.status, errMsg) &&
      isMutation &&
      path !== '/api/auth/me' &&
      !retried
    ) {
      try {
        const refreshedToken = await refreshCsrfToken();
        if (refreshedToken) {
          return request<T>(path, options, true, skipOfflineEnqueue);
        }
      } catch (refreshErr) {
        // Propagate 401 so expired sessions cleanly log out instead of surfacing a confusing CSRF 403
        if (refreshErr instanceof ApiError && refreshErr.status === 401) {
          throw refreshErr;
        }
        // Fall through to throw the original 403 error
      }
    }

    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}

export const authApi = {
  health: () => request<HealthResponse>('/api/health'),
  signup: async (payload: {
    email: string;
    password: string;
    displayName: string;
    handle?: string;
    inviteCode?: string;
    squadName?: string;
    theme?: 'light' | 'dark';
  }) => {
    const res = await request<AuthResponse>(
      '/api/auth/signup',
      {
        method: 'POST',
        body: payload,
      },
      false,
      true
    );
    setCsrfToken(res.csrfToken);
    return res;
  },
  login: async (payload: { email: string; password: string }) => {
    const res = await request<AuthResponse>(
      '/api/auth/login',
      {
        method: 'POST',
        body: payload,
      },
      false,
      true
    );
    setCsrfToken(res.csrfToken);
    return res;
  },
  logout: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, false, true);
    } finally {
      setCsrfToken(null);
    }
  },
  logoutAll: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout-all', { method: 'POST' }, false, true);
    } finally {
      setCsrfToken(null);
    }
  },
  deleteAccount: async (payload: { password: string; confirmation: 'DELETE' }) => {
    await request<{ ok: boolean }>(
      '/api/auth/account',
      {
        method: 'DELETE',
        body: payload,
      },
      false,
      true
    );
    setCsrfToken(null);
  },
  me: async () => {
    const res = await request<{
      csrfToken: string;
      user: AuthUser;
      squad: SquadInfo | null;
    }>('/api/auth/me');
    if (res.csrfToken) setCsrfToken(res.csrfToken);
    return res;
  },
};

export const workspaceApi = {
  load: () => request<WorkspaceResponse>('/api/workspace'),
  squad: () =>
    request<{ squad: SquadInfo | null; friends: SquadUser[] }>('/api/squad'),
  clearAll: () =>
    request<{ ok: boolean }>(
      '/api/workspace/clear',
      {
        method: 'POST',
      },
      false,
      true
    ),
  loadDemo: (state: ZeqonState, confirmOverwrite = false) =>
    request<{ ok: boolean; syncedAt: string }>(
      '/api/workspace/demo',
      {
        method: 'POST',
        body: {
          confirmOverwrite,
          state: {
            habits: state.habits.map((h) => ({
              id: h.id,
              title: h.title,
              pillar: h.pillar,
              xp: h.xp,
              targetDaysPerWeek: h.targetDaysPerWeek,
              ...(h.cue !== undefined ? { cue: h.cue } : {}),
              ...(h.habitType ? { habitType: h.habitType } : {}),
              ...(h.floorVersion !== undefined ? { floorVersion: h.floorVersion } : {}),
              ...(h.phase ? { phase: h.phase } : {}),
              ...(h.anchorHabitId ? { anchorHabitId: h.anchorHabitId } : {}),
              ...(h.goalId ? { goalId: h.goalId } : {}),
              ...(h.linkedWorkoutCategory ? { linkedWorkoutCategory: h.linkedWorkoutCategory } : {}),
              completedDates: h.completedDates ?? [],
              missedDates: h.missedDates ?? [],
              floorDates: h.floorDates ?? [],
              shieldDates: h.shieldDates ?? [],
              ...(h.createdAt ? { createdAt: h.createdAt } : {}),
              ...(h.monthKey ? { monthKey: h.monthKey } : {}),
              ...(h.lineageId ? { lineageId: h.lineageId } : {}),
            })),
            workouts: state.workouts.map((w) => ({
              id: w.id,
              title: w.title,
              category: w.category,
              pillar: w.pillar,
              dateISO: w.dateISO,
              durationMin: w.durationMin,
              intensity: w.intensity,
              exercises: w.exercises,
              ...(w.notes !== undefined ? { notes: w.notes } : {}),
            })),
            goals: state.goals.map((g) => ({
              id: g.id,
              title: g.title,
              pillar: g.pillar,
              targetDate: g.targetDate,
              xpReward: g.xpReward,
              milestones: g.milestones,
              status: g.status,
              ...(g.monthKey ? { monthKey: g.monthKey } : {}),
            })),
            benchmarks: state.benchmarks,
            todos: state.todos,
            settings: state.settings,
          },
        },
      },
      false,
      true
    ),
  resetProgress: () =>
    request<{ ok: boolean }>(
      '/api/workspace/reset-progress',
      {
        method: 'POST',
      },
      false,
      true
    ),
  joinSquad: (inviteCode: string) =>
    request<{ squad: SquadInfo; friends: SquadUser[] }>(
      '/api/squad/join',
      {
        method: 'POST',
        body: { inviteCode },
      },
      false,
      true
    ),

  createSquad: (name: string) =>
    request<{ squad: SquadInfo; friends: SquadUser[] }>(
      '/api/squad/create',
      {
        method: 'POST',
        body: { name },
      },
      false,
      true
    ),
  leaveSquad: () =>
    request<{ squad: SquadInfo | null; friends: SquadUser[] }>(
      '/api/squad/leave',
      {
        method: 'POST',
      },
      false,
      true
    ),
  rotateSquadInvite: () =>
    request<{ squad: SquadInfo; friends: SquadUser[] }>(
      '/api/squad/rotate-invite',
      {
        method: 'POST',
      },
      false,
      true
    ),
  leaderboardAll: () =>
    request<{ members: SquadUser[] }>('/api/leaderboard/all'),
  nudge: (toUserId: string) =>
    request<{ ok: boolean; id?: string; txid?: string }>('/api/squad/nudge', {
      method: 'POST',
      body: { toUserId },
    }),
  squadQuests: () =>
    request<{ quests: SquadQuest[]; activity: SquadActivityItem[] }>(
      '/api/squad/quests'
    ),
  createSquadQuest: (payload: {
    id: string;
    title: string;
    metricType: SquadQuest['metricType'];
    targetValue: number;
  }) =>
    request<{ quests: SquadQuest[]; activity: SquadActivityItem[] }>(
      '/api/squad/quests',
      { method: 'POST', body: payload }
    ),
  deleteSquadQuest: (id: string) =>
    request<{ ok: boolean }>(
      `/api/squad/quests/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      },
      false,
      true
    ),
  listBackups: () =>
    request<{
      backups: Array<{
        id: string;
        reason: string;
        schemaVersion: number;
        summary: {
          habits: number;
          workouts: number;
          workoutTemplates?: number;
          goals: number;
          benchmarks: number;
          todos: number;
          calibrations: number;
          focusSessions: number;
          byteSize: number;
        };
        createdAt: string;
      }>;
    }>('/api/workspace/backups'),
  createBackup: () =>
    request<{
      ok: boolean;
      backup: {
        id: string;
        reason: string;
        schemaVersion: number;
        summary: {
          habits: number;
          workouts: number;
          workoutTemplates?: number;
          goals: number;
          benchmarks: number;
          todos: number;
          calibrations: number;
          focusSessions: number;
          byteSize: number;
        };
        createdAt: string;
      };
    }>('/api/workspace/backups', { method: 'POST' }, false, true),
  getBackup: (id: string) =>
    request<{ metadata: { id: string; createdAt: string }; payload: unknown }>(
      `/api/workspace/backups/${encodeURIComponent(id)}`
    ),
  restoreBackup: (id: string) =>
    request<{ ok: boolean; restoredAt: string }>(
      `/api/workspace/backups/${encodeURIComponent(id)}/restore`,
      { method: 'POST' },
      false,
      true
    ),
};

export const entitiesApi = {
  createTodo: (todo: TodoItem) =>
    request<{ ok: boolean; id: string }>('/api/todos', {
      method: 'POST',
      body: todo,
    }),
  patchTodo: (
    id: string,
    patch: Partial<{
      title: string;
      horizon: TodoHorizon;
      pillar: string;
      priority: TodoItem['priority'];
      done: boolean;
      dueDate: string | null;
      scheduledTime: string | null;
      notes: string | null;
      monthKey: string | null;
      goalId: string | null;
    }>
  ) =>
    request<{ ok: boolean }>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  deleteTodo: (id: string) =>
    request<{ ok: boolean }>(`/api/todos/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  reorderTodos: (orderedIds: string[]) =>
    request<{ ok: boolean }>('/api/todos/reorder', {
      method: 'POST',
      body: { orderedIds },
    }),
  carryForwardTodos: (fromDate: string, toDate: string) =>
    request<{ ok: boolean; movedCount: number }>('/api/todos/carry-forward', {
      method: 'POST',
      body: { fromDate, toDate },
    }),
  clearCompletedTodos: (opts: { horizon?: TodoHorizon; dateKey?: string }) =>
    request<{ ok: boolean; deletedCount: number }>('/api/todos/clear-completed', {
      method: 'POST',
      body: opts,
    }),

  createHabit: (habit: Omit<Habit, 'xp'>) =>
    request<{ ok: boolean; id: string }>('/api/habits', {
      method: 'POST',
      body: {
        id: habit.id,
        title: habit.title,
        pillar: habit.pillar,
        targetDaysPerWeek: habit.targetDaysPerWeek,
        ...(habit.cue !== undefined ? { cue: habit.cue } : {}),
        ...(habit.habitType ? { habitType: habit.habitType } : {}),
        ...(habit.floorVersion !== undefined ? { floorVersion: habit.floorVersion } : {}),
        ...(habit.phase ? { phase: habit.phase } : {}),
        ...(habit.anchorHabitId ? { anchorHabitId: habit.anchorHabitId } : {}),
        ...(habit.goalId ? { goalId: habit.goalId } : {}),
        ...(habit.linkedWorkoutCategory
          ? { linkedWorkoutCategory: habit.linkedWorkoutCategory }
          : {}),
        completedDates: habit.completedDates ?? [],
        missedDates: habit.missedDates ?? [],
        floorDates: habit.floorDates ?? [],
        shieldDates: habit.shieldDates ?? [],
        ...(habit.createdAt ? { createdAt: habit.createdAt } : {}),
        ...(habit.monthKey ? { monthKey: habit.monthKey } : {}),
        ...(habit.lineageId ? { lineageId: habit.lineageId } : {}),
      },
    }),
  patchHabit: (
    id: string,
    patch: Partial<{
      title: string;
      pillar: string;
      targetDaysPerWeek: number;
      cue: string | null;
      habitType: HabitType;
      floorVersion: string | null;
      phase: RoutinePhase;
      anchorHabitId: string | null;
      goalId: string | null;
      linkedWorkoutCategory: 'calisthenics' | 'yoga' | null;
    }>
  ) =>
    request<{ ok: boolean }>(`/api/habits/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  deleteHabit: (id: string) =>
    request<{ ok: boolean }>(`/api/habits/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  toggleHabitDate: (
    id: string,
    payload: { dateKey: string; mode: 'complete' | 'miss' | 'floor' | 'shield'; active: boolean }
  ) =>
    request<{ ok: boolean }>(
      `/api/habits/${encodeURIComponent(id)}/toggle-date`,
      {
        method: 'POST',
        body: payload,
      }
    ),
  logHabitTrigger: (
    id: string,
    payload: { id: string; dateKey: string; mood: string; cueNote?: string }
  ) =>
    request<{ ok: boolean; id: string }>(
      `/api/habits/${encodeURIComponent(id)}/trigger`,
      { method: 'POST', body: payload }
    ),
  logUrgeSurf: (
    id: string,
    payload: { id: string; dateKey: string; durationSec: number }
  ) =>
    request<{ ok: boolean; id: string; xpEarned: number }>(
      `/api/habits/${encodeURIComponent(id)}/urge-surf`,
      { method: 'POST', body: payload }
    ),
  checkAllHabits: (dateKey: string, monthKey?: string) =>
    request<{ ok: boolean }>('/api/habits/check-all', {
      method: 'POST',
      body: { dateKey, monthKey },
    }),
  copyHabitsMonth: (payload: {
    fromMonth: string;
    toMonth: string;
    items: Array<{ sourceId: string; newId: string }>;
  }) =>
    request<{ ok: boolean; copiedCount: number }>('/api/habits/copy-month', {
      method: 'POST',
      body: payload,
    }),
  reorderHabits: (orderedIds: string[]) =>
    request<{ ok: boolean }>('/api/habits/reorder', {
      method: 'POST',
      body: { orderedIds },
    }),

  createWorkout: (workout: Omit<WorkoutSession, 'xpEarned'>) =>
    request<{ ok: boolean; id: string }>('/api/workouts', {
      method: 'POST',
      body: workout,
    }),
  patchWorkout: (
    id: string,
    patch: Partial<{
      title: string;
      category: WorkoutSession['category'];
      pillar: string;
      dateISO: string;
      durationMin: number;
      intensity: WorkoutSession['intensity'];
      exercises: WorkoutSession['exercises'];
      notes: string | null;
    }>
  ) =>
    request<{ ok: boolean; xpEarned: number }>(
      `/api/workouts/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: patch,
      }
    ),
  deleteWorkout: (id: string) =>
    request<{ ok: boolean }>(`/api/workouts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  listWorkoutTemplates: () =>
    request<{ templates: WorkoutTemplate[] }>('/api/workouts/templates'),
  createWorkoutTemplate: (template: WorkoutTemplate) =>
    request<{ ok: boolean; id: string }>('/api/workouts/templates', {
      method: 'POST',
      body: template,
    }),
  deleteWorkoutTemplate: (id: string) =>
    request<{ ok: boolean }>(
      `/api/workouts/templates/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  createGoal: (goal: {
    id: string;
    title: string;
    pillar: string;
    targetDate: string;
    milestones: GoalMilestone[];
    status: 'active' | 'completed';
    monthKey?: string;
  }) =>
    request<{ ok: boolean; id: string }>('/api/goals', {
      method: 'POST',
      body: goal,
    }),
  patchGoal: (
    id: string,
    patch: Partial<{
      title: string;
      pillar: string;
      targetDate: string;
      milestones: GoalMilestone[];
    }>
  ) =>
    request<{ ok: boolean }>(`/api/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  deleteGoal: (id: string) =>
    request<{ ok: boolean }>(`/api/goals/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createBenchmark: (benchmark: SelfGapBenchmark) =>
    request<{ ok: boolean; id: string }>('/api/benchmarks', {
      method: 'POST',
      body: benchmark,
    }),
  copyBenchmarksMonth: (payload: {
    fromMonth: string;
    toMonth: string;
    items: Array<{ sourceId: string; newId: string }>;
  }) =>
    request<{ ok: boolean; copiedCount: number }>('/api/benchmarks/copy-month', {
      method: 'POST',
      body: payload,
    }),
  patchBenchmark: (
    id: string,
    patch: Partial<{ current: number; target: number; actionStep: string; goalId: string | null }>
  ) =>
    request<{ ok: boolean }>(`/api/benchmarks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  upsertCalibration: (payload: DailyCalibration) =>
    request<{ ok: boolean; calibration: DailyCalibration }>('/api/calibration', {
      method: 'PUT',
      body: payload,
    }),
  createFocusSession: (
    payload: Omit<FocusSession, 'xpEarned' | 'completedAt'> & {
      markLinkedComplete?: boolean;
    }
  ) =>
    request<{ ok: boolean; id: string; xpEarned: number }>('/api/focus', {
      method: 'POST',
      body: payload,
    }),
  deleteBenchmark: (id: string) =>
    request<{ ok: boolean }>(`/api/benchmarks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  patchSettings: (patch: Partial<UserSettings>) =>
    request<{ ok: boolean }>('/api/settings', {
      method: 'PATCH',
      body: patch,
    }),

  deletePillar: (
    id: string,
    payload: {
      fallbackPillar: string;
      activePillars: string[];
      pillarConfigs: Record<string, PillarConfig>;
    }
  ) =>
    request<{ ok: boolean }>(`/api/pillars/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: payload,
    }),
};

export const storageApi = {
  uploadAvatar: (payload: {
    filename: string;
    contentType: string;
    dataBase64: string;
  }) =>
    request<{
      id: string;
      filename: string;
      url: string;
    }>(
      '/api/storage/avatar',
      {
        method: 'POST',
        body: payload,
      },
      false,
      true
    ),
  removeAvatar: () =>
    request<{ ok: boolean }>(
      '/api/storage/avatar',
      {
        method: 'DELETE',
      },
      false,
      true
    ),
};

export const realtimeApi = {
  getNudgesLiveQuery: () =>
    request<{
      realtimeUrl: string;
      sealed: SealedLiveQuery<LiveNudgeRow>;
    }>('/api/realtime/nudges/live', {
      method: 'POST',
    }),
  getHabitsLiveQuery: () =>
    request<{
      realtimeUrl: string;
      sealed: SealedLiveQuery<LiveHabitRow>;
    }>('/api/realtime/habits/live', {
      method: 'POST',
    }),
};

export const profileApi = {
  getByHandle: (handle: string) => {
    const clean = handle.trim().replace(/^@+/, '').toLowerCase();
    return request<PublicProfileResponse>(
      `/api/profile/${encodeURIComponent(clean)}`
    );
  },
};

export async function replayOfflineQueue(): Promise<{
  flushed: number;
  remaining: number;
  dropped: number;
}> {
  return flushOfflineMutations(async (item) => {
    await request(
      item.path,
      { method: item.method, body: item.body },
      false,
      true
    );
  });
}
