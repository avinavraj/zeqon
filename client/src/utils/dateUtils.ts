/** Format a Date as local YYYY-MM-DD */
export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Local YYYY-MM key for current calendar month & year */
export function toMonthKey(date: Date = new Date()): string {
  return toDateKey(date).slice(0, 7);
}

/** Human-readable month & year label, e.g. "December 2026" */
export function formatMonthYear(date: Date = new Date()): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

/** Rolling 7 days ending today: oldest -> today */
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
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    days.push({
      key: toDateKey(d),
      shortLabel:
        offset === 0
          ? 'Today'
          : d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: d.getDate(),
      isToday: offset === 0,
    });
  }
  return days;
}

/** All dates in the given calendar month (1..daysInMonth) */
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
    out.push({
      key: toDateKey(d),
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
  if (completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  const todayKey = toDateKey(today);
  const startOffset = set.has(todayKey) ? 0 : 1;

  let streak = 0;
  for (let offset = startOffset; offset < 3650; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    if (set.has(toDateKey(d))) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}
