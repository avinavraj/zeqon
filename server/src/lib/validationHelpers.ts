import { z } from 'zod';

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
export const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
export const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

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

export function validIdParam(raw: unknown): string | null {
  const s = String(raw || '');
  return SAFE_ID_REGEX.test(s) && !RESERVED_KEYS.has(s) ? s : null;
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

export const strictNumber = (opts?: { int?: boolean; min?: number; max?: number }) =>
  z
    .preprocess((v) => {
      if (typeof v === 'number') return v;
      if (typeof v === 'string') {
        const trimmed = v.trim();
        if (!trimmed) return Number.NaN;
        return Number(trimmed);
      }
      return Number.NaN;
    }, z.number().finite())
    .refine(
      (n) => (opts?.int ? Number.isInteger(n) : true),
      'Must be a whole number.'
    )
    .refine(
      (n) => (opts?.min !== undefined ? n >= opts.min : true),
      `Must be at least ${opts?.min}.`
    )
    .refine(
      (n) => (opts?.max !== undefined ? n <= opts.max : true),
      `Must be at most ${opts?.max}.`
    );

export const safeText = (min: number, max: number) =>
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

export const reorderIdsSchema = z
  .object({
    orderedIds: z
      .array(safeIdSchema)
      .min(1)
      .max(1000)
      .refine((ids) => new Set(ids).size === ids.length, 'Duplicate IDs are not allowed.'),
  })
  .strict();

export const copyMonthSchema = z
  .object({
    fromMonth: z.string().regex(MONTH_KEY_REGEX),
    toMonth: z.string().regex(MONTH_KEY_REGEX),
    items: z
      .array(
        z
          .object({
            sourceId: safeIdSchema,
            newId: safeIdSchema,
          })
          .strict()
      )
      .max(100)
      .optional(),
  })
  .strict()
  .refine((v) => v.fromMonth !== v.toMonth, 'Source and target months must differ.');
