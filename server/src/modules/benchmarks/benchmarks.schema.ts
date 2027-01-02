import { z } from 'zod';
import {
  MONTH_KEY_REGEX,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const benchmarkSchema = z
  .object({
    id: safeIdSchema,
    pillar: safeIdSchema,
    metric: safeText(1, 100),
    unit: safeText(1, 20).default('hrs'),
    current: strictNumber({ min: 0, max: 100000 }),
    target: strictNumber({ min: 0.001, max: 100000 }),
    actionStep: safeText(0, 160).default(''),
    monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
    goalId: safeIdSchema.optional(),
  })
  .strict();

export const benchmarkPatchSchema = z
  .object({
    current: strictNumber({ min: 0, max: 100000 }).optional(),
    target: strictNumber({ min: 0.001, max: 100000 }).optional(),
    actionStep: safeText(0, 160).optional(),
    goalId: z.union([safeIdSchema, z.literal(''), z.null()]).optional(),
  })
  .strict();
