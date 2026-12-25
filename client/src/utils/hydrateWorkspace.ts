import {
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_XP,
  getFixedWorkoutXp,
} from '../../../shared/constants';
import {
  computeStreakFromDates,
  getRolling7Days,
  toDateKey,
} from '../../../shared/dateUtils';
import { DEFAULT_PILLAR_CONFIGS, getInitialState } from '../data/seedData';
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
  const hydratedHabits = Array.isArray(parsed.habits)
    ? parsed.habits.map((h) => {
        const rawDates = Array.isArray(h.completedDates)
          ? h.completedDates
          : Array.isArray(h.history7d)
            ? rolling.filter((_, i) => h.history7d[i]).map((d) => d.key)
            : [];
        const completedDates = rawDates.filter((d) => d >= EPOCH_START_KEY);
        const completedSet = new Set(completedDates);
        const rawMissed = Array.isArray(h.missedDates) ? h.missedDates : [];
        const missedDates = rawMissed.filter(
          (d) => d >= EPOCH_START_KEY && !completedSet.has(d)
        );
        const createdAt =
          h.createdAt && h.createdAt >= EPOCH_START_KEY ? h.createdAt : todayKey;
        return {
          ...h,
          xp: FIXED_HABIT_XP,
          completedDates,
          missedDates,
          createdAt,
          completedToday: completedDates.includes(todayKey),
          missedToday: missedDates.includes(todayKey),
          history7d: rolling.map((d) => completedDates.includes(d.key)),
          streak:
            completedDates.length > 0 ? computeStreakFromDates(completedDates) : 0,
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
        return {
          ...g,
          xpReward: FIXED_GOAL_XP,
          status: (allDone ? 'completed' : 'active') as Goal['status'],
        };
      })
    : fresh.goals;

  const hydratedTodos: TodoItem[] = Array.isArray(parsed.todos)
    ? parsed.todos.map((t) => ({
        id: String(t.id),
        title: String(t.title ?? '').trim(),
        horizon:
          t.horizon === 'daily' ||
          t.horizon === 'weekly' ||
          t.horizon === 'monthly' ||
          t.horizon === 'yearly' ||
          t.horizon === 'lifetime'
            ? t.horizon
            : 'daily',
        pillar: t.pillar || 'productivity',
        priority:
          t.priority === 'low' || t.priority === 'high' ? t.priority : 'medium',
        done: Boolean(t.done),
        dueDate: t.dueDate || undefined,
        scheduledTime: t.scheduledTime || undefined,
        notes: t.notes || undefined,
      }))
    : fresh.todos;

  return {
    ...fresh,
    ...parsed,
    habits: hydratedHabits,
    workouts: hydratedWorkouts,
    goals: hydratedGoals,
    todos: hydratedTodos,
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
      pillarConfigs:
        parsed.settings?.pillarConfigs &&
        Object.keys(parsed.settings.pillarConfigs).length > 0
          ? parsed.settings.pillarConfigs
          : DEFAULT_PILLAR_CONFIGS,
    },
  };
}
