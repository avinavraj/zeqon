import { z } from 'zod';
import {
  ISO_DATE_REGEX,
  SAFE_ID_REGEX,
  safeText,
} from '../../lib/validationHelpers';

const exerciseSetSchema = z.object({
  value: z.coerce.number().int().min(0).max(2000),
  weightKg: z.coerce.number().min(0).max(500).optional(),
  completed: z.boolean(),
  tag: z.enum(['warmup', 'normal', 'failure']).optional(),
  rpe: z.coerce.number().min(6).max(10).optional(),
});

const exerciseSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  name: safeText(1, 80),
  sets: z.coerce.number().int().min(1).max(100),
  amount: z.coerce.number().int().min(1).max(2000).optional(),
  reps: z.coerce.number().int().min(1).max(2000).optional(),
  weightKg: z.coerce.number().min(0).max(500).optional(),
  unit: z.enum(['reps', 'sec', 'min', 'kg']).default('reps'),
  setEntries: z.array(exerciseSetSchema).max(30).optional(),
  supersetGroup: z.enum(['A', 'B', 'C', 'D']).optional(),
});

export const workoutSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  title: safeText(1, 100),
  category: z.enum(['calisthenics', 'yoga']),
  pillar: z.string().regex(SAFE_ID_REGEX),
  dateISO: z.string().regex(ISO_DATE_REGEX),
  durationMin: z.coerce.number().int().min(1).max(600),
  intensity: z.enum(['low', 'moderate', 'high', 'max', 'peak']).default('high'),
  xpEarned: z.coerce.number().int().min(0).max(400).optional(),
  exercises: z.array(exerciseSchema).max(40).default([]),
  notes: safeText(0, 400).optional(),
});

export const workoutPatchSchema = z.object({
  title: safeText(1, 100).optional(),
  category: z.enum(['calisthenics', 'yoga']).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).optional(),
  dateISO: z.string().regex(ISO_DATE_REGEX).optional(),
  durationMin: z.coerce.number().int().min(1).max(600).optional(),
  intensity: z.enum(['low', 'moderate', 'high', 'max', 'peak']).optional(),
  exercises: z.array(exerciseSchema).max(40).optional(),
  notes: z.union([safeText(0, 400), z.null()]).optional(),
});

export const workoutTemplateSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  name: safeText(1, 80),
  category: z.enum(['calisthenics', 'yoga']),
  pillar: z.string().regex(SAFE_ID_REGEX).default('physical'),
  durationMin: z.coerce.number().int().min(1).max(600).default(35),
  intensity: z.enum(['low', 'moderate', 'high', 'max', 'peak']).default('high'),
  exercises: z.array(exerciseSchema).max(40).default([]),
  notes: safeText(0, 400).optional(),
});
