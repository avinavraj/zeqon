import { z } from 'zod';
import {
  isoDateSchema,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const calibrationUpsertSchema = z
  .object({
    dateKey: isoDateSchema,
    morningIntention: z.union([safeText(0, 200), z.null()]).optional(),
    nonNegotiableTodoId: z.union([safeIdSchema, z.literal(''), z.null()]).optional(),
    eveningEnergy: z.union([strictNumber({ int: true, min: 1, max: 5 }), z.null()]).optional(),
    eveningMood: z.union([strictNumber({ int: true, min: 1, max: 5 }), z.null()]).optional(),
    eveningReflection: z.union([safeText(0, 300), z.null()]).optional(),
    sleepHours: z.union([strictNumber({ min: 0, max: 24 }), z.null()]).optional(),
  })
  .strict();
