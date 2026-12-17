/// <reference types="vite/client" />

import type { SealedLiveQuery } from '@neon/realtime/client';
import type { SquadMember, ZeqonState } from '../types/zeqon';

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
  branch?: string | null;
  database: {
    provider: 'neon-postgres';
    configured: boolean;
    connected: boolean;
  };
  objectStorage?: {
    configured: boolean;
    bucket: string;
  };
  realtime?: {
    configured: boolean;
    url: string | null;
  };
  timestamp: string;
}

export interface StorageItem {
  id: string;
  bucket: string;
  objectKey: string;
  filename: string;
  contentType: string;
  byteSize: number;
  kind: string;
  createdAt: string;
  url: string;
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

const GUEST_KEY = 'zeqon_guest_mode';
let memoryCsrfToken: string | null = null;

function getApiBase(): string {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_URL === 'string'
      ? import.meta.env.VITE_API_URL.trim()
      : '';
  return raw.replace(/\/+$/, '');
}

function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'zeqon_csrf') {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function setCsrfToken(token: string | null): void {
  memoryCsrfToken = token;
}

export function getGuestModeFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(GUEST_KEY) === '1';
  } catch {
    return false;
  }
}

export function setGuestModeFlag(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) {
      localStorage.setItem(GUEST_KEY, '1');
    } else {
      localStorage.removeItem(GUEST_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = memoryCsrfToken || readCsrfCookie();
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBase()}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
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
  }) => {
    const res = await request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: payload,
    });
    setCsrfToken(res.csrfToken);
    setGuestModeFlag(false);
    return res;
  },
  login: async (payload: { email: string; password: string }) => {
    const res = await request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
    });
    setCsrfToken(res.csrfToken);
    setGuestModeFlag(false);
    return res;
  },
  logout: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      setCsrfToken(null);
    }
  },
  logoutAll: async () => {
    try {
      await request<{ ok: boolean }>('/api/auth/logout-all', { method: 'POST' });
    } finally {
      setCsrfToken(null);
    }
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
  save: (state: ZeqonState) =>
    request<{ ok: boolean; syncedAt: string }>('/api/workspace', {
      method: 'PUT',
      body: { state },
    }),
  joinSquad: (inviteCode: string) =>
    request<{ squad: SquadInfo; friends: SquadMember[] }>('/api/squad/join', {
      method: 'POST',
      body: { inviteCode },
    }),
  nudge: (toUserId: string) =>
    request<{ ok: boolean; id?: string; txid?: string }>('/api/squad/nudge', {
      method: 'POST',
      body: { toUserId },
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
      bucket: string;
      objectKey: string;
      filename: string;
      url: string;
    }>('/api/storage/avatar', {
      method: 'POST',
      body: payload,
    }),
  uploadFile: (payload: {
    filename: string;
    contentType: string;
    dataBase64: string;
    kind?: string;
  }) =>
    request<{ item: StorageItem }>('/api/storage/upload', {
      method: 'POST',
      body: payload,
    }),
  listFiles: () =>
    request<{ bucket: string; items: StorageItem[] }>('/api/storage/files'),
  deleteFile: (id: string) =>
    request<{ ok: boolean; id: string }>(`/api/storage/files/${id}`, {
      method: 'DELETE',
    }),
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
