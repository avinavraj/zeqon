import {
  EPOCH_MONTH_KEY,
  FIXED_GOAL_XP,
  getFixedWorkoutXp,
} from '../../../../shared/constants';

export const DEFAULT_ACTIVE_PILLARS = [
  'physical',
  'mental',
  'business',
  'skill',
  'discipline',
  'productivity',
] as const;

export interface RawWorkoutRow {
  id: string;
  title: string;
  category: string;
  pillar: string;
  date_iso: string;
  duration_min: number;
  intensity: string;
  xp_earned: number;
  exercises: unknown[];
  notes: string | null;
}

export interface RawGoalRow {
  id: string;
  title: string;
  pillar: string;
  target_date: string;
  xp_reward: number;
  milestones: unknown[];
  status: string;
  month_key: string;
}

export interface RawBenchmarkRow {
  id: string;
  pillar: string;
  metric: string;
  unit: string;
  current_value: number;
  target_value: number;
  action_step: string;
  month_key: string;
  goal_id: string | null;
}

export interface RawTodoRow {
  id: string;
  title: string;
  horizon: string;
  pillar: string;
  priority: string;
  done: boolean;
  due_date: string | null;
  scheduled_time: string | null;
  notes: string | null;
  month_key: string | null;
  goal_id: string | null;
}

export interface RawCalibrationRow {
  date_key: string;
  morning_intention: string | null;
  non_negotiable_todo_id: string | null;
  evening_energy: number | null;
  evening_mood: number | null;
  evening_reflection: string | null;
  sleep_hours: number | null;
  updated_at: string;
}

export function pushToGroupMap<T>(
  map: Map<string, T[]>,
  key: string,
  value: T
): void {
  const arr = map.get(key);
  if (arr) {
    arr.push(value);
  } else {
    map.set(key, [value]);
  }
}

export function mapWorkoutRow(w: RawWorkoutRow) {
  return {
    id: w.id,
    title: w.title,
    category: w.category as 'calisthenics' | 'yoga',
    pillar: w.pillar,
    dateISO: w.date_iso,
    durationMin: w.duration_min,
    intensity: w.intensity,
    xpEarned: getFixedWorkoutXp(w.intensity),
    exercises: Array.isArray(w.exercises) ? w.exercises : [],
    notes: w.notes || undefined,
  };
}

export function mapGoalRow(
  g: RawGoalRow,
  opts?: { clampEpochMonth?: boolean }
) {
  const ms = Array.isArray(g.milestones)
    ? (g.milestones as Array<{ done?: boolean }>)
    : [];
  const allDone = ms.length > 0 && ms.every((m) => Boolean(m?.done));
  return {
    id: g.id,
    title: g.title,
    pillar: g.pillar,
    targetDate: g.target_date,
    xpReward: FIXED_GOAL_XP,
    milestones: Array.isArray(g.milestones) ? g.milestones : [],
    status: allDone ? 'completed' : 'active',
    monthKey:
      opts?.clampEpochMonth && g.month_key < EPOCH_MONTH_KEY
        ? EPOCH_MONTH_KEY
        : g.month_key,
  };
}

export function mapBenchmarkRow(
  b: RawBenchmarkRow,
  opts?: { clampEpochMonth?: boolean }
) {
  return {
    id: b.id,
    pillar: b.pillar,
    metric: b.metric,
    unit: b.unit,
    current: b.current_value,
    target: b.target_value,
    actionStep: b.action_step,
    monthKey:
      opts?.clampEpochMonth && b.month_key < EPOCH_MONTH_KEY
        ? EPOCH_MONTH_KEY
        : b.month_key,
    goalId: b.goal_id || undefined,
  };
}

export function mapTodoRow(t: RawTodoRow) {
  return {
    id: t.id,
    title: t.title,
    horizon: t.horizon,
    pillar: t.pillar,
    priority: t.priority,
    done: Boolean(t.done),
    dueDate: t.due_date || undefined,
    scheduledTime: t.scheduled_time || undefined,
    notes: t.notes || undefined,
    monthKey: t.month_key || undefined,
    goalId: t.goal_id || undefined,
  };
}

export function mapCalibrationRow(c: RawCalibrationRow) {
  return {
    dateKey: c.date_key,
    morningIntention: c.morning_intention || undefined,
    nonNegotiableTodoId: c.non_negotiable_todo_id || undefined,
    eveningEnergy: c.evening_energy ?? undefined,
    eveningMood: c.evening_mood ?? undefined,
    eveningReflection: c.evening_reflection || undefined,
    sleepHours: c.sleep_hours ?? undefined,
    updatedAt: c.updated_at,
  };
}
