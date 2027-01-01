import { z } from 'zod';
import {
  MONTH_KEY_REGEX,
  SAFE_ID_REGEX,
  isoDateSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const milestoneSchema = z
  .object({
    id: z.string().regex(SAFE_ID_REGEX),
    title: safeText(1, 100).optional(),
    label: safeText(1, 100).optional(),
    done: z.boolean(),
  })
  .transform((m) => ({
    id: m.id,
    title: m.title || m.label || 'Milestone',
    done: m.done,
  }));

export const goalSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  title: safeText(1, 100),
  pillar: z.string().regex(SAFE_ID_REGEX),
  targetDate: isoDateSchema,
  xpReward: strictNumber({ int: true, min: 0, max: 1000 }).optional(),
  milestones: z.array(milestoneSchema).max(30).default([]),
  status: z.enum(['active', 'completed']).default('active'),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
});

export const goalPatchSchema = z.object({
  title: safeText(1, 100).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).optional(),
  targetDate: isoDateSchema.optional(),
  milestones: z.array(milestoneSchema).max(30).optional(),
});
