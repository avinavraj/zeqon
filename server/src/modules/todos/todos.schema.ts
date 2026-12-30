import { z } from 'zod';
import {
  ISO_DATE_REGEX,
  MONTH_KEY_REGEX,
  SAFE_ID_REGEX,
  TIME_24H_REGEX,
  safeText,
} from '../../lib/validationHelpers';

export const todoSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  title: safeText(1, 140),
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).default('daily'),
  pillar: z.string().regex(SAFE_ID_REGEX).default('productivity'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  done: z.boolean().default(false),
  dueDate: z.string().regex(ISO_DATE_REGEX).optional(),
  scheduledTime: z.string().regex(TIME_24H_REGEX).optional(),
  notes: safeText(0, 300).optional(),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  goalId: z.string().regex(SAFE_ID_REGEX).optional(),
});

export const todoPatchSchema = z.object({
  title: safeText(1, 140).optional(),
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  done: z.boolean().optional(),
  dueDate: z.union([z.string().regex(ISO_DATE_REGEX), z.literal(''), z.null()]).optional(),
  scheduledTime: z.union([z.string().regex(TIME_24H_REGEX), z.literal(''), z.null()]).optional(),
  notes: z.union([safeText(0, 300), z.null()]).optional(),
  monthKey: z.union([z.string().regex(MONTH_KEY_REGEX), z.literal(''), z.null()]).optional(),
  goalId: z.union([z.string().regex(SAFE_ID_REGEX), z.literal(''), z.null()]).optional(),
});

export const carryForwardTodosSchema = z.object({
  fromDate: z.string().regex(ISO_DATE_REGEX),
  toDate: z.string().regex(ISO_DATE_REGEX),
});

export const clearCompletedTodosSchema = z.object({
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).optional(),
  dateKey: z.string().regex(ISO_DATE_REGEX).optional(),
});
