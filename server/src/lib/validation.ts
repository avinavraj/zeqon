import { z } from 'zod';

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
export const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const safeIdSchema = z
  .string()
  .regex(SAFE_ID_REGEX)
  .refine((v) => !RESERVED_KEYS.has(v), 'Reserved identifier not allowed.');

export const isoDateSchema = z
  .string()
  .regex(ISO_DATE_REGEX)
  .refine(isValidIsoDate, 'Invalid calendar date.');

export function stripControlChars(input: string): string {
  // Strip C0, DEL, C1 controls, zero-width and Unicode bidi override chars
  return input
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .trim();
}

const safeText = (min: number, max: number) =>
  z
    .string()
    .max(max * 4 + 64)
    .transform(stripControlChars)
    .pipe(z.string().min(min).max(max));

export const passwordPolicySchema = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128, 'Password must be 128 characters or fewer.')
  .refine((v) => v.trim().length >= 8, 'Password cannot be mostly whitespace.');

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
  token: z.string().trim().regex(/^[a-f0-9]{64}$/, 'Invalid reset token.'),
  newPassword: passwordPolicySchema,
});

export const pillarConfigSchema = z.object({
  label: safeText(1, 40),
  shortLabel: safeText(1, 8),
  color: z.string().regex(HEX_COLOR_REGEX).default('#2081f9'),
  description: safeText(0, 160).default('Custom pillar.'),
});

const pillarConfigsRecordSchema = z
  .record(safeIdSchema, pillarConfigSchema)
  .refine((obj) => Object.keys(obj).length <= 20, 'Maximum 20 pillars allowed.');

export const habitSchema = z.object({
  id: safeIdSchema,
  title: safeText(1, 100),
  pillar: safeIdSchema,
  xp: z.coerce.number().int().min(0).max(500).default(25),
  targetDaysPerWeek: z.coerce.number().int().min(1).max(7).default(6),
  cue: safeText(0, 60).optional(),
  completedDates: z
    .array(isoDateSchema)
    .max(730)
    .default([]),
  missedDates: z
    .array(isoDateSchema)
    .max(730)
    .default([]),
  createdAt: isoDateSchema.optional(),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
  lineageId: safeIdSchema.optional(),
});

const exerciseSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  name: safeText(1, 80),
  sets: z.coerce.number().int().min(1).max(100),
  amount: z.coerce.number().int().min(1).max(2000).optional(),
  reps: z.coerce.number().int().min(1).max(2000).optional(),
  weightKg: z.coerce.number().min(0).max(500).optional(),
  unit: z.enum(['reps', 'sec', 'min', 'kg']).default('reps'),
});

export const workoutSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  title: safeText(1, 100),
  category: z.enum(['calisthenics', 'yoga']),
  pillar: z.string().regex(SAFE_ID_REGEX),
  dateISO: z.string().regex(ISO_DATE_REGEX),
  durationMin: z.coerce.number().int().min(1).max(600),
  intensity: z.enum(['low', 'moderate', 'high', 'max', 'peak']).default('high'),
  xpEarned: z.coerce.number().int().min(0).max(400).optional(),
  exercises: z.array(exerciseSchema).max(40).default([]),
  notes: safeText(0, 400).optional(),
});

export const milestoneSchema = z
  .object({
    id: z.string().regex(SAFE_ID_REGEX),
    title: safeText(1, 100).optional(),
    label: safeText(1, 100).optional(),
    done: z.boolean(),
  })
  .transform((m) => ({
    id: m.id,
    title: m.title || m.label || 'Milestone',
    done: m.done,
  }));

export const goalSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  title: safeText(1, 100),
  pillar: z.string().regex(SAFE_ID_REGEX),
  targetDate: z.string().regex(ISO_DATE_REGEX),
  xpReward: z.coerce.number().int().min(0).max(1000).optional(),
  milestones: z.array(milestoneSchema).max(30).default([]),
  status: z.enum(['active', 'completed']).default('active'),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
});

export const benchmarkSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  pillar: z.string().regex(SAFE_ID_REGEX),
  metric: safeText(1, 100),
  unit: safeText(1, 20).default('hrs'),
  current: z.coerce.number().min(0).max(100000),
  target: z.coerce.number().min(1).max(100000),
  actionStep: safeText(0, 160).default(''),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
});

export const settingsSchema = z.object({
  displayName: safeText(1, 60).optional(),
  handle: safeText(1, 40).optional(),
  squadName: safeText(1, 50).optional(),
  theme: z.enum(['light', 'dark']).default('dark'),
  dailyXpTarget: z.coerce.number().int().min(50).max(2000).default(240),
  primaryPractice: z.enum(['calisthenics', 'yoga', 'both']).default('both'),
  activePillars: z.array(safeIdSchema).max(20).default([]),
  pillarConfigs: pillarConfigsRecordSchema.default({}),
  nudgeNotifications: z.boolean().default(true),
  compactSidebar: z.boolean().default(false),
  timezone: safeText(1, 64).optional(),
});

export const todoSchema = z.object({
  id: z.string().regex(SAFE_ID_REGEX),
  title: safeText(1, 140),
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).default('daily'),
  pillar: z.string().regex(SAFE_ID_REGEX).default('productivity'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  done: z.boolean().default(false),
  dueDate: z.string().regex(ISO_DATE_REGEX).optional(),
  scheduledTime: z.string().regex(TIME_24H_REGEX).optional(),
  notes: safeText(0, 300).optional(),
  monthKey: z.string().regex(MONTH_KEY_REGEX).optional(),
});

export const todoPatchSchema = z.object({
  title: safeText(1, 140).optional(),
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  done: z.boolean().optional(),
  dueDate: z.union([z.string().regex(ISO_DATE_REGEX), z.literal(''), z.null()]).optional(),
  scheduledTime: z.union([z.string().regex(TIME_24H_REGEX), z.literal(''), z.null()]).optional(),
  notes: z.union([safeText(0, 300), z.null()]).optional(),
  monthKey: z.union([z.string().regex(MONTH_KEY_REGEX), z.literal(''), z.null()]).optional(),
});

export const reorderIdsSchema = z.object({
  orderedIds: z.array(z.string().regex(SAFE_ID_REGEX)).min(1).max(1000),
});

export const carryForwardTodosSchema = z.object({
  fromDate: z.string().regex(ISO_DATE_REGEX),
  toDate: z.string().regex(ISO_DATE_REGEX),
});

export const clearCompletedTodosSchema = z.object({
  horizon: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'lifetime']).optional(),
  dateKey: z.string().regex(ISO_DATE_REGEX).optional(),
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

export const copyMonthSchema = z.object({
  fromMonth: z.string().regex(MONTH_KEY_REGEX),
  toMonth: z.string().regex(MONTH_KEY_REGEX),
  items: z
    .array(
      z.object({
        sourceId: z.string().regex(SAFE_ID_REGEX),
        newId: z.string().regex(SAFE_ID_REGEX),
      })
    )
    .max(100)
    .optional(),
});

export const goalPatchSchema = z.object({
  title: safeText(1, 100).optional(),
  pillar: z.string().regex(SAFE_ID_REGEX).optional(),
  targetDate: z.string().regex(ISO_DATE_REGEX).optional(),
  milestones: z.array(milestoneSchema).max(30).optional(),
});

export const benchmarkPatchSchema = z.object({
  current: z.coerce.number().min(0).max(100000).optional(),
  target: z.coerce.number().min(1).max(100000).optional(),
  actionStep: safeText(0, 160).optional(),
});

export const settingsPatchSchema = settingsSchema.partial();

export const deletePillarSchema = z.object({
  fallbackPillar: safeIdSchema,
  activePillars: z.array(safeIdSchema).min(1).max(20),
  pillarConfigs: pillarConfigsRecordSchema,
});

export const workspaceSchema = z.object({
  state: z.object({
    habits: z.array(habitSchema).max(1000).default([]),
    workouts: z.array(workoutSchema).max(1000).default([]),
    goals: z.array(goalSchema).max(500).default([]),
    benchmarks: z.array(benchmarkSchema).max(500).default([]),
    todos: z.array(todoSchema).max(2000).default([]),
    settings: settingsSchema.optional(),
  }),
});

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

export const avatarUploadSchema = z.object({
  filename: safeText(1, 80),
  contentType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  dataBase64: z.string().min(1).max(3 * 1024 * 1024),
});

export const fileUploadSchema = z.object({
  filename: safeText(1, 80),
  contentType: z.enum([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'text/plain',
    'application/json',
    'application/pdf',
  ]),
  dataBase64: z.string().min(1).max(6 * 1024 * 1024),
  kind: z.enum(['avatar', 'attachment', 'workout-media']).default('attachment'),
});

export function verifyBufferSignature(buffer: Buffer, contentType: string): boolean {
  if (buffer.length === 0) return false;
  switch (contentType) {
    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/gif':
      return (
        buffer.subarray(0, 6).toString('ascii') === 'GIF87a' ||
        buffer.subarray(0, 6).toString('ascii') === 'GIF89a'
      );
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case 'application/json': {
      try {
        JSON.parse(buffer.toString('utf8'));
        return true;
      } catch {
        return false;
      }
    }
    case 'text/plain': {
      // Reject binary control bytes (note: always serve plain-text uploads as attachments with nosniff)
      const sample = buffer.toString('utf8');
      return !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(sample);
    }
    default:
      return false;
  }
}
