import { z } from 'zod';
import { safeIdSchema, safeText, strictNumber } from '../../lib/validationHelpers';

export const joinSquadSchema = z
  .object({
    inviteCode: z
      .string()
      .max(16)
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{4,12}$/, 'Invalid invite code format.'),
  })
  .strict();

export const createSquadSchema = z
  .object({
    name: safeText(2, 50),
  })
  .strict();

export const nudgeSchema = z
  .object({
    toUserId: z.string().uuid('Invalid recipient identifier.'),
  })
  .strict();

export const createQuestSchema = z
  .object({
    id: safeIdSchema,
    title: safeText(2, 80),
    metricType: z.enum(['habit_rate', 'workout_count', 'xp_total', 'active_days']),
    targetValue: strictNumber({ int: true, min: 1, max: 100000 }),
  })
  .strict();
