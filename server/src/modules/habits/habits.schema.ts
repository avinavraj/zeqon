import { z } from 'zod';
import {
  ISO_DATE_REGEX,
  MONTH_KEY_REGEX,
  SAFE_ID_REGEX,
  isoDateSchema,
  safeIdSchema,
  safeText,
} from '../../lib/validationHelpers';

export const habitSchema = z.object({
  id: safeIdSchema,
  title: safeText(1, 100),
  pillar: safeIdSchema,
  xp: z.coerce.number().int().min(0).max(500).default(25),
  targetDaysPerWeek: z.coerce.number().int().min(1).max(7).default(6),
  cue: safeText(0, 60).optional(),
  completedDates: z.array(isoDateSchema).max(730).default([]),
  missedDates: z.array(isoDateSchema).max(730).default([]),
  createdAt: isoDateSchema.optional(),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  lineageId: safeIdSchema.optional(),
});

export const habitPatchSchema = z.object({
  title: safeText(1, 100).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).optional(),
  targetDaysPerWeek: z.coerce.number().int().min(1).max(7).optional(),
  cue: z.union([safeText(0, 60), z.null()]).optional(),
});

export const habitToggleDateSchema = z.object({
  dateKey: z.string().regex(ISO_DATE_REGEX),
  mode: z.enum(['complete', 'miss']),
  active: z.boolean(),
});

export const habitCheckAllSchema = z.object({
  dateKey: z.string().regex(ISO_DATE_REGEX),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
});
