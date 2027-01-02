import { z } from 'zod';
import { safeTimeZone } from '../../../../shared/dateUtils';
import {
  HEX_COLOR_REGEX,
  safeIdSchema,
  safeText,
  strictNumber,
} from '../../lib/validationHelpers';

export const pillarConfigSchema = z
  .object({
    label: safeText(1, 40),
    shortLabel: safeText(1, 8),
    color: z.string().regex(HEX_COLOR_REGEX).default('#2081f9'),
    description: safeText(0, 160).default('Custom pillar.'),
  })
  .strict();

const RESERVED_PILLAR_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const pillarConfigsRecordSchema = z
  .custom<Record<string, unknown>>(
    (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v)),
    'Invalid pillarConfigs object.'
  )
  .refine(
    (obj) =>
      Object.getOwnPropertyNames(obj).every((k) => !RESERVED_PILLAR_KEYS.has(k)),
    'Reserved pillar key not allowed.'
  )
  .pipe(
    z
      .record(safeIdSchema, pillarConfigSchema)
      .refine((obj) => Object.keys(obj).length <= 20, 'Maximum 20 pillars allowed.')
  );

const safeHttpUrlSchema = z
  .string()
  .trim()
  .min(1, 'URL is required.')
  .max(300, 'URL must be 300 characters or fewer.')
  .transform((raw, ctx) => {
    try {
      const parsed = new URL(raw);
      if (
        parsed.protocol !== 'https:' ||
        parsed.username ||
        parsed.password ||
        parsed.hostname === 'localhost' ||
        !parsed.hostname.includes('.')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Only valid public https:// links are allowed.',
        });
        return z.NEVER;
      }
      return parsed.toString();
    } catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Only valid public https:// links are allowed.',
      });
      return z.NEVER;
    }
  });

export const socialLinkSchema = z
  .object({
    label: safeText(1, 24),
    url: safeHttpUrlSchema,
  })
  .strict();

export const settingsSchema = z
  .object({
    displayName: safeText(1, 60).optional(),
    handle: safeText(1, 40).optional(),
    squadName: safeText(1, 50).optional(),
    theme: z.enum(['light', 'dark']).default('dark'),
    dailyXpTarget: strictNumber({ int: true, min: 50, max: 2000 }).default(240),
    primaryPractice: z.enum(['calisthenics', 'yoga', 'both']).default('both'),
    activePillars: z.array(safeIdSchema).max(20).default([]),
    pillarConfigs: pillarConfigsRecordSchema.default({}),
    nudgeNotifications: z.boolean().default(true),
    compactSidebar: z.boolean().default(false),
    timezone: z
      .union([
        safeText(1, 64).refine(
          (tz) => safeTimeZone(tz) !== null,
          'Invalid IANA timezone identifier.'
        ),
        z.literal(''),
        z.null(),
      ])
      .optional(),
    bio: safeText(0, 400).optional(),
    socialLinks: z.array(socialLinkSchema).max(6, 'Maximum 6 quick links allowed.').optional(),
  })
  .strict();

export const settingsPatchSchema = settingsSchema.partial().strict();

export const deletePillarSchema = z
  .object({
    fallbackPillar: safeIdSchema,
    activePillars: z.array(safeIdSchema).min(1).max(20),
    pillarConfigs: pillarConfigsRecordSchema,
  })
  .strict();
