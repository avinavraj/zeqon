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
  token: string;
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

const TOKEN_KEY = 'zeqon_auth_token';
const GUEST_KEY = 'zeqon_guest_mode';

function getApiBase(): string {
  const raw =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_URL === 'string'
      ? import.meta.env.VITE_API_URL.trim()
      : '';
  return raw.replace(/\/+$/, '');
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.removeItem(GUEST_KEY);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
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
    token?: string | null;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const authToken = options.token !== undefined ? options.token : getStoredToken();
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBase()}${path}`, {
      method: options.method ?? 'GET',
      headers,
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
  health: () => request<HealthResponse>('/api/health', { token: null }),
  signup: (payload: {
    email: string;
    password: string;
    displayName: string;
    handle?: string;
    inviteCode?: string;
    squadName?: string;
  }) =>
    request<AuthResponse>('/api/auth/signup', {
      method: 'POST',
      body: payload,
      token: null,
    }),
  login: (payload: { email: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: payload,
      token: null,
    }),
  me: (token?: string) =>
    request<{ user: AuthUser; squad: SquadInfo | null }>('/api/auth/me', {
      token,
    }),
};

export const workspaceApi = {
  load: (token?: string) =>
    request<WorkspaceResponse>('/api/workspace', { token }),
  save: (state: ZeqonState, token?: string) =>
    request<{ ok: boolean; syncedAt: string }>('/api/workspace', {
      method: 'PUT',
      body: { state },
      token,
    }),
  joinSquad: (inviteCode: string, token?: string) =>
    request<{ squad: SquadInfo; friends: SquadMember[] }>('/api/squad/join', {
      method: 'POST',
      body: { inviteCode },
      token,
    }),
  nudge: (toUserId: string, token?: string) =>
    request<{ ok: boolean; id?: string; txid?: string }>('/api/squad/nudge', {
      method: 'POST',
      body: { toUserId },
      token,
    }),
};

export const storageApi = {
  uploadAvatar: (
    payload: { filename: string; contentType: string; dataBase64: string },
    token?: string
  ) =>
    request<{
      id: string;
      bucket: string;
      objectKey: string;
      filename: string;
      url: string;
    }>('/api/storage/avatar', {
      method: 'POST',
      body: payload,
      token,
    }),
  uploadFile: (
    payload: {
      filename: string;
      contentType: string;
      dataBase64: string;
      kind?: string;
    },
    token?: string
  ) =>
    request<{ item: StorageItem }>('/api/storage/upload', {
      method: 'POST',
      body: payload,
      token,
    }),
  listFiles: (token?: string) =>
    request<{ bucket: string; items: StorageItem[] }>('/api/storage/files', {
      token,
    }),
  deleteFile: (id: string, token?: string) =>
    request<{ ok: boolean; id: string }>(`/api/storage/files/${id}`, {
      method: 'DELETE',
      token,
    }),
};

export const realtimeApi = {
  getNudgesLiveQuery: (token?: string) =>
    request<{
      realtimeUrl: string;
      sealed: SealedLiveQuery<LiveNudgeRow>;
    }>('/api/realtime/nudges/live', {
      method: 'POST',
      token,
    }),
  getHabitsLiveQuery: (token?: string) =>
    request<{
      realtimeUrl: string;
      sealed: SealedLiveQuery<LiveHabitRow>;
    }>('/api/realtime/habits/live', {
      method: 'POST',
      token,
    }),
};
