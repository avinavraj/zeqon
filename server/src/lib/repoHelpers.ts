import { query } from './db';
import { isValidIsoDate, MONTH_KEY_REGEX } from './validationHelpers';
import { EPOCH_MONTH_KEY } from '../../../shared/constants';
import {
  monthKeyFromDate,
  safeTimeZone,
  shiftMonthKey,
  toMonthKeyInTimeZone,
} from '../../../shared/dateUtils';

export interface DbQueryable {
  query: <T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    params?: unknown[]
  ) => Promise<{ rows: T[]; rowCount: number | null }>;
}

export async function getUserTimeZone(
  uid: string,
  db?: DbQueryable
): Promise<string | null> {
  const res = db
    ? await db.query<{ timezone: string | null }>(
        'SELECT timezone FROM user_settings WHERE user_id = $1 LIMIT 1',
        [uid]
      )
    : await query<{ timezone: string | null }>(
        'SELECT timezone FROM user_settings WHERE user_id = $1 LIMIT 1',
        [uid]
      );
  return safeTimeZone(res.rows[0]?.timezone);
}

export function resolveMonthKey(
  raw?: string | null,
  fallbackDate?: string | null,
  timeZone?: string | null
): string {
  const currentMonth = toMonthKeyInTimeZone(new Date(), timeZone ?? 'UTC');
  const fallbackDay = fallbackDate ? fallbackDate.slice(0, 10) : '';
  const candidate =
    raw && MONTH_KEY_REGEX.test(raw)
      ? raw
      : fallbackDay && isValidIsoDate(fallbackDay)
        ? monthKeyFromDate(fallbackDay)
        : currentMonth;
  const maxMonth = shiftMonthKey(currentMonth, 1);
  if (candidate < EPOCH_MONTH_KEY) return EPOCH_MONTH_KEY;
  if (candidate > maxMonth) return maxMonth;
  return candidate;
}

const ALLOWED_ENTITY_TABLES = new Set([
  'todos',
  'habits',
  'workouts',
  'goals',
  'benchmarks',
  'focus_sessions',
  'habit_triggers',
  'urge_surfs',
  'workout_templates',
]);

export type OwnedEntityTable =
  | 'todos'
  | 'habits'
  | 'workouts'
  | 'goals'
  | 'benchmarks'
  | 'focus_sessions'
  | 'habit_triggers'
  | 'urge_surfs'
  | 'workout_templates';

export async function assertIdOwnedOrAvailable(
  table: OwnedEntityTable,
  id: string,
  uid: string
): Promise<boolean> {
  if (!ALLOWED_ENTITY_TABLES.has(table)) {
    throw new Error('Invalid entity table.');
  }
  const res = await query<{ user_id: string }>(
    `SELECT user_id FROM ${table} WHERE id = $1 LIMIT 1`,
    [id]
  );
  const owner = res.rows[0]?.user_id;
  return !owner || owner === uid;
}

export async function isEntityOwnedByUser(
  table: OwnedEntityTable,
  id: string,
  uid: string,
  db?: DbQueryable
): Promise<boolean> {
  if (!ALLOWED_ENTITY_TABLES.has(table)) {
    throw new Error('Invalid entity table.');
  }
  const res = db
    ? await db.query<{ id: string }>(
        `SELECT id FROM ${table} WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [id, uid]
      )
    : await query<{ id: string }>(
        `SELECT id FROM ${table} WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [id, uid]
      );
  return (res.rowCount ?? 0) > 0;
}

export function normalizeHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 29);
  return `@${cleaned || 'user'}`;
}
