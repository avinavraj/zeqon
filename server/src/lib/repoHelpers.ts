import { query } from './db';
import { isValidIsoDate, MONTH_KEY_REGEX } from './validationHelpers';
import { EPOCH_MONTH_KEY } from '../../../shared/constants';
import {
  monthKeyFromDate,
  shiftMonthKey,
  toMonthKey,
} from '../../../shared/dateUtils';

export function resolveMonthKey(
  raw?: string | null,
  fallbackDate?: string | null
): string {
  const fallbackDay = fallbackDate ? fallbackDate.slice(0, 10) : '';
  const candidate =
    raw && MONTH_KEY_REGEX.test(raw)
      ? raw
      : fallbackDay && isValidIsoDate(fallbackDay)
        ? monthKeyFromDate(fallbackDay)
        : toMonthKey();
  const maxMonth = shiftMonthKey(toMonthKey(), 1);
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

export async function assertIdOwnedOrAvailable(
  table:
    | 'todos'
    | 'habits'
    | 'workouts'
    | 'goals'
    | 'benchmarks'
    | 'focus_sessions'
    | 'habit_triggers'
    | 'urge_surfs'
    | 'workout_templates',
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
