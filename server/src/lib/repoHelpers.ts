import { query } from './db';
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
  const candidate =
    raw && /^\d{4}-\d{2}$/.test(raw)
      ? raw
      : fallbackDate && /^\d{4}-\d{2}-\d{2}/.test(fallbackDate)
        ? monthKeyFromDate(fallbackDate)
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
