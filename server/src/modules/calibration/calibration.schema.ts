import { z } from 'zod';
import {
  ISO_DATE_REGEX,
  SAFE_ID_REGEX,
  safeText,
} from '../../lib/validationHelpers';

export const calibrationUpsertSchema = z.object({
  dateKey: z.string().regex(ISO_DATE_REGEX),
  morningIntention: z.union([safeText(0, 200), z.null()]).optional(),
  nonNegotiableTodoId: z.union([z.string().regex(SAFE_ID_REGEX), z.literal(''), z.null()]).optional(),
  eveningEnergy: z.union([z.coerce.number().int().min(1).max(5), z.null()]).optional(),
  eveningMood: z.union([z.coerce.number().int().min(1).max(5), z.null()]).optional(),
  eveningReflection: z.union([safeText(0, 300), z.null()]).optional(),
  sleepHours: z.union([z.coerce.number().min(0).max(24), z.null()]).optional(),
});
