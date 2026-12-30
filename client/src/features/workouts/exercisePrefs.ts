const PREFS_STORAGE_KEY = 'zeqon_exercise_prefs_v1';

export interface ExercisePref {
  restSec?: number;
  cue?: string;
}

type PrefsMap = Record<string, ExercisePref>;

function normalizeExerciseKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readAllPrefs(): PrefsMap {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as PrefsMap) : {};
  } catch {
    return {};
  }
}

function writeAllPrefs(map: PrefsMap): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getExercisePref(name: string): ExercisePref {
  const key = normalizeExerciseKey(name);
  if (!key) return {};
  return readAllPrefs()[key] ?? {};
}

export function setExercisePref(name: string, patch: ExercisePref): ExercisePref {
  const key = normalizeExerciseKey(name);
  if (!key) return {};
  const all = readAllPrefs();
  const next: ExercisePref = {
    ...(all[key] ?? {}),
    ...patch,
  };
  if (typeof next.cue === 'string') {
    const trimmed = next.cue.trim();
    next.cue = trimmed ? trimmed.slice(0, 120) : undefined;
  }
  if (!next.restSec && !next.cue) {
    delete all[key];
  } else {
    all[key] = next;
  }
  writeAllPrefs(all);
  return next;
}

export const REST_PREF_OPTIONS = [30, 60, 90, 120, 180] as const;
