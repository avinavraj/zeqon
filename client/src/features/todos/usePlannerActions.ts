import { useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  FIXED_GOAL_XP,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  formatMonthKeyLabel,
  getRolling7Days,
  monthKeyFromDate,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import { entitiesApi } from '../../lib/api';
import type {
  Goal,
  GoalMilestone,
  LifePillar,
  SelfGapBenchmark,
  TodoHorizon,
  TodoItem,
  WorkoutSession,
  ZeqonState,
} from '../../types/zeqon';

export function usePlannerActions(deps: {
  stateRef: MutableRefObject<ZeqonState>;
  setState: Dispatch<SetStateAction<ZeqonState>>;
  enqueueSync: (op: () => Promise<unknown>, refreshRankings?: boolean) => void;
  notify: (msg: string) => void;
}) {
  const { stateRef, setState, enqueueSync, notify } = deps;

  return useMemo(() => {
  // ---------- Workouts ----------

  const addWorkout = (workout: Omit<WorkoutSession, 'id' | 'xpEarned'>) => {
    const xpEarned = getFixedWorkoutXp(workout.intensity);
    const id = `wo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const serverPayload: Omit<WorkoutSession, 'xpEarned'> = { ...workout, id };
    const created: WorkoutSession = { ...serverPayload, xpEarned };
    const woMonth = workout.dateISO.slice(0, 7);
    const todayKey = toDateKey();
    const autoCheckedNames: string[] = [];
    const linkedGoal = stateRef.current.goals.find(
      (g) => g.pillar === workout.pillar && g.status !== 'completed'
    );
    setState((prev) => ({
      ...prev,
      workouts: [created, ...prev.workouts],
      habits: prev.habits.map((h) => {
        if (
          h.linkedWorkoutCategory !== workout.category ||
          (h.monthKey || toMonthKey()) !== woMonth
        ) {
          return h;
        }
        const dates = h.completedDates ?? [];
        if (dates.includes(workout.dateISO)) return h;
        autoCheckedNames.push(h.title);
        const nextDates = [...dates, workout.dateISO].sort();
        const nextMissed = (h.missedDates ?? []).filter((d) => d !== workout.dateISO);
        const nextFloors = (h.floorDates ?? []).filter((d) => d !== workout.dateISO);
        const nextShields = (h.shieldDates ?? []).filter((d) => d !== workout.dateISO);
        const protectedSet = new Set([...nextDates, ...nextFloors, ...nextShields]);
        const rolling = getRolling7Days();
        return {
          ...h,
          completedDates: nextDates,
          floorDates: nextFloors,
          shieldDates: nextShields,
          missedDates: nextMissed,
          completedToday: nextDates.includes(todayKey),
          floorToday: nextFloors.includes(todayKey),
          shieldToday: nextShields.includes(todayKey),
          missedToday: nextMissed.includes(todayKey),
          history7d: rolling.map((d) => protectedSet.has(d.key)),
          streak: computeStreakFromDates(Array.from(protectedSet)),
        };
      }),
    }));
    const parts = [`+${xpEarned} XP`, `"${workout.title}" logged`];
    if (autoCheckedNames.length > 0) {
      parts.push(`Auto-checked: ${autoCheckedNames.slice(0, 2).join(', ')}`);
    }
    if (linkedGoal) {
      parts.push(`Goal: ${linkedGoal.title.slice(0, 28)}`);
    }
    notify(parts.join(' · '));
    enqueueSync(() => entitiesApi.createWorkout(serverPayload), true);
  };

  const updateWorkout = (
    id: string,
    patch: Partial<Omit<WorkoutSession, 'id' | 'xpEarned'>>
  ) => {
    const existing = stateRef.current.workouts.find((w) => w.id === id);
    if (!existing) return;
    const nextIntensity = patch.intensity ?? existing.intensity;
    const nextXp = getFixedWorkoutXp(nextIntensity);
    const nextDate = patch.dateISO ?? existing.dateISO;
    const nextCategory = patch.category ?? existing.category;
    const woMonth = nextDate.slice(0, 7);
    const todayKey = toDateKey();
    const rolling = getRolling7Days();

    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.map((w) =>
        w.id === id ? { ...w, ...patch, xpEarned: nextXp } : w
      ),
      habits: prev.habits.map((h) => {
        if (
          h.linkedWorkoutCategory !== nextCategory ||
          (h.monthKey || toMonthKey()) !== woMonth
        ) {
          return h;
        }
        const dates = h.completedDates ?? [];
        if (dates.includes(nextDate)) return h;
        const nextDates = [...dates, nextDate].sort();
        const nextMissed = (h.missedDates ?? []).filter((d) => d !== nextDate);
        const nextFloors = (h.floorDates ?? []).filter((d) => d !== nextDate);
        const nextShields = (h.shieldDates ?? []).filter((d) => d !== nextDate);
        const protectedSet = new Set([...nextDates, ...nextFloors, ...nextShields]);
        return {
          ...h,
          completedDates: nextDates,
          floorDates: nextFloors,
          shieldDates: nextShields,
          missedDates: nextMissed,
          completedToday: nextDates.includes(todayKey),
          floorToday: nextFloors.includes(todayKey),
          shieldToday: nextShields.includes(todayKey),
          missedToday: nextMissed.includes(todayKey),
          history7d: rolling.map((d) => protectedSet.has(d.key)),
          streak: computeStreakFromDates(Array.from(protectedSet)),
        };
      }),
    }));
    notify(`Updated "${patch.title ?? existing.title}" (+${nextXp} XP)`);
    enqueueSync(
      () =>
        entitiesApi.patchWorkout(id, {
          ...patch,
          notes: patch.notes === undefined ? undefined : patch.notes || null,
        }),
      true
    );
  };

  const deleteWorkout = (id: string) => {
    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteWorkout(id), true);
  };

  // ---------- Goals ----------

  const toggleMilestone = (goalId: string, milestoneId: string) => {
    const target = stateRef.current.goals.find((g) => g.id === goalId);
    if (!target) return;
    const milestones = target.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const allDone = milestones.length > 0 && milestones.every((m) => m.done);
    if (allDone && target.status !== 'completed') {
      notify(`Goal Complete! +${target.xpReward} XP • ${target.title}`);
    }
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id !== goalId
          ? g
          : {
              ...g,
              milestones,
              status: allDone ? 'completed' : 'active',
            }
      ),
    }));
    enqueueSync(() => entitiesApi.patchGoal(goalId, { milestones }), true);
  };

  const addGoal = (goal: {
    title: string;
    pillar: LifePillar;
    targetDate: string;
    xpReward?: number;
    milestones: string[];
    metricLabel?: string;
    targetValue?: number;
    monthKey?: string;
  }) => {
    const monthKey = goal.monthKey || toMonthKey();
    const milestones = goal.milestones
      .filter((m) => m.trim().length > 0)
      .map((m, i) => ({
        id: `ms-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        title: m.trim(),
        done: false,
      }));
    const id = `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const created: Goal = {
      id,
      title: goal.title,
      pillar: goal.pillar,
      targetDate: goal.targetDate,
      xpReward: FIXED_GOAL_XP,
      status: 'active',
      monthKey,
      metricLabel: goal.metricLabel,
      currentValue: goal.targetValue ? 0 : undefined,
      targetValue: goal.targetValue,
      milestones,
    };
    setState((prev) => ({
      ...prev,
      goals: [created, ...prev.goals],
    }));
    notify(`Goal locked for ${formatMonthKeyLabel(monthKey)}: "${goal.title}"`);
    enqueueSync(
      () =>
        entitiesApi.createGoal({
          id,
          title: goal.title,
          pillar: goal.pillar,
          targetDate: goal.targetDate,
          milestones,
          status: 'active',
          monthKey,
        }),
      true
    );
  };

  const updateGoal = (
    goalId: string,
    patch: {
      title?: string;
      pillar?: LifePillar;
      targetDate?: string;
      milestones?: GoalMilestone[];
    }
  ) => {
    const existing = stateRef.current.goals.find((g) => g.id === goalId);
    if (!existing) return;

    const nextTitle =
      patch.title !== undefined && patch.title.trim()
        ? patch.title.trim()
        : existing.title;
    const nextDate =
      patch.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.targetDate)
        ? patch.targetDate
        : existing.targetDate;
    const nextMilestones =
      patch.milestones !== undefined
        ? patch.milestones
            .map((m, i) => ({
              id: m.id || `ms-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
              title: m.title.trim(),
              done: Boolean(m.done),
            }))
            .filter((m) => m.title.length > 0)
        : existing.milestones;
    const nextPillar = patch.pillar ?? existing.pillar;
    const allDone =
      nextMilestones.length > 0 && nextMilestones.every((m) => m.done);

    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id !== goalId
          ? g
          : {
              ...g,
              title: nextTitle,
              pillar: nextPillar,
              targetDate: nextDate,
              milestones: nextMilestones,
              status: allDone ? 'completed' : 'active',
            }
      ),
    }));
    notify('Goal updated');
    enqueueSync(
      () =>
        entitiesApi.patchGoal(goalId, {
          title: nextTitle,
          pillar: nextPillar,
          targetDate: nextDate,
          milestones: nextMilestones,
        }),
      true
    );
  };

  const deleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
    enqueueSync(() => entitiesApi.deleteGoal(goalId), true);
  };

  // ---------- Benchmarks ----------

  const updateBenchmark = (id: string, current: number, target?: number) => {
    const cleanCurrent = Math.max(0, current);
    const cleanTarget = target !== undefined ? Math.max(0.001, target) : undefined;
    setState((prev) => ({
      ...prev,
      benchmarks: prev.benchmarks.map((b) =>
        b.id === id
          ? {
              ...b,
              current: cleanCurrent,
              target: cleanTarget !== undefined ? cleanTarget : b.target,
            }
          : b
      ),
    }));
    enqueueSync(() =>
      entitiesApi.patchBenchmark(id, {
        current: cleanCurrent,
        target: cleanTarget,
      })
    );
  };

  const addBenchmark = (benchmark: Omit<SelfGapBenchmark, 'id'>) => {
    const monthKey = benchmark.monthKey || toMonthKey();
    const created: SelfGapBenchmark = {
      ...benchmark,
      monthKey,
      id: `gap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      benchmarks: [created, ...prev.benchmarks],
    }));
    notify(`Added gap target for ${formatMonthKeyLabel(monthKey)}: "${benchmark.metric}"`);
    enqueueSync(() => entitiesApi.createBenchmark(created));
  };

  const copyBenchmarksFromMonth = (fromMonth: string, toMonth: string) => {
    if (!fromMonth || !toMonth || fromMonth === toMonth) return;
    const sources = stateRef.current.benchmarks.filter(
      (b) => (b.monthKey || toMonthKey()) === fromMonth
    );
    if (sources.length === 0) return;
    const stamp = Date.now();
    const items: Array<{ sourceId: string; newId: string }> = [];
    const cloned: SelfGapBenchmark[] = sources.map((src, idx) => {
      const newId = `gap-${toMonth.replace('-', '')}-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
      items.push({ sourceId: src.id, newId });
      return {
        ...src,
        id: newId,
        monthKey: toMonth,
      };
    });
    setState((prev) => ({
      ...prev,
      benchmarks: [...cloned, ...prev.benchmarks],
    }));
    notify(
      `Carried ${cloned.length} target${cloned.length === 1 ? '' : 's'} into ${formatMonthKeyLabel(toMonth)} (previous month untouched)`
    );
    enqueueSync(() =>
      entitiesApi.copyBenchmarksMonth({ fromMonth, toMonth, items })
    );
  };

  const deleteBenchmark = (id: string) => {
    setState((prev) => ({
      ...prev,
      benchmarks: prev.benchmarks.filter((b) => b.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteBenchmark(id));
  };

  // ---------- Todos ----------

  const addTodo = (todo: Omit<TodoItem, 'id' | 'done'>) => {
    const cleanTitle = todo.title.trim();
    if (!cleanTitle) return;
    const resolvedDueDate =
      todo.dueDate || (todo.horizon === 'daily' ? toDateKey() : undefined);
    const resolvedMonthKey =
      todo.horizon === 'daily'
        ? resolvedDueDate
          ? monthKeyFromDate(resolvedDueDate)
          : toMonthKey()
        : todo.horizon === 'weekly' || todo.horizon === 'monthly'
          ? todo.monthKey || (resolvedDueDate ? monthKeyFromDate(resolvedDueDate) : toMonthKey())
          : undefined;
    const created: TodoItem = {
      ...todo,
      title: cleanTitle,
      dueDate: resolvedDueDate,
      scheduledTime: todo.scheduledTime || undefined,
      monthKey: resolvedMonthKey,
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      done: false,
    };
    setState((prev) => ({
      ...prev,
      todos: [created, ...(prev.todos ?? [])],
    }));
    notify(
      resolvedDueDate
        ? `Logged task for ${resolvedDueDate}: "${cleanTitle}"`
        : `Added ${todo.horizon} task: "${cleanTitle}"`
    );
    enqueueSync(() => entitiesApi.createTodo(created));
  };

  const toggleTodo = (id: string) => {
    const target = (stateRef.current.todos ?? []).find((t) => t.id === id);
    if (!target) return;
    const nextDone = !target.done;
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        t.id === id ? { ...t, done: nextDone } : t
      ),
    }));
    enqueueSync(() => entitiesApi.patchTodo(id, { done: nextDone }));
  };

  const updateTodo = (id: string, patch: Partial<Omit<TodoItem, 'id'>>) => {
    const existing = (stateRef.current.todos ?? []).find((t) => t.id === id);
    const nextHorizon = patch.horizon ?? existing?.horizon ?? 'daily';
    const nextDue =
      patch.dueDate !== undefined ? patch.dueDate : existing?.dueDate;
    const isUnscoped = nextHorizon === 'yearly' || nextHorizon === 'lifetime';
    const computedMonthKey =
      patch.monthKey !== undefined
        ? patch.monthKey
        : patch.dueDate !== undefined || patch.horizon !== undefined
          ? isUnscoped
            ? undefined
            : nextDue
              ? monthKeyFromDate(nextDue)
              : existing?.monthKey
          : undefined;
    const effectivePatch: Partial<Omit<TodoItem, 'id'>> = {
      ...patch,
      ...(patch.dueDate !== undefined ||
      patch.horizon !== undefined ||
      patch.monthKey !== undefined
        ? { monthKey: computedMonthKey }
        : {}),
    };

    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        t.id === id ? { ...t, ...effectivePatch } : t
      ),
    }));
    enqueueSync(() =>
      entitiesApi.patchTodo(id, {
        title: effectivePatch.title,
        horizon: effectivePatch.horizon,
        pillar: effectivePatch.pillar,
        priority: effectivePatch.priority,
        done: effectivePatch.done,
        dueDate:
          effectivePatch.dueDate === undefined
            ? undefined
            : effectivePatch.dueDate || null,
        scheduledTime:
          effectivePatch.scheduledTime === undefined
            ? undefined
            : effectivePatch.scheduledTime || null,
        notes:
          effectivePatch.notes === undefined
            ? undefined
            : effectivePatch.notes || null,
        monthKey:
          patch.monthKey === undefined &&
          patch.dueDate === undefined &&
          patch.horizon === undefined
            ? undefined
            : computedMonthKey || null,
        goalId:
          effectivePatch.goalId === undefined
            ? undefined
            : effectivePatch.goalId || null,
      })
    );
  };

  const reorderTodos = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const list = [...(stateRef.current.todos ?? [])];
    const fromIdx = list.findIndex((t) => t.id === sourceId);
    const toIdx = list.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setState((prev) => ({ ...prev, todos: list }));
    enqueueSync(() => entitiesApi.reorderTodos(list.map((t) => t.id)));
  };

  const moveTodo = (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => {
    const next = [...(stateRef.current.todos ?? [])];
    if (visibleIds && visibleIds.length > 1) {
      const visIdx = visibleIds.indexOf(id);
      const swapVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
      if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= visibleIds.length) return;
      const aIdx = next.findIndex((t) => t.id === id);
      const bIdx = next.findIndex((t) => t.id === visibleIds[swapVisIdx]);
      if (aIdx < 0 || bIdx < 0) return;
      [next[aIdx], next[bIdx]] = [next[bIdx], next[aIdx]];
    } else {
      const idx = next.findIndex((t) => t.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= next.length) return;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    }
    setState((prev) => ({ ...prev, todos: next }));
    enqueueSync(() => entitiesApi.reorderTodos(next.map((t) => t.id)));
  };

  const deleteTodo = (id: string) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).filter((t) => t.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteTodo(id));
  };

  const clearCompletedTodos = (horizon?: TodoHorizon, dateKey?: string) => {
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).filter((t) => {
        if (!t.done) return true;
        if (dateKey) return t.dueDate !== dateKey;
        if (horizon) return t.horizon !== horizon;
        return false;
      }),
    }));
    notify(
      dateKey
        ? `Cleared completed tasks for ${dateKey}`
        : horizon
          ? `Cleared completed ${horizon} tasks`
          : 'Cleared all completed tasks'
    );
    enqueueSync(() => entitiesApi.clearCompletedTodos({ horizon, dateKey }));
  };

  const carryForwardTodos = (fromDate: string, toDate: string) => {
    if (!fromDate || !toDate || fromDate === toDate) return;
    const movedCount = (stateRef.current.todos ?? []).filter(
      (t) => !t.done && t.dueDate === fromDate
    ).length;
    if (movedCount === 0) return;

    const nextMonthKey = monthKeyFromDate(toDate);
    setState((prev) => ({
      ...prev,
      todos: (prev.todos ?? []).map((t) =>
        !t.done && t.dueDate === fromDate
          ? {
              ...t,
              horizon: 'daily' as const,
              dueDate: toDate,
              monthKey: nextMonthKey,
            }
          : t
      ),
    }));
    notify(
      `Moved ${movedCount} open task${movedCount === 1 ? '' : 's'} to ${toDate}`
    );
    enqueueSync(() => entitiesApi.carryForwardTodos(fromDate, toDate));
  };

  return {
    addWorkout,
    updateWorkout,
    deleteWorkout,
    toggleMilestone,
    addGoal,
    updateGoal,
    deleteGoal,
    updateBenchmark,
    addBenchmark,
    copyBenchmarksFromMonth,
    deleteBenchmark,
    addTodo,
    toggleTodo,
    updateTodo,
    reorderTodos,
    moveTodo,
    deleteTodo,
    clearCompletedTodos,
    carryForwardTodos,
  };
  }, [stateRef, setState, enqueueSync, notify]);
}
