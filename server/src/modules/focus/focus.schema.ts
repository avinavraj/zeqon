import { z } from 'zod';
import {
  SAFE_ID_REGEX,
  isoDateSchema,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const focusCreateSchema = z.object({
  id: safeIdSchema,
  title: safeText(1, 140),
  mode: z.enum(['pomodoro', 'deep', 'custom']).default('pomodoro'),
  durationMin: strictNumber({ int: true, min: 5, max: 180 }).default(25),
  linkedTodoId: z.string().regex(SAFE_ID_REGEX).optional(),
  linkedHabitId: z.string().regex(SAFE_ID_REGEX).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).default('productivity'),
  dateKey: isoDateSchema,
  markLinkedComplete: z.boolean().optional(),
});
