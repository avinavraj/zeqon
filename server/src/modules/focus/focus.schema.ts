import { z } from 'zod';
import {
  ISO_DATE_REGEX,
  SAFE_ID_REGEX,
  safeIdSchema,
  safeText,
} from '../../lib/validationHelpers';

export const focusCreateSchema = z.object({
  id: safeIdSchema,
  title: safeText(1, 140),
  mode: z.enum(['pomodoro', 'deep', 'custom']).default('pomodoro'),
  durationMin: z.coerce.number().int().min(5).max(180).default(25),
  linkedTodoId: z.string().regex(SAFE_ID_REGEX).optional(),
  linkedHabitId: z.string().regex(SAFE_ID_REGEX).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).default('productivity'),
  dateKey: z.string().regex(ISO_DATE_REGEX),
  markLinkedComplete: z.boolean().optional(),
});
