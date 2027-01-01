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
  return pathname.replace(/\/+$/, '') || '/';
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
  return decoded !== '.' && decoded !== '..' && /^[a-z0-9._-]{1,36}$/.test(decoded)
    ? decoded
    : null;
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
  const target = normalizePathname(trimmed);
  if (normalizePathname(window.location.pathname) !== target) {
    window.history.pushState(null, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
}
