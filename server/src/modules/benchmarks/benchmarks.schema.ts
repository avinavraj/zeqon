import { z } from 'zod';
import {
  MONTH_KEY_REGEX,
  SAFE_ID_REGEX,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const benchmarkSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  pillar: z.string().regex(SAFE_ID_REGEX),
  metric: safeText(1, 100),
  unit: safeText(1, 20).default('hrs'),
  current: strictNumber({ min: 0, max: 100000 }),
  target: strictNumber({ min: 0.001, max: 100000 }),
  actionStep: safeText(0, 160).default(''),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  goalId: z.string().regex(SAFE_ID_REGEX).optional(),
});

export const benchmarkPatchSchema = z.object({
  current: strictNumber({ min: 0, max: 100000 }).optional(),
  target: strictNumber({ min: 0.001, max: 100000 }).optional(),
  actionStep: safeText(0, 160).optional(),
  goalId: z.union([z.string().regex(SAFE_ID_REGEX), z.literal(''), z.null()]).optional(),
});
