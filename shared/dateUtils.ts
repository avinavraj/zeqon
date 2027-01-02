import { EPOCH_START_KEY } from './constants';

/** Format a Date as local YYYY-MM-DD */
export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Validate an IANA timezone string, returning null if empty or invalid */
export function safeTimeZone(tz: string | null | undefined): string | null {
  if (!tz || typeof tz !== 'string') return null;
  const trimmed = tz.trim();
  if (!trimmed) return null;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return trimmed;
  } catch {
    return null;
  }
}

/** Format a Date as YYYY-MM-DD in the given IANA timezone (falling back to local) */
export function toDateKeyInTimeZone(
  date: Date = new Date(),
  timeZone?: string | null
): string {
  const validTz = safeTimeZone(timeZone);
  if (!validTz) return toDateKey(date);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: validTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fall through to local date
  }
  return toDateKey(date);
}

/** Format a Date as YYYY-MM in the given IANA timezone (falling back to local) */
export function toMonthKeyInTimeZone(
  date: Date = new Date(),
  timeZone?: string | null
): string {
  return toDateKeyInTimeZone(date, timeZone).slice(0, 7);
}

/** Build a local noon Date object representing a YYYY-MM-DD calendar date key */
export function dateFromKey(dateKey: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return new Date();
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return new Date();
  }
  return dt;
}

/** Tomorrow in local YYYY-MM-DD (used as upper tolerance bound across timezones) */
export function tomorrowDateKey(date: Date = new Date()): string {
  return toDateKey(
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)
  );
}

/** Tomorrow in explicit UTC YYYY-MM-DD (server upper bound independent of host OS timezone) */
export function utcTomorrowDateKey(date: Date = new Date()): string {
  return addDaysToKey(toDateKeyInTimeZone(date, 'UTC'), 1);
}

/** Local YYYY-MM key for current calendar month & year */
export function toMonthKey(date: Date = new Date()): string {
  return toDateKey(date).slice(0, 7);
}

/** Extract YYYY-MM month key from a YYYY-MM-DD date key */
export function monthKeyFromDate(dateKey: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(dateKey) ? dateKey.slice(0, 7) : toMonthKey();
}

/** Parse a YYYY-MM key into a local Date at the 1st of that month */
export function parseMonthKey(monthKey: string): Date {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  }
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1);
}

/** Shift a YYYY-MM key forward or backward by `delta` calendar months */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const dt = parseMonthKey(monthKey);
  dt.setMonth(dt.getMonth() + delta);
  return toMonthKey(dt);
}

/** Inclusive start and end YYYY-MM-DD bounds for a YYYY-MM month key */
export function getMonthBounds(monthKey: string): {
  start: string;
  end: string;
  daysInMonth: number;
} {
  const dt = parseMonthKey(monthKey);
  const year = dt.getFullYear();
  const month = dt.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const mStr = String(month + 1).padStart(2, '0');
  const dStr = String(daysInMonth).padStart(2, '0');
  return {
    start: `${year}-${mStr}-01`,
    end: `${year}-${mStr}-${dStr}`,
    daysInMonth,
  };
}

/** Human-readable month & year label from a YYYY-MM key, e.g. "January 2027" */
export function formatMonthKeyLabel(monthKey: string): string {
  return parseMonthKey(monthKey).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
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
    const floor = dateFromKey(EPOCH_START_KEY);
    days.push({
      key: EPOCH_START_KEY,
      shortLabel: toDateKey(today) === EPOCH_START_KEY ? 'Today' : floor.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: floor.getDate(),
      isToday: toDateKey(today) === EPOCH_START_KEY,
    });
  }
  return days;
}

/** Rolling window (up to 7 days ending today), restricted strictly to today's calendar month */
export function getCurrentMonthRolling7Days(today: Date = new Date()): Array<{
  key: string;
  shortLabel: string;
  dayNum: number;
  isToday: boolean;
}> {
  const monthPrefix = toMonthKey(today);
  const full = getRolling7Days(today);
  const filtered = full.filter((d) => d.key.startsWith(monthPrefix));
  return filtered.length > 0 ? filtered : [full[full.length - 1]];
}

/** Active dates in the given calendar month (starting from EPOCH_START_KEY) */
export function getCalendarMonthDays(
  monthOrDate: Date | string = new Date(),
  today: Date = new Date()
): Array<{
  key: string;
  dayNum: number;
  isToday: boolean;
  isFuture: boolean;
}> {
  const target =
    typeof monthOrDate === 'string' ? parseMonthKey(monthOrDate) : monthOrDate;
  const year = target.getFullYear();
  const month = target.getMonth();
  const total = new Date(year, month + 1, 0).getDate();
  const todayKey = toDateKey(today);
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
      isToday: key === todayKey,
      isFuture: key > todayKey,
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
    !/^\d{4}-\d{2}-\d{2}$/.test(endExclusiveKey) ||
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

/** Compute effective missed dates strictly bounded within the habit's month window */
export function getHabitEffectiveMissDates(opts: {
  completedDates?: string[];
  missedDates?: string[];
  floorDates?: string[];
  shieldDates?: string[];
  createdAt?: string;
  monthKey?: string;
  todayKey?: string;
}): string[] {
  const tKey = opts.todayKey ?? toDateKey();
  const bounds =
    opts.monthKey && /^\d{4}-\d{2}$/.test(opts.monthKey)
      ? getMonthBounds(opts.monthKey)
      : null;

  const cleanCreated = opts.createdAt ? opts.createdAt.slice(0, 10) : '';
  let activeStart =
    cleanCreated && /^\d{4}-\d{2}-\d{2}$/.test(cleanCreated) && cleanCreated > EPOCH_START_KEY
      ? cleanCreated
      : EPOCH_START_KEY;
  if (bounds && bounds.start > activeStart) {
    activeStart = bounds.start;
  }

  // Never accrue automatic misses past the end of the habit's assigned month
  const activeEnd = bounds && bounds.end < tKey ? bounds.end : tKey;
  if (activeStart > activeEnd) {
    return [];
  }

  const protectedSet = new Set<string>();
  for (const d of opts.completedDates ?? []) {
    if (d >= EPOCH_START_KEY) protectedSet.add(d);
  }
  for (const d of opts.floorDates ?? []) {
    if (d >= EPOCH_START_KEY) protectedSet.add(d);
  }
  for (const d of opts.shieldDates ?? []) {
    if (d >= EPOCH_START_KEY) protectedSet.add(d);
  }
  const missedSet = new Set<string>();

  for (const dt of opts.missedDates ?? []) {
    if (dt >= activeStart && dt <= activeEnd && !protectedSet.has(dt)) {
      missedSet.add(dt);
    }
  }

  // Enumerate completed past days up to (and including activeEnd if month already ended)
  const pastExclusiveEnd =
    bounds && bounds.end < tKey ? addDaysToKey(bounds.end, 1) : tKey;
  for (const pastKey of getActiveDatesBetween(activeStart, pastExclusiveEnd)) {
    if (!protectedSet.has(pastKey)) {
      missedSet.add(pastKey);
    }
  }

  return Array.from(missedSet).sort();
}

/** Parse a local YYYY-MM-DD key into a local Date at noon (DST-safe) */
export function parseDateKey(dateKey: string): Date {
  const clean = dateKey.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return new Date();
  const [y, m, d] = clean.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

/** Shift a YYYY-MM-DD key forward or backward by `delta` calendar days (UTC-safe) */
export function addDaysToKey(dateKey: string, delta: number): string {
  const clean = dateKey.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return toDateKey();
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

/** Format 24-hour HH:MM into 12-hour AM/PM display text */
export function formatTime12h(hhmm?: string): string {
  if (!hhmm || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${period}`;
}
