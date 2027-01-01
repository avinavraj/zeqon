import { WEEKLY_PLAN_KEY } from '../../lib/storageKeys';

const STORAGE_KEY = WEEKLY_PLAN_KEY;

export type DayPlanType =
  | 'calisthenics'
  | 'yoga'
  | 'cardio'
  | 'recovery'
  | 'rest'
  | 'unset';

export interface DayPlanEntry {
  type: DayPlanType;
  label?: string;
  templateId?: string;
}

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Mon ... 6 = Sun
export type WeeklyPlanMap = Record<WeekdayIndex, DayPlanEntry>;

export const WEEKDAY_LABELS: ReadonlyArray<{
  index: WeekdayIndex;
  short: string;
  full: string;
}> = [
  { index: 0, short: 'Mon', full: 'Monday' },
  { index: 1, short: 'Tue', full: 'Tuesday' },
  { index: 2, short: 'Wed', full: 'Wednesday' },
  { index: 3, short: 'Thu', full: 'Thursday' },
  { index: 4, short: 'Fri', full: 'Friday' },
  { index: 5, short: 'Sat', full: 'Saturday' },
  { index: 6, short: 'Sun', full: 'Sunday' },
];

export const DAY_PLAN_META: Record<
  DayPlanType,
  { label: string; short: string; defaultSub: string }
> = {
  calisthenics: {
    label: 'Calisthenics',
    short: 'Strength',
    defaultSub: 'Pull / Push / Skills',
  },
  yoga: {
    label: 'Yoga / Mobility',
    short: 'Yoga',
    defaultSub: 'Guided flow & breath',
  },
  cardio: {
    label: 'Cardio / Walk',
    short: 'Cardio',
    defaultSub: 'Run, bike, zone 2, or walk',
  },
  recovery: {
    label: 'Active Recovery',
    short: 'Recovery',
    defaultSub: 'Light stretch & decompression',
  },
  rest: {
    label: 'Rest Day',
    short: 'Rest',
    defaultSub: 'Full recovery (or light cardio)',
  },
  unset: {
    label: 'Unset',
    short: '—',
    defaultSub: 'Tap Edit to schedule',
  },
};

export function createEmptyWeeklyPlan(): WeeklyPlanMap {
  return {
    0: { type: 'unset' },
    1: { type: 'unset' },
    2: { type: 'unset' },
    3: { type: 'unset' },
    4: { type: 'unset' },
    5: { type: 'unset' },
    6: { type: 'unset' },
  };
}

export function getTodayWeekdayIndex(date: Date = new Date()): WeekdayIndex {
  const jsDay = date.getDay(); // 0=Sun..6=Sat
  return (jsDay === 0 ? 6 : jsDay - 1) as WeekdayIndex;
}

export function readWeeklyPlan(): WeeklyPlanMap {
  const base = createEmptyWeeklyPlan();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return base;
    }
    const map = parsed as Partial<Record<string, DayPlanEntry>>;
    for (let i = 0; i < 7; i++) {
      const entry = map[String(i)];
      if (
        entry &&
        typeof entry.type === 'string' &&
        Object.prototype.hasOwnProperty.call(DAY_PLAN_META, entry.type)
      ) {
        base[i as WeekdayIndex] = {
          type: entry.type as DayPlanType,
          label:
            typeof entry.label === 'string' && entry.label.trim()
              ? entry.label.trim().slice(0, 60)
              : undefined,
          templateId:
            typeof entry.templateId === 'string' && entry.templateId
              ? entry.templateId
              : undefined,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return base;
}

export function saveWeeklyPlan(plan: WeeklyPlanMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // ignore storage errors
  }
}
