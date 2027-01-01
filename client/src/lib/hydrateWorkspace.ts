import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_XP,
  getFixedWorkoutXp,
} from '../../../shared/constants';
import {
  computeStreakFromDates,
  getRolling7Days,
  monthKeyFromDate,
  toDateKey,
  toMonthKey,
} from '../../../shared/dateUtils';
import { DEFAULT_PILLAR_CONFIGS, getInitialState } from './seedData';
import type { Goal, TodoItem, ZeqonState } from '../types/zeqon';

/** Normalize server or localStorage workspace state safely on startup/login. */
export function hydrateWorkspaceState(parsed: Partial<ZeqonState>): ZeqonState {
  const fresh = getInitialState();
  const friends = Array.isArray(parsed.friends)
    ? parsed.friends
        .filter((f) => f && typeof f.id === 'string' && !f.id.startsWith('friend-'))
        .map((f) => ({
          ...f,
          monthlyXp: typeof f.monthlyXp === 'number' ? f.monthlyXp : 0,
          weeklyXp: typeof f.weeklyXp === 'number' ? f.weeklyXp : 0,
          totalXp: typeof f.totalXp === 'number' ? f.totalXp : 0,
        }))
    : fresh.friends;

  const rolling = getRolling7Days();
  const todayKey = toDateKey();
  const currentMonthKey = toMonthKey();
  const rawHabitsList = Array.isArray(parsed.habits) ? parsed.habits : null;
  const datesByLineage = new Map<string, Set<string>>();
  if (rawHabitsList) {
    for (const h of rawHabitsList) {
      const lin = h.lineageId || h.id;
      const set = datesByLineage.get(lin) ?? new Set<string>();
      const rawDates = Array.isArray(h.completedDates)
        ? h.completedDates
        : Array.isArray(h.history7d)
          ? rolling.filter((_, i) => h.history7d[i]).map((d) => d.key)
          : [];
      for (const dt of rawDates) {
        if (dt >= EPOCH_START_KEY) set.add(dt);
      }
      for (const dt of Array.isArray(h.floorDates) ? h.floorDates : []) {
        if (dt >= EPOCH_START_KEY) set.add(dt);
      }
      for (const dt of Array.isArray(h.shieldDates) ? h.shieldDates : []) {
        if (dt >= EPOCH_START_KEY) set.add(dt);
      }
      datesByLineage.set(lin, set);
    }
  }

  const hydratedHabits = rawHabitsList
    ? rawHabitsList.map((h) => {
        const rawDates = Array.isArray(h.completedDates)
          ? h.completedDates
          : Array.isArray(h.history7d)
            ? rolling.filter((_, i) => h.history7d[i]).map((d) => d.key)
            : [];
        const completedDates = rawDates.filter((d) => d >= EPOCH_START_KEY);
        const floorDates = (Array.isArray(h.floorDates) ? h.floorDates : []).filter(
          (d) => d >= EPOCH_START_KEY
        );
        const shieldDates = (Array.isArray(h.shieldDates) ? h.shieldDates : []).filter(
          (d) => d >= EPOCH_START_KEY
        );
        const protectedSet = new Set([...completedDates, ...floorDates, ...shieldDates]);
        const rawMissed = Array.isArray(h.missedDates) ? h.missedDates : [];
        const missedDates = rawMissed.filter(
          (d) => d >= EPOCH_START_KEY && !protectedSet.has(d)
        );
        const createdAt =
          h.createdAt && h.createdAt >= EPOCH_START_KEY ? h.createdAt : todayKey;
        const resolvedMonth =
          h.monthKey && /^\d{4}-\d{2}$/.test(h.monthKey)
            ? h.monthKey < EPOCH_MONTH_KEY
              ? EPOCH_MONTH_KEY
              : h.monthKey
            : monthKeyFromDate(createdAt);
        const lineageId = h.lineageId || h.id;
        const lineageDates = Array.from(
          datesByLineage.get(lineageId) ?? protectedSet
        );
        return {
          ...h,
          xp: FIXED_HABIT_XP,
          completedDates,
          floorDates,
          shieldDates,
          missedDates,
          triggers: Array.isArray(h.triggers) ? h.triggers : [],
          urgeSurfs: Array.isArray(h.urgeSurfs) ? h.urgeSurfs : [],
          habitType: h.habitType === 'break' ? ('break' as const) : ('build' as const),
          phase:
            h.phase === 'morning' || h.phase === 'work' || h.phase === 'evening'
              ? h.phase
              : ('anytime' as const),
          createdAt,
          monthKey: resolvedMonth,
          lineageId,
          completedToday: completedDates.includes(todayKey),
          floorToday: floorDates.includes(todayKey),
          shieldToday: shieldDates.includes(todayKey),
          missedToday: missedDates.includes(todayKey),
          history7d: rolling.map((d) => protectedSet.has(d.key)),
          streak:
            lineageDates.length > 0 ? computeStreakFromDates(lineageDates) : 0,
        };
      })
    : fresh.habits;

  const hydratedWorkouts = Array.isArray(parsed.workouts)
    ? parsed.workouts
        .filter((w) => String(w.dateISO || '') >= EPOCH_START_KEY)
        .map((w) => ({
          ...w,
          xpEarned: getFixedWorkoutXp(w.intensity),
        }))
    : fresh.workouts;

  const hydratedGoals = Array.isArray(parsed.goals)
    ? parsed.goals.map((g) => {
        const ms = Array.isArray(g.milestones) ? g.milestones : [];
        const allDone = ms.length > 0 && ms.every((m) => m.done);
        const mk =
          g.monthKey && /^\d{4}-\d{2}$/.test(g.monthKey)
            ? g.monthKey < EPOCH_MONTH_KEY
              ? EPOCH_MONTH_KEY
              : g.monthKey
            : EPOCH_MONTH_KEY;
        return {
          ...g,
          xpReward: FIXED_GOAL_XP,
          status: (allDone ? 'completed' : 'active') as Goal['status'],
          monthKey: mk,
        };
      })
    : fresh.goals;

  const hydratedBenchmarks = Array.isArray(parsed.benchmarks)
    ? parsed.benchmarks.map((b) => ({
        ...b,
        monthKey:
          b.monthKey && /^\d{4}-\d{2}$/.test(b.monthKey)
            ? b.monthKey < EPOCH_MONTH_KEY
              ? EPOCH_MONTH_KEY
              : b.monthKey
            : EPOCH_MONTH_KEY,
      }))
    : fresh.benchmarks;

  const hydratedTodos: TodoItem[] = Array.isArray(parsed.todos)
    ? parsed.todos.map((t) => {
        const horizon =
          t.horizon === 'daily' ||
          t.horizon === 'weekly' ||
          t.horizon === 'monthly' ||
          t.horizon === 'yearly' ||
          t.horizon === 'lifetime'
            ? t.horizon
            : 'daily';
        const resolvedMonth =
          t.monthKey && /^\d{4}-\d{2}$/.test(t.monthKey)
            ? t.monthKey
            : horizon === 'daily' || horizon === 'weekly' || horizon === 'monthly'
              ? t.dueDate
                ? monthKeyFromDate(t.dueDate)
                : currentMonthKey
              : undefined;
        return {
          id: String(t.id),
          title: String(t.title ?? '').trim(),
          horizon,
          pillar: t.pillar || 'productivity',
          priority:
            t.priority === 'low' || t.priority === 'high' ? t.priority : 'medium',
          done: Boolean(t.done),
          dueDate: t.dueDate || undefined,
          scheduledTime: t.scheduledTime || undefined,
          notes: t.notes || undefined,
          monthKey: resolvedMonth,
          goalId: t.goalId || undefined,
        };
      })
    : fresh.todos;

  const rawConfigs =
    parsed.settings?.pillarConfigs &&
    typeof parsed.settings.pillarConfigs === 'object' &&
    !Array.isArray(parsed.settings.pillarConfigs)
      ? parsed.settings.pillarConfigs
      : null;
  const safeConfigs: Record<string, (typeof DEFAULT_PILLAR_CONFIGS)[string]> = {};
  if (rawConfigs) {
    for (const [k, v] of Object.entries(rawConfigs)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v && typeof v === 'object' && typeof v.label === 'string' && typeof v.color === 'string') {
        safeConfigs[k] = v;
      }
    }
  }
  const resolvedPillarConfigs =
    Object.keys(safeConfigs).length > 0 ? safeConfigs : DEFAULT_PILLAR_CONFIGS;

  const resolvedActivePillars =
    Array.isArray(parsed.settings?.activePillars) &&
    parsed.settings.activePillars.some((pid) =>
      Object.prototype.hasOwnProperty.call(resolvedPillarConfigs, pid)
    )
      ? parsed.settings.activePillars.filter((pid) =>
          Object.prototype.hasOwnProperty.call(resolvedPillarConfigs, pid)
        )
      : Object.keys(resolvedPillarConfigs);

  return {
    ...fresh,
    ...parsed,
    habits: hydratedHabits,
    workouts: hydratedWorkouts,
    goals: hydratedGoals,
    benchmarks: hydratedBenchmarks,
    todos: hydratedTodos,
    calibrations: Array.isArray(parsed.calibrations)
      ? parsed.calibrations.filter((c) => c && typeof c === 'object')
      : [],
    focusSessions: Array.isArray(parsed.focusSessions)
      ? parsed.focusSessions.filter((f) => f && typeof f === 'object')
      : [],
    nudgedFriendIds: Array.isArray(parsed.nudgedFriendIds)
      ? parsed.nudgedFriendIds.filter((id): id is string => typeof id === 'string')
      : [],
    baseXp: typeof parsed.baseXp === 'number' ? parsed.baseXp : fresh.baseXp,
    baseMonthlyXp:
      typeof parsed.baseMonthlyXp === 'number'
        ? parsed.baseMonthlyXp
        : fresh.baseMonthlyXp,
    baseWeeklyXp:
      typeof parsed.baseWeeklyXp === 'number'
        ? parsed.baseWeeklyXp
        : fresh.baseWeeklyXp,
    baseStreak:
      typeof parsed.baseStreak === 'number' ? parsed.baseStreak : fresh.baseStreak,
    friends,
    settings: {
      ...fresh.settings,
      ...(parsed.settings ?? {}),
      activePillars: resolvedActivePillars,
      pillarConfigs: resolvedPillarConfigs,
    },
  };
}
