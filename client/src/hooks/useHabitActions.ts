import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import {
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
} from '../../../shared/constants';
import {
  computeStreakFromDates,
  getHabitEffectiveMissDates,
  getRolling7Days,
  toDateKey,
} from '../../../shared/dateUtils';
import { entitiesApi } from '../services/api';
import type { Habit, LifePillar, PillarMeta, ZeqonState } from '../types/zeqon';

export function useHabitActions(deps: {
  stateRef: MutableRefObject<ZeqonState>;
  setState: Dispatch<SetStateAction<ZeqonState>>;
  enqueueSync: (op: () => Promise<unknown>, refreshRankings?: boolean) => void;
  notify: (msg: string) => void;
  pillars: Record<LifePillar, PillarMeta>;
}) {
  const { stateRef, setState, enqueueSync, notify, pillars } = deps;

  const toggleHabitDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;

    const existing = target.completedDates ?? [];
    const existingMissed = target.missedDates ?? [];
    const wasDone = existing.includes(dateKey);
    const nextDates = wasDone
      ? existing.filter((d) => d !== dateKey)
      : [...existing, dateKey].sort();
    const nextMissed = wasDone
      ? existingMissed
      : existingMissed.filter((d) => d !== dateKey);

    if (dateKey === todayKey) {
      notify(
        !wasDone
          ? `+${target.xp} XP • "${target.title}" checked`
          : `Unchecked "${target.title}"`
      );
    } else {
      notify(
        !wasDone
          ? `+${target.xp} XP • "${target.title}" (${dateKey}) checked`
          : `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" (${dateKey})`
      );
    }

    const rolling = getRolling7Days();
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id !== id
          ? h
          : {
              ...h,
              completedDates: nextDates,
              missedDates: nextMissed,
              completedToday: nextDates.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => nextDates.includes(d.key)),
              streak: computeStreakFromDates(nextDates),
            }
      ),
    }));

    enqueueSync(
      () =>
        entitiesApi.toggleHabitDate(id, {
          dateKey,
          mode: 'complete',
          active: !wasDone,
        }),
      true
    );
  };

  const toggleHabitToday = (id: string) => toggleHabitDate(id, toDateKey());

  const toggleHabitDay = (id: string, dayIndex: number) => {
    const day = getRolling7Days()[dayIndex];
    if (day) toggleHabitDate(id, day.key);
  };

  const toggleHabitMissDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;

    const existingDone = target.completedDates ?? [];
    const existingMissed = target.missedDates ?? [];
    const effectiveBefore = getHabitEffectiveMissDates({
      completedDates: existingDone,
      missedDates: existingMissed,
      createdAt: target.createdAt,
      todayKey,
    });
    const wasMissed = effectiveBefore.includes(dateKey);
    const wasExplicitMissed = existingMissed.includes(dateKey);

    let nextDone = existingDone;
    let nextMissed = existingMissed;
    let remoteMode: 'complete' | 'miss' = 'miss';
    let remoteActive = false;

    if (dateKey < todayKey) {
      if (wasMissed) {
        nextDone = [...existingDone, dateKey].sort();
        nextMissed = existingMissed.filter((d) => d !== dateKey);
        remoteMode = 'complete';
        remoteActive = true;
        notify(`+${target.xp} XP • "${target.title}" (${dateKey}) checked`);
      } else {
        nextDone = existingDone.filter((d) => d !== dateKey);
        remoteMode = 'complete';
        remoteActive = false;
        notify(
          `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" (${dateKey})`
        );
      }
    } else if (wasExplicitMissed) {
      nextMissed = existingMissed.filter((d) => d !== dateKey);
      remoteMode = 'miss';
      remoteActive = false;
      notify(`Cleared miss penalty for "${target.title}"`);
    } else {
      nextDone = existingDone.filter((d) => d !== dateKey);
      nextMissed = [...existingMissed, dateKey].sort();
      remoteMode = 'miss';
      remoteActive = true;
      notify(
        `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" marked missed`
      );
    }

    const rolling = getRolling7Days();
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id !== id
          ? h
          : {
              ...h,
              completedDates: nextDone,
              missedDates: nextMissed,
              completedToday: nextDone.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => nextDone.includes(d.key)),
              streak: computeStreakFromDates(nextDone),
            }
      ),
    }));

    enqueueSync(
      () =>
        entitiesApi.toggleHabitDate(id, {
          dateKey,
          mode: remoteMode,
          active: remoteActive,
        }),
      true
    );
  };

  const toggleHabitMissToday = (id: string) =>
    toggleHabitMissDate(id, toDateKey());

  const checkAllHabitsToday = () => {
    const todayKey = toDateKey();
    const rolling = getRolling7Days();
    const pending = stateRef.current.habits.filter(
      (h) => !(h.completedDates ?? []).includes(todayKey)
    ).length;
    if (pending === 0) return;

    notify(`Locked ${pending} remaining habits for today!`);
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        const existing = h.completedDates ?? [];
        const nextMissed = (h.missedDates ?? []).filter((d) => d !== todayKey);
        if (existing.includes(todayKey)) {
          return { ...h, missedDates: nextMissed, missedToday: false };
        }
        const nextDates = [...existing, todayKey].sort();
        return {
          ...h,
          completedDates: nextDates,
          missedDates: nextMissed,
          completedToday: true,
          missedToday: false,
          history7d: rolling.map((d) => nextDates.includes(d.key)),
          streak: computeStreakFromDates(nextDates),
        };
      }),
    }));
    enqueueSync(() => entitiesApi.checkAllHabits(todayKey), true);
  };

  const addHabit = (
    habit: Omit<
      Habit,
      'id' | 'xp' | 'streak' | 'completedToday' | 'completedDates' | 'history7d'
    > & { xp?: number }
  ) => {
    const todayKey = toDateKey();
    const id = `hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newHabit: Habit = {
      ...habit,
      xp: FIXED_HABIT_XP,
      id,
      streak: 0,
      completedToday: false,
      missedToday: false,
      completedDates: [],
      missedDates: [],
      createdAt: todayKey,
      history7d: [false, false, false, false, false, false, false],
    };
    const { xp: _omitXp, ...serverHabit } = newHabit;
    setState((prev) => ({
      ...prev,
      habits: [newHabit, ...prev.habits],
    }));
    notify(
      `Habit "${habit.title}" added (+${FIXED_HABIT_XP} XP) to ${
        pillars[habit.pillar]?.label ?? 'your tracker'
      }`
    );
    enqueueSync(() => entitiesApi.createHabit(serverHabit), true);
  };

  const updateHabit = (
    id: string,
    patch: Partial<Pick<Habit, 'title' | 'pillar' | 'targetDaysPerWeek' | 'cue'>>
  ) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id ? { ...h, ...patch, xp: FIXED_HABIT_XP } : h
      ),
    }));
    notify('Habit updated');
    enqueueSync(() =>
      entitiesApi.patchHabit(id, {
        title: patch.title,
        pillar: patch.pillar,
        targetDaysPerWeek: patch.targetDaysPerWeek,
        cue: patch.cue === undefined ? undefined : patch.cue || null,
      })
    );
  };

  const reorderHabits = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const list = [...stateRef.current.habits];
    const fromIdx = list.findIndex((h) => h.id === sourceId);
    const toIdx = list.findIndex((h) => h.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    setState((prev) => ({ ...prev, habits: list }));
    enqueueSync(() => entitiesApi.reorderHabits(list.map((h) => h.id)));
  };

  const moveHabit = (
    id: string,
    direction: 'up' | 'down',
    visibleIds?: string[]
  ) => {
    const next = [...stateRef.current.habits];
    if (visibleIds && visibleIds.length > 1) {
      const visIdx = visibleIds.indexOf(id);
      const swapVisIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
      if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= visibleIds.length) return;
      const aIdx = next.findIndex((h) => h.id === id);
      const bIdx = next.findIndex((h) => h.id === visibleIds[swapVisIdx]);
      if (aIdx < 0 || bIdx < 0) return;
      [next[aIdx], next[bIdx]] = [next[bIdx], next[aIdx]];
    } else {
      const idx = next.findIndex((h) => h.id === id);
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || targetIdx < 0 || targetIdx >= next.length) return;
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    }
    setState((prev) => ({ ...prev, habits: next }));
    enqueueSync(() => entitiesApi.reorderHabits(next.map((h) => h.id)));
  };

  const deleteHabit = (id: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== id),
    }));
    enqueueSync(() => entitiesApi.deleteHabit(id), true);
  };

  return {
    toggleHabitDate,
    toggleHabitToday,
    toggleHabitDay,
    toggleHabitMissDate,
    toggleHabitMissToday,
    checkAllHabitsToday,
    addHabit,
    updateHabit,
    reorderHabits,
    moveHabit,
    deleteHabit,
  };
}
