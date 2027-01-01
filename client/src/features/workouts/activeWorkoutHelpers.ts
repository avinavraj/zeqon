import type {
  ExerciseEntry,
  ExerciseSetEntry,
  LifePillar,
  WorkoutSession,
} from '../../types/zeqon';

import { ACTIVE_WORKOUT_DRAFT_KEY } from '../../lib/storageKeys';

export const DRAFT_STORAGE_KEY = ACTIVE_WORKOUT_DRAFT_KEY;

export interface LiveExercise {
  key: string;
  name: string;
  unit: ExerciseEntry['unit'];
  sets: ExerciseSetEntry[];
  supersetGroup?: string;
}

export interface SavedDraft {
  startedAt: number;
  title: string;
  category: WorkoutSession['category'];
  pillar: LifePillar;
  intensity: WorkoutSession['intensity'];
  notes: string;
  exercises: LiveExercise[];
}

export const SUPERSET_BORDER_COLOR: Record<string, string> = {
  A: 'rgba(94, 234, 212, 0.72)',
  B: 'rgba(251, 191, 36, 0.72)',
  C: 'rgba(56, 189, 248, 0.72)',
  D: 'rgba(192, 132, 252, 0.72)',
};

export function cycleSupersetGroup(current?: string): string | undefined {
  if (!current) return 'A';
  if (current === 'A') return 'B';
  if (current === 'B') return 'C';
  if (current === 'C') return 'D';
  return undefined;
}

export function cycleRpe(current?: number): number | undefined {
  if (current === undefined) return 7;
  if (current < 10) return current + 1;
  return undefined;
}

export function formatClock(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function cycleTag(tag?: ExerciseSetEntry['tag']): ExerciseSetEntry['tag'] {
  if (tag === 'warmup') return 'normal';
  if (tag === 'failure') return 'warmup';
  return 'failure';
}

export function clearDraftStorage() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}
