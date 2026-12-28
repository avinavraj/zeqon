import type { ErrorCode } from '../components/ui/ErrorPage';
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
  '/settings': 'settings',
};

export function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function getModuleFromPath(pathname: string): ModuleId {
  return PATH_TO_MODULE[normalizePathname(pathname)] ?? 'dashboard';
}

export function getRouteErrorCode(pathname: string): ErrorCode | null {
  const clean = normalizePathname(pathname);
  if (clean in PATH_TO_MODULE) return null;
  if (clean === '/403' || clean === '/forbidden') return 403;
  if (clean === '/500') return 500;
  return 404;
}
