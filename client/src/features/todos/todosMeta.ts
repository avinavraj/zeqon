import { TodoHorizon, TodoItem, TodoPriority } from '../../types/zeqon';
import { parseDateKey, toDateKey } from '../../../../shared/dateUtils';

export const HORIZONS: Array<{ id: TodoHorizon; label: string; hint: string }> = [
  { id: 'daily', label: 'Daily', hint: "Today's execution & day logs" },
  { id: 'weekly', label: 'Weekly', hint: 'This week’s targets' },
  { id: 'monthly', label: 'Monthly', hint: '30-day deliverables' },
  { id: 'yearly', label: 'Yearly', hint: 'Annual milestones' },
  { id: 'lifetime', label: 'Lifetime', hint: 'Someday & life list' },
];

export const PRIORITY_META: Record<
  TodoPriority,
  { label: string; badgeClass: string; rank: number }
> = {
  high: {
    label: 'High',
    badgeClass: 'text-zeqon-warm bg-zeqon-warm/10 border-zeqon-warm/25',
    rank: 0,
  },
  medium: {
    label: 'Med',
    badgeClass: 'text-zeqon-accent bg-zeqon-accent/10 border-zeqon-accent/25',
    rank: 1,
  },
  low: {
    label: 'Low',
    badgeClass: 'text-zeqon-muted bg-white/5 border-white/10',
    rank: 2,
  },
};

export const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface DateDescriptor {
  badge: string;
  tone: 'accent' | 'emerald' | 'muted';
  full: string;
  short: string;
  weekday: string;
}

export function getDateDescriptor(
  dateKey: string,
  todayKey: string,
  tomorrowKey: string,
  yesterdayKey: string
): DateDescriptor {
  const dt = parseDateKey(dateKey);
  const full = dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const short = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });

  if (dateKey === todayKey) return { badge: 'Today', tone: 'accent', full, short, weekday };
  if (dateKey === tomorrowKey) return { badge: 'Tomorrow', tone: 'emerald', full, short, weekday };
  if (dateKey === yesterdayKey) return { badge: 'Yesterday', tone: 'muted', full, short, weekday };
  if (dateKey < todayKey) return { badge: 'Past Log', tone: 'muted', full, short, weekday };
  return { badge: 'Planned', tone: 'emerald', full, short, weekday };
}

export function buildMonthGrid(monthCursor: Date): Array<{
  dateKey: string;
  dayNum: number;
  inCurrentMonth: boolean;
}> {
  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = firstDayOfMonth.getDay();
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells: Array<{
    dateKey: string;
    dayNum: number;
    inCurrentMonth: boolean;
  }> = [];

  for (let i = 0; i < totalCells; i++) {
    const d = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      dateKey: toDateKey(d),
      dayNum: d.getDate(),
      inCurrentMonth: d.getMonth() === month,
    });
  }
  return cells;
}

export function sortAgendaTodos(list: TodoItem[]): TodoItem[] {
  return [...list].sort((a, b) => {
    const aHasTime = Boolean(a.scheduledTime);
    const bHasTime = Boolean(b.scheduledTime);
    if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
    if (a.scheduledTime && b.scheduledTime && a.scheduledTime !== b.scheduledTime) {
      return a.scheduledTime.localeCompare(b.scheduledTime);
    }
    if (a.done !== b.done) return a.done ? 1 : -1;
    const pDiff = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
    if (pDiff !== 0) return pDiff;
    return a.title.localeCompare(b.title);
  });
}
