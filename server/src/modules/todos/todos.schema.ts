import { z } from 'zod';
import {
  MONTH_KEY_REGEX,
  TIME_24H_REGEX,
  isoDateSchema,
  safeIdSchema,
  safeText,
} from '../../lib/validationHelpers';

export const todoSchema = z
  .object({
    id: safeIdSchema,
    title: safeText(1, 140),
    horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).default('daily'),
    pillar: safeIdSchema.default('productivity'),
    priority: z.enum(['low', 'medium', 'high']).default('medium'),
    done: z.boolean().default(false),
    dueDate: isoDateSchema.optional(),
    scheduledTime: z.string().regex(TIME_24H_REGEX).optional(),
    notes: safeText(0, 300).optional(),
    monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
    goalId: safeIdSchema.optional(),
  })
  .strict();

export const todoPatchSchema = z
  .object({
    title: safeText(1, 140).optional(),
    horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).optional(),
    pillar: safeIdSchema.optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    done: z.boolean().optional(),
    dueDate: z.union([isoDateSchema, z.literal(''), z.null()]).optional(),
    scheduledTime: z.union([z.string().regex(TIME_24H_REGEX), z.literal(''), z.null()]).optional(),
    notes: z.union([safeText(0, 300), z.null()]).optional(),
    monthKey: z.union([z.string().regex(MONTH_KEY_REGEX), z.literal(''), z.null()]).optional(),
    goalId: z.union([safeIdSchema, z.literal(''), z.null()]).optional(),
  })
  .strict();

export const carryForwardTodosSchema = z
  .object({
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
  })
  .strict();

export const clearCompletedTodosSchema = z
  .object({
    horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).optional(),
    dateKey: isoDateSchema.optional(),
  })
  .strict();
