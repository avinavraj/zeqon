import { z } from 'zod';
import { passwordPolicySchema, safeText } from '../../lib/validationHelpers';

export const signupSchema = z.object({
  email: z.string().max(254).trim().toLowerCase().email('Please enter a valid email.'),
  password: passwordPolicySchema,
  displayName: safeText(1, 60),
  handle: safeText(1, 40).optional(),
  inviteCode: z
    .string()
    .max(16)
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,12}$/, 'Invalid invite code format.')
    .optional(),
  squadName: safeText(1, 50).optional(),
  theme: z.enum(['light', 'dark']).optional(),
});

export const loginSchema = z.object({
  email: z.string().max(254).trim().toLowerCase().email('Invalid email or password.'),
  password: z.string().min(1).max(128),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().max(254).trim().toLowerCase().email(),
});

export const passwordResetConfirmSchema = z.object({
  token: z.string().max(128).trim().regex(/^[a-f0-9]{64}$/, 'Invalid reset token.'),
  newPassword: passwordPolicySchema,
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required.').max(128),
  confirmation: z.literal('DELETE'),
});
