import { z } from 'zod';
import {
  HEX_COLOR_REGEX,
  safeIdSchema,
  safeText,
} from '../../lib/validationHelpers';

export const pillarConfigSchema = z.object({
  label: safeText(1, 40),
  shortLabel: safeText(1, 8),
  color: z.string().regex(HEX_COLOR_REGEX).default('#2081f9'),
  description: safeText(0, 160).default('Custom pillar.'),
});

export const pillarConfigsRecordSchema = z
  .record(safeIdSchema, pillarConfigSchema)
  .refine((obj) => Object.keys(obj).length <= 20, 'Maximum 20 pillars allowed.');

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

export const settingsPatchSchema = settingsSchema.partial();

export const deletePillarSchema = z.object({
  fallbackPillar: safeIdSchema,
  activePillars: z.array(safeIdSchema).min(1).max(20),
  pillarConfigs: pillarConfigsRecordSchema,
});
