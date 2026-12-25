import { EPOCH_START_KEY } from './constants';

/** Format a Date as local YYYY-MM-DD */
export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Tomorrow in local YYYY-MM-DD (used as upper tolerance bound across timezones) */
export function tomorrowDateKey(date: Date = new Date()): string {
  return toDateKey(
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
  );
}

/** Local YYYY-MM key for current calendar month & year */
export function toMonthKey(date: Date = new Date()): string {
  return toDateKey(date).slice(0, 7);
}

/** Human-readable month & year label, e.g. "December 2026" */
export function formatMonthYear(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/** Rolling window (up to 7 days ending today), never earlier than EPOCH_START_KEY */
export function getRolling7Days(today: Date = new Date()): Array<{
  key: string;
  shortLabel: string;
  dayNum: number;
  isToday: boolean;
}> {
  const days: Array<{
    key: string;
    shortLabel: string;
    dayNum: number;
    isToday: boolean;
  }> = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - offset
    );
    const key = toDateKey(d);
    if (key < EPOCH_START_KEY) continue;
    days.push({
      key,
      shortLabel:
        offset === 0
          ? 'Today'
          : d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: d.getDate(),
      isToday: offset === 0,
    });
  }
  if (days.length === 0) {
    days.push({
      key: toDateKey(today),
      shortLabel: 'Today',
      dayNum: today.getDate(),
      isToday: true,
    });
  }
  return days;
}

/** Active dates in the given calendar month (starting from EPOCH_START_KEY) */
export function getCalendarMonthDays(date: Date = new Date()): Array<{
  key: string;
  dayNum: number;
  isToday: boolean;
  isFuture: boolean;
}> {
  const year = date.getFullYear();
  const month = date.getMonth();
  const total = new Date(year, month + 1, 0).getDate();
  const todayNum = date.getDate();
  const out: Array<{
    key: string;
    dayNum: number;
    isToday: boolean;
    isFuture: boolean;
  }> = [];

  for (let day = 1; day <= total; day++) {
    const d = new Date(year, month, day);
    const key = toDateKey(d);
    if (key < EPOCH_START_KEY) continue;
    out.push({
      key,
      dayNum: day,
      isToday: day === todayNum,
      isFuture: day > todayNum,
    });
  }
  return out;
}

/** Compute consecutive streak ending today (or yesterday if today isn't checked yet) */
export function computeStreakFromDates(
  completedDates: string[],
  today: Date = new Date()
): number {
  const validDates = completedDates.filter((d) => d >= EPOCH_START_KEY);
  if (validDates.length === 0) return 0;
  const set = new Set(validDates);
  const todayKey = toDateKey(today);
  if (todayKey < EPOCH_START_KEY) return 0;
  const startOffset = set.has(todayKey) ? 0 : 1;

  let streak = 0;
  for (let offset = startOffset; offset < 3650; offset++) {
    const d = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - offset
    );
    const key = toDateKey(d);
    if (key < EPOCH_START_KEY) break;
    if (set.has(key)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

/** Enumerate YYYY-MM-DD calendar dates strictly in [startKey, endExclusiveKey) */
export function getActiveDatesBetween(
  startKey: string,
  endExclusiveKey: string
): string[] {
  const effectiveStart =
    startKey > EPOCH_START_KEY ? startKey : EPOCH_START_KEY;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(effectiveStart) ||
    effectiveStart >= endExclusiveKey
  ) {
    return [];
  }
  const [y, m, d] = effectiveStart.split('-').map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d));
  const out: string[] = [];
  for (let i = 0; i < 1095; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if (key >= endExclusiveKey) break;
    out.push(key);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

/** Compute effective missed dates (>= max(EPOCH_START_KEY, createdAt) and <= todayKey) */
export function getHabitEffectiveMissDates(opts: {
  completedDates?: string[];
  missedDates?: string[];
  createdAt?: string;
  todayKey?: string;
}): string[] {
  const tKey = opts.todayKey ?? toDateKey();
  const activeStart =
    opts.createdAt && opts.createdAt > EPOCH_START_KEY
      ? opts.createdAt
      : EPOCH_START_KEY;
  const completedSet = new Set(
    (opts.completedDates ?? []).filter((d) => d >= EPOCH_START_KEY)
  );
  const missedSet = new Set<string>();

  for (const dt of opts.missedDates ?? []) {
    if (dt >= activeStart && dt <= tKey && !completedSet.has(dt)) {
      missedSet.add(dt);
    }
  }

  for (const pastKey of getActiveDatesBetween(activeStart, tKey)) {
    if (!completedSet.has(pastKey)) {
      missedSet.add(pastKey);
    }
  }

  return Array.from(missedSet).sort();
}

/** Parse a local YYYY-MM-DD key into a local Date at midnight */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Shift a local YYYY-MM-DD key forward or backward by `delta` calendar days */
export function addDaysToKey(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

/** Format 24-hour HH:MM into 12-hour AM/PM display text */
export function formatTime12h(hhmm?: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${period}`;
}
