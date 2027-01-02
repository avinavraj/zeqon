import type { ErrorCode } from '../components/ui/ErrorPage';
import type { LegalDocId } from '../features/legal';
import type { ModuleId } from '../types/zeqon';

export const MODULE_PATHS: Record<ModuleId, string> = {
  dashboard: '/',
  todos: '/todos',
  habits: '/habits',
  workouts: '/workouts',
  goals: '/goals',
  gaps: '/gaps',
  leaderboard: '/leaderboard',
  achievements: '/achievements',
  profile: '/profile',
  settings: '/settings',
};

export const PATH_TO_MODULE: Record<string, ModuleId> = {
  '/': 'dashboard',
  '/index.html': 'dashboard',
  '/dashboard': 'dashboard',
  '/todos': 'todos',
  '/habits': 'habits',
  '/workouts': 'workouts',
  '/goals': 'goals',
  '/gaps': 'gaps',
  '/leaderboard': 'leaderboard',
  '/achievements': 'achievements',
  '/profile': 'profile',
  '/settings': 'settings',
};

export const LEGAL_PATHS: Record<string, LegalDocId> = {
  '/terms': 'terms',
  '/tos': 'terms',
  '/privacy': 'privacy',
  '/cookies': 'cookies',
};

export function normalizePathname(pathname: string): string {
  const pathOnly = pathname.split(/[?#]/, 1)[0] || '/';
  return pathOnly.replace(/\/+$/, '') || '/';
}

export function getModuleFromPath(pathname: string): ModuleId {
  return PATH_TO_MODULE[normalizePathname(pathname)] ?? 'dashboard';
}

export function getLegalPage(pathname: string): LegalDocId | null {
  return LEGAL_PATHS[normalizePathname(pathname)] ?? null;
}

export const PUBLIC_PROFILE_PREFIX = '/u/';

export function getPublicProfileHandle(pathname: string): string | null {
  const clean = normalizePathname(pathname);
  if (!clean.startsWith(PUBLIC_PROFILE_PREFIX)) return null;
  const raw = clean.slice(PUBLIC_PROFILE_PREFIX.length);
  if (!raw || raw.includes('/')) return null;
  const decoded = (() => {
    try {
      return decodeURIComponent(raw).replace(/^@+/, '').toLowerCase();
    } catch {
      return '';
    }
  })();
  if (
    !decoded ||
    decoded.startsWith('.') ||
    decoded.endsWith('.') ||
    decoded.includes('..') ||
    !/^[a-z0-9._-]{1,36}$/.test(decoded)
  ) {
    return null;
  }
  return decoded;
}

export function getPublicProfilePath(handle: string): string {
  const clean = handle.trim().replace(/^@+/, '').toLowerCase();
  return `${PUBLIC_PROFILE_PREFIX}${encodeURIComponent(clean)}`;
}

export function getRouteErrorCode(pathname: string): ErrorCode | null {
  const clean = normalizePathname(pathname);
  if (
    clean in PATH_TO_MODULE ||
    clean in LEGAL_PATHS ||
    getPublicProfileHandle(clean) !== null
  ) {
    return null;
  }
  if (clean === '/403' || clean === '/forbidden') return 403;
  if (clean === '/500') return 500;
  return 404;
}

export function navigateSpa(path: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = path.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return;

  const hashIdx = trimmed.indexOf('#');
  const beforeHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const hash = hashIdx >= 0 ? trimmed.slice(hashIdx) : '';
  const queryIdx = beforeHash.indexOf('?');
  const rawPathname = queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash;
  const search = queryIdx >= 0 ? beforeHash.slice(queryIdx) : '';

  const targetPathname = normalizePathname(rawPathname);
  const nextUrl = `${targetPathname}${search}${hash}`;
  const currentPathname = normalizePathname(window.location.pathname);
  const currentSearch = window.location.search;

  if (currentPathname !== targetPathname || currentSearch !== search) {
    window.history.pushState(null, '', nextUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
  } else if (hash && window.location.hash !== hash) {
    window.history.pushState(null, '', nextUrl);
  }
}
