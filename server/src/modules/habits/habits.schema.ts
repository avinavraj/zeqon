import { z } from 'zod';
import {
  MONTH_KEY_REGEX,
  isoDateSchema,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const habitSchema = z
  .object({
    id: safeIdSchema,
    title: safeText(1, 100),
    pillar: safeIdSchema,
    xp: strictNumber({ int: true, min: 0, max: 500 }).default(25),
    targetDaysPerWeek: strictNumber({ int: true, min: 1, max: 7 }).default(6),
    cue: safeText(0, 80).optional(),
    habitType: z.enum(['build', 'break']).default('build'),
    floorVersion: safeText(0, 80).optional(),
    phase: z.enum(['morning', 'work', 'evening', 'anytime']).default('anytime'),
    anchorHabitId: safeIdSchema.optional(),
    goalId: safeIdSchema.optional(),
    linkedWorkoutCategory: z.enum(['calisthenics', 'yoga']).optional(),
    completedDates: z.array(isoDateSchema).max(730).default([]),
    missedDates: z.array(isoDateSchema).max(730).default([]),
    floorDates: z.array(isoDateSchema).max(730).default([]),
    shieldDates: z.array(isoDateSchema).max(730).default([]),
    createdAt: isoDateSchema.optional(),
    monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
    lineageId: safeIdSchema.optional(),
  })
  .strict();

export const habitPatchSchema = z
  .object({
    title: safeText(1, 100).optional(),
    pillar: safeIdSchema.optional(),
    targetDaysPerWeek: strictNumber({ int: true, min: 1, max: 7 }).optional(),
    cue: z.union([safeText(0, 80), z.null()]).optional(),
    habitType: z.enum(['build', 'break']).optional(),
    floorVersion: z.union([safeText(0, 80), z.null()]).optional(),
    phase: z.enum(['morning', 'work', 'evening', 'anytime']).optional(),
    anchorHabitId: z.union([safeIdSchema, z.literal(''), z.null()]).optional(),
    goalId: z.union([safeIdSchema, z.literal(''), z.null()]).optional(),
    linkedWorkoutCategory: z.union([z.enum(['calisthenics', 'yoga']), z.literal(''), z.null()]).optional(),
  })
  .strict();

export const habitToggleDateSchema = z
  .object({
    dateKey: isoDateSchema,
    mode: z.enum(['complete', 'miss', 'floor', 'shield']),
    active: z.boolean(),
  })
  .strict();

export const habitTriggerSchema = z
  .object({
    id: safeIdSchema,
    dateKey: isoDateSchema,
    mood: safeText(1, 40),
    cueNote: safeText(0, 200).optional(),
  })
  .strict();

export const habitUrgeSurfSchema = z
  .object({
    id: safeIdSchema,
    dateKey: isoDateSchema,
    durationSec: strictNumber({ int: true, min: 30, max: 1800 }).default(60),
  })
  .strict();

export const habitCheckAllSchema = z
  .object({
    dateKey: isoDateSchema,
    monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  })
  .strict();
