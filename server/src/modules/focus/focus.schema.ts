import { z } from 'zod';
import {
  isoDateSchema,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const focusCreateSchema = z
  .object({
    id: safeIdSchema,
    title: safeText(1, 140),
    mode: z.enum(['pomodoro', 'deep', 'custom']).default('pomodoro'),
    durationMin: strictNumber({ int: true, min: 5, max: 180 }).default(25),
    linkedTodoId: safeIdSchema.optional(),
    linkedHabitId: safeIdSchema.optional(),
    pillar: safeIdSchema.default('productivity'),
    dateKey: isoDateSchema,
    markLinkedComplete: z.boolean().optional(),
  })
  .strict();
