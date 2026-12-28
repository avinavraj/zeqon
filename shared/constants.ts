import type { LifePillar, PillarConfig, WorkoutSession } from './types';

/** Earliest active calendar date counted across matrices, charts, and streaks */
export const EPOCH_START_KEY = '2026-12-21';

/** Earliest active calendar month key (YYYY-MM) */
export const EPOCH_MONTH_KEY = EPOCH_START_KEY.slice(0, 7);

export const FIXED_HABIT_XP = 25;
export const HABIT_MISS_MULTIPLIER = 1.5;
export const FIXED_HABIT_MISS_XP = Math.round(
  FIXED_HABIT_XP * HABIT_MISS_MULTIPLIER
);
export const FIXED_MILESTONE_XP = 25;
export const FIXED_GOAL_XP = 150;
export const SQUAD_CROWN_BONUS_XP = 50;

export function getFixedWorkoutXp(
  intensity: WorkoutSession['intensity'] | string
): number {
  if (intensity === 'max' || intensity === 'peak') return 110;
  if (intensity === 'high') return 85;
  return 60;
}

export const DEFAULT_PILLAR_CONFIGS: Record<LifePillar, PillarConfig> = {
  physical: {
    label: 'Physical',
    shortLabel: 'PHYS',
    color: '#6de8e3',
    description: 'Strength, calisthenics, yoga, sleep & energy.',
  },
  mental: {
    label: 'Mental',
    shortLabel: 'MIND',
    color: '#9af0ec',
    description: 'Clarity, mindfulness, stress resilience & focus.',
  },
  business: {
    label: 'Career',
    shortLabel: 'CARE',
    color: '#d48938',
    description: 'Work craft, leverage, leadership & career velocity.',
  },
  skill: {
    label: 'Skill Mastery',
    shortLabel: 'SKIL',
    color: '#78828e',
    description: 'Deliberate practice, craft depth & learning hours.',
  },
  discipline: {
    label: 'Discipline',
    shortLabel: 'DISC',
    color: '#3bb5b0',
    description: 'Non-negotiables, morning protocol & impulse control.',
  },
  productivity: {
    label: 'Productivity',
    shortLabel: 'PROD',
    color: '#64707d',
    description: 'Deep work blocks, zero-distraction output & execution.',
  },
};
