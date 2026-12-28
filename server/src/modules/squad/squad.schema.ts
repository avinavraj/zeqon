import { z } from 'zod';
import { safeText } from '../../lib/validationHelpers';

export const joinSquadSchema = z.object({
  inviteCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,12}$/, 'Invalid invite code format.'),
});

export const createSquadSchema = z.object({
  name: safeText(2, 50),
});

export const nudgeSchema = z.object({
  toUserId: z.string().uuid('Invalid recipient identifier.'),
});
