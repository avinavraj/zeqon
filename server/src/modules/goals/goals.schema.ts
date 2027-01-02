import { z } from 'zod';
import {
  MONTH_KEY_REGEX,
  isoDateSchema,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const milestoneSchema = z
  .object({
    id: safeIdSchema,
    title: safeText(1, 100).optional(),
    label: safeText(1, 100).optional(),
    done: z.boolean(),
  })
  .strict()
  .transform((m) => ({
    id: m.id,
    title: m.title || m.label || 'Milestone',
    done: m.done,
  }));

export const goalSchema = z
  .object({
    id: safeIdSchema,
    title: safeText(1, 100),
    pillar: safeIdSchema,
    targetDate: isoDateSchema,
    xpReward: strictNumber({ int: true, min: 0, max: 1000 }).optional(),
    milestones: z.array(milestoneSchema).max(30).default([]),
    status: z.enum(['active', 'completed']).default('active'),
    monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  })
  .strict();

export const goalPatchSchema = z
  .object({
    title: safeText(1, 100).optional(),
    pillar: safeIdSchema.optional(),
    targetDate: isoDateSchema.optional(),
    milestones: z.array(milestoneSchema).max(30).optional(),
  })
  .strict();
