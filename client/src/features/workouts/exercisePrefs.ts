import { EXERCISE_PREFS_KEY } from '../../lib/storageKeys';

const PREFS_STORAGE_KEY = EXERCISE_PREFS_KEY;

export interface ExercisePref {
  restSec?: number;
  cue?: string;
}

type PrefsMap = Record<string, ExercisePref>;

function normalizeExerciseKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

const RESERVED_PREF_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function readAllPrefs(): PrefsMap {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return Object.create(null) as PrefsMap;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return Object.create(null) as PrefsMap;
    }
    const clean: PrefsMap = Object.create(null);
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (RESERVED_PREF_KEYS.has(k)) continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const entry = v as Record<string, unknown>;
      const restSec =
        typeof entry.restSec === 'number' &&
        Number.isFinite(entry.restSec) &&
        entry.restSec >= 10 &&
        entry.restSec <= 600
          ? Math.round(entry.restSec)
          : undefined;
      const cue =
        typeof entry.cue === 'string' && entry.cue.trim()
          ? entry.cue.trim().slice(0, 120)
          : undefined;
      if (restSec || cue) clean[k] = { restSec, cue };
    }
    return clean;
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
  if (!key || RESERVED_PREF_KEYS.has(key)) return {};
  const all = readAllPrefs();
  return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : {};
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
