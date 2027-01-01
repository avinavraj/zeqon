import { useMemo, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_URGE_SURF_XP,
  MAX_STREAK_SHIELDS_PER_MONTH,
  SHIELD_EARN_STREAK_DAYS,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  formatMonthKeyLabel,
  getHabitEffectiveMissDates,
  getMonthBounds,
  getRolling7Days,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import { entitiesApi } from '../../lib/api';
import type { Habit, LifePillar, PillarMeta, ZeqonState } from '../../types/zeqon';

function computeLineageStreak(
  habits: Habit[],
  lineageId: string,
  overrideHabitId: string,
  overrideDates: string[],
  overrideFloorDates?: string[],
  overrideShieldDates?: string[]
): number {
  const dateSet = new Set<string>();
  for (const h of habits) {
    const lin = h.lineageId || h.id;
    if (lin !== lineageId) continue;
    const srcDates =
      h.id === overrideHabitId ? overrideDates : (h.completedDates ?? []);
    const srcFloors =
      h.id === overrideHabitId
        ? (overrideFloorDates ?? h.floorDates ?? [])
        : (h.floorDates ?? []);
    const srcShields =
      h.id === overrideHabitId
        ? (overrideShieldDates ?? h.shieldDates ?? [])
        : (h.shieldDates ?? []);
    for (const d of srcDates) dateSet.add(d);
    for (const d of srcFloors) dateSet.add(d);
    for (const d of srcShields) dateSet.add(d);
  }
  return computeStreakFromDates(Array.from(dateSet));
}

export function useHabitActions(deps: {
  stateRef: MutableRefObject<ZeqonState>;
  setState: Dispatch<SetStateAction<ZeqonState>>;
  enqueueSync: (op: () => Promise<unknown>, refreshRankings?: boolean) => void;
  notify: (msg: string) => void;
  pillarsRef: MutableRefObject<Record<LifePillar, PillarMeta>>;
}) {
  const { stateRef, setState, enqueueSync, notify } = deps;

  return useMemo(() => {
  const toggleHabitDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;

    const existing = target.completedDates ?? [];
    const existingMissed = target.missedDates ?? [];
    const existingFloors = target.floorDates ?? [];
    const existingShields = target.shieldDates ?? [];
    const wasDone = existing.includes(dateKey);
    const nextDates = wasDone
      ? existing.filter((d) => d !== dateKey)
      : [...existing, dateKey].sort();
    const nextMissed = wasDone
      ? existingMissed
      : existingMissed.filter((d) => d !== dateKey);
    const nextFloors = wasDone
      ? existingFloors
      : existingFloors.filter((d) => d !== dateKey);
    const nextShields = wasDone
      ? existingShields
      : existingShields.filter((d) => d !== dateKey);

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
    const targetLineage = target.lineageId || target.id;
    const protectedSet = new Set([...nextDates, ...nextFloors, ...nextShields]);
    setState((prev) => {
      const nextStreak = computeLineageStreak(
        prev.habits,
        targetLineage,
        id,
        nextDates,
        nextFloors,
        nextShields
      );
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          const lin = h.lineageId || h.id;
          if (h.id === id) {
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
              streak: nextStreak,
            };
          }
          if (lin === targetLineage) {
            return { ...h, streak: nextStreak };
          }
          return h;
        }),
      };
    });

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
    const existingFloors = target.floorDates ?? [];
    const existingShields = target.shieldDates ?? [];
    const effectiveBefore = getHabitEffectiveMissDates({
      completedDates: existingDone,
      missedDates: existingMissed,
      floorDates: existingFloors,
      shieldDates: existingShields,
      createdAt: target.createdAt,
      monthKey: target.monthKey,
      todayKey,
    });
    const wasMissed = effectiveBefore.includes(dateKey);
    const wasExplicitMissed = existingMissed.includes(dateKey);

    let nextDone = existingDone;
    let nextMissed = existingMissed;
    let nextFloors = existingFloors;
    let nextShields = existingShields;
    let remoteMode: 'complete' | 'miss' = 'miss';
    let remoteActive = false;

    if (dateKey < todayKey) {
      if (wasMissed) {
        nextDone = [...existingDone, dateKey].sort();
        nextMissed = existingMissed.filter((d) => d !== dateKey);
        nextFloors = existingFloors.filter((d) => d !== dateKey);
        nextShields = existingShields.filter((d) => d !== dateKey);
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
      nextFloors = existingFloors.filter((d) => d !== dateKey);
      nextShields = existingShields.filter((d) => d !== dateKey);
      nextMissed = [...existingMissed, dateKey].sort();
      remoteMode = 'miss';
      remoteActive = true;
      notify(
        `−${FIXED_HABIT_MISS_XP} XP (1.5× miss) • "${target.title}" marked missed`
      );
    }

    const rolling = getRolling7Days();
    const targetLineage = target.lineageId || target.id;
    const protectedSet = new Set([...nextDone, ...nextFloors, ...nextShields]);
    setState((prev) => {
      const nextStreak = computeLineageStreak(
        prev.habits,
        targetLineage,
        id,
        nextDone,
        nextFloors,
        nextShields
      );
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          const lin = h.lineageId || h.id;
          if (h.id === id) {
            return {
              ...h,
              completedDates: nextDone,
              floorDates: nextFloors,
              shieldDates: nextShields,
              missedDates: nextMissed,
              completedToday: nextDone.includes(todayKey),
              floorToday: nextFloors.includes(todayKey),
              shieldToday: nextShields.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => protectedSet.has(d.key)),
              streak: nextStreak,
            };
          }
          if (lin === targetLineage) {
            return { ...h, streak: nextStreak };
          }
          return h;
        }),
      };
    });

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

  const checkAllHabitsToday = (monthKey?: string) => {
    const todayKey = toDateKey();
    const targetMonth = monthKey || toMonthKey();
    const rolling = getRolling7Days();
    const pending = stateRef.current.habits.filter(
      (h) =>
        (h.monthKey || EPOCH_MONTH_KEY) === targetMonth &&
        !(h.completedDates ?? []).includes(todayKey)
    ).length;
    if (pending === 0) return;

    notify(`Locked ${pending} remaining habits for today!`);
    setState((prev) => {
      const updated = prev.habits.map((h) => {
        if ((h.monthKey || EPOCH_MONTH_KEY) !== targetMonth) return h;
        const existing = h.completedDates ?? [];
        const nextMissed = (h.missedDates ?? []).filter((d) => d !== todayKey);
        const nextFloors = (h.floorDates ?? []).filter((d) => d !== todayKey);
        const nextShields = (h.shieldDates ?? []).filter((d) => d !== todayKey);
        if (existing.includes(todayKey)) {
          return {
            ...h,
            missedDates: nextMissed,
            floorDates: nextFloors,
            shieldDates: nextShields,
            missedToday: false,
            floorToday: false,
            shieldToday: false,
          };
        }
        const nextDates = [...existing, todayKey].sort();
        const protectedSet = new Set([...nextDates, ...nextFloors, ...nextShields]);
        return {
          ...h,
          completedDates: nextDates,
          floorDates: nextFloors,
          shieldDates: nextShields,
          missedDates: nextMissed,
          completedToday: true,
          floorToday: false,
          shieldToday: false,
          missedToday: false,
          history7d: rolling.map((d) => protectedSet.has(d.key)),
          streak: computeStreakFromDates(Array.from(protectedSet)),
        };
      });
      return { ...prev, habits: updated };
    });
    enqueueSync(() => entitiesApi.checkAllHabits(todayKey, targetMonth), true);
  };

  const copyHabitsFromMonth = (fromMonth: string, toMonth: string) => {
    if (!fromMonth || !toMonth || fromMonth === toMonth) return;
    const sources = stateRef.current.habits.filter(
      (h) => (h.monthKey || toMonthKey()) === fromMonth
    );
    if (sources.length === 0) return;

    const bounds = getMonthBounds(toMonth);
    const rawCreated = toMonthKey() === toMonth ? toDateKey() : bounds.start;
    const createdAt = rawCreated < EPOCH_START_KEY ? EPOCH_START_KEY : rawCreated;
    const stamp = Date.now();
    const items: Array<{ sourceId: string; newId: string }> = [];

    const cloned: Habit[] = sources.map((src, idx) => {
      const newId = `hab-${toMonth.replace('-', '')}-${stamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
      const lineageId = src.lineageId || src.id;
      items.push({ sourceId: src.id, newId });
      return {
        ...src,
        id: newId,
        xp: FIXED_HABIT_XP,
        monthKey: toMonth,
        lineageId,
        createdAt,
        completedDates: [],
        floorDates: [],
        shieldDates: [],
        missedDates: [],
        triggers: [],
        urgeSurfs: [],
        anchorHabitId: undefined,
        goalId: undefined,
        completedToday: false,
        floorToday: false,
        shieldToday: false,
        missedToday: false,
        history7d: [false, false, false, false, false, false, false],
      };
    });

    setState((prev) => ({
      ...prev,
      habits: [...cloned, ...prev.habits],
    }));
    notify(
      `Carried ${cloned.length} habit${cloned.length === 1 ? '' : 's'} into ${formatMonthKeyLabel(toMonth)} (previous month untouched)`
    );
    enqueueSync(
      () => entitiesApi.copyHabitsMonth({ fromMonth, toMonth, items }),
      true
    );
  };

  const addHabit = (
    habit: Omit<
      Habit,
      'id' | 'xp' | 'streak' | 'completedToday' | 'completedDates' | 'history7d'
    > & { xp?: number }
  ) => {
    const todayKey = toDateKey();
    const currentMonth = toMonthKey();
    const monthKey = habit.monthKey || currentMonth;
    const bounds = getMonthBounds(monthKey);
    const defaultCreated = monthKey === currentMonth ? todayKey : bounds.start;
    const createdAt =
      defaultCreated < EPOCH_START_KEY ? EPOCH_START_KEY : defaultCreated;
    const id = `hab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newHabit: Habit = {
      ...habit,
      xp: FIXED_HABIT_XP,
      id,
      monthKey,
      lineageId: id,
      streak: 0,
      completedToday: false,
      missedToday: false,
      completedDates: [],
      missedDates: [],
      createdAt,
      history7d: [false, false, false, false, false, false, false],
    };
    const { xp: _omitXp, ...serverHabit } = newHabit;
    setState((prev) => ({
      ...prev,
      habits: [newHabit, ...prev.habits],
    }));
    notify(
      `Habit "${habit.title}" added to ${formatMonthKeyLabel(monthKey)} (+${FIXED_HABIT_XP} XP)`
    );
    enqueueSync(() => entitiesApi.createHabit(serverHabit), true);
  };

  const toggleHabitFloorDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;
    const existingFloors = target.floorDates ?? [];
    const wasFloor = existingFloors.includes(dateKey);
    const nextFloors = wasFloor
      ? existingFloors.filter((d) => d !== dateKey)
      : [...existingFloors, dateKey].sort();
    const nextDone = wasFloor
      ? (target.completedDates ?? [])
      : (target.completedDates ?? []).filter((d) => d !== dateKey);
    const nextMissed = wasFloor
      ? (target.missedDates ?? [])
      : (target.missedDates ?? []).filter((d) => d !== dateKey);
    const nextShields = wasFloor
      ? (target.shieldDates ?? [])
      : (target.shieldDates ?? []).filter((d) => d !== dateKey);

    notify(
      !wasFloor
        ? `+${FIXED_HABIT_FLOOR_XP} XP • Streak saved with floor rep for "${target.title}"`
        : `Cleared floor rep for "${target.title}"`
    );

    const rolling = getRolling7Days();
    const targetLineage = target.lineageId || target.id;
    const protectedSet = new Set([...nextDone, ...nextFloors, ...nextShields]);
    setState((prev) => {
      const nextStreak = computeLineageStreak(
        prev.habits,
        targetLineage,
        id,
        nextDone,
        nextFloors,
        nextShields
      );
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id === id) {
            return {
              ...h,
              completedDates: nextDone,
              floorDates: nextFloors,
              shieldDates: nextShields,
              missedDates: nextMissed,
              completedToday: nextDone.includes(todayKey),
              floorToday: nextFloors.includes(todayKey),
              shieldToday: nextShields.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => protectedSet.has(d.key)),
              streak: nextStreak,
            };
          }
          if ((h.lineageId || h.id) === targetLineage) {
            return { ...h, streak: nextStreak };
          }
          return h;
        }),
      };
    });

    enqueueSync(
      () =>
        entitiesApi.toggleHabitDate(id, {
          dateKey,
          mode: 'floor',
          active: !wasFloor,
        }),
      true
    );
  };

  const toggleHabitShieldDate = (id: string, dateKey: string) => {
    const todayKey = toDateKey();
    const target = stateRef.current.habits.find((h) => h.id === id);
    if (!target) return;
    const monthKey = target.monthKey || toMonthKey();
    const existingShields = target.shieldDates ?? [];
    const wasShield = existingShields.includes(dateKey);

    if (!wasShield) {
      const usedThisMonth = stateRef.current.habits.reduce(
        (sum, h) =>
          sum +
          (h.shieldDates ?? []).filter((d) => d.startsWith(monthKey)).length,
        0
      );
      if (usedThisMonth >= MAX_STREAK_SHIELDS_PER_MONTH) {
        notify(`Monthly shield limit (${MAX_STREAK_SHIELDS_PER_MONTH}) reached`);
        return;
      }
      const bestStreak = stateRef.current.habits.reduce(
        (m, h) => Math.max(m, h.streak ?? 0),
        0
      );
      const earned = Math.min(
        MAX_STREAK_SHIELDS_PER_MONTH,
        Math.floor(bestStreak / SHIELD_EARN_STREAK_DAYS)
      );
      if (usedThisMonth >= earned) {
        notify(`Build a ${SHIELD_EARN_STREAK_DAYS}-day streak to earn a streak shield`);
        return;
      }
    }

    const nextShields = wasShield
      ? existingShields.filter((d) => d !== dateKey)
      : [...existingShields, dateKey].sort();
    const nextDone = wasShield
      ? (target.completedDates ?? [])
      : (target.completedDates ?? []).filter((d) => d !== dateKey);
    const nextFloors = wasShield
      ? (target.floorDates ?? [])
      : (target.floorDates ?? []).filter((d) => d !== dateKey);
    const nextMissed = wasShield
      ? (target.missedDates ?? [])
      : (target.missedDates ?? []).filter((d) => d !== dateKey);

    notify(
      !wasShield
        ? `Streak Shield applied to "${target.title}" (${dateKey})`
        : `Removed Streak Shield from "${target.title}"`
    );

    const rolling = getRolling7Days();
    const targetLineage = target.lineageId || target.id;
    const protectedSet = new Set([...nextDone, ...nextFloors, ...nextShields]);
    setState((prev) => {
      const nextStreak = computeLineageStreak(
        prev.habits,
        targetLineage,
        id,
        nextDone,
        nextFloors,
        nextShields
      );
      return {
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id === id) {
            return {
              ...h,
              completedDates: nextDone,
              floorDates: nextFloors,
              shieldDates: nextShields,
              missedDates: nextMissed,
              completedToday: nextDone.includes(todayKey),
              floorToday: nextFloors.includes(todayKey),
              shieldToday: nextShields.includes(todayKey),
              missedToday: nextMissed.includes(todayKey),
              history7d: rolling.map((d) => protectedSet.has(d.key)),
              streak: nextStreak,
            };
          }
          if ((h.lineageId || h.id) === targetLineage) {
            return { ...h, streak: nextStreak };
          }
          return h;
        }),
      };
    });

    enqueueSync(
      () =>
        entitiesApi.toggleHabitDate(id, {
          dateKey,
          mode: 'shield',
          active: !wasShield,
        }),
      true
    );
  };

  const logHabitTrigger = (id: string, mood: string, cueNote?: string) => {
    const todayKey = toDateKey();
    const triggerId = `trg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const trigger = {
      id: triggerId,
      habitId: id,
      dateKey: todayKey,
      mood: mood.trim() || 'stressed',
      cueNote: cueNote?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id
          ? { ...h, triggers: [trigger, ...(h.triggers ?? [])] }
          : h
      ),
    }));
    notify('Trigger logged — awareness rewires the loop');
    enqueueSync(() =>
      entitiesApi.logHabitTrigger(id, {
        id: triggerId,
        dateKey: todayKey,
        mood: trigger.mood,
        cueNote: trigger.cueNote,
      })
    );
  };

  const logUrgeSurf = (id: string, durationSec = 60) => {
    const todayKey = toDateKey();
    const surfId = `urg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const surf = {
      id: surfId,
      habitId: id,
      durationSec,
      dateKey: todayKey,
      xpEarned: FIXED_URGE_SURF_XP,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === id
          ? { ...h, urgeSurfs: [surf, ...(h.urgeSurfs ?? [])] }
          : h
      ),
    }));
    notify(`+${FIXED_URGE_SURF_XP} XP • Urge surfed! You kept control.`);
    enqueueSync(
      () =>
        entitiesApi.logUrgeSurf(id, {
          id: surfId,
          dateKey: todayKey,
          durationSec,
        }),
      true
    );
  };

  const updateHabit = (
    id: string,
    patch: Partial<
      Pick<
        Habit,
        | 'title'
        | 'pillar'
        | 'targetDaysPerWeek'
        | 'cue'
        | 'habitType'
        | 'floorVersion'
        | 'phase'
        | 'anchorHabitId'
        | 'goalId'
        | 'linkedWorkoutCategory'
      >
    >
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
        habitType: patch.habitType,
        floorVersion:
          patch.floorVersion === undefined ? undefined : patch.floorVersion || null,
        phase: patch.phase,
        anchorHabitId:
          patch.anchorHabitId === undefined ? undefined : patch.anchorHabitId || null,
        goalId: patch.goalId === undefined ? undefined : patch.goalId || null,
        linkedWorkoutCategory:
          patch.linkedWorkoutCategory === undefined
            ? undefined
            : patch.linkedWorkoutCategory || null,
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
    toggleHabitFloorDate,
    toggleHabitShieldDate,
    logHabitTrigger,
    logUrgeSurf,
    checkAllHabitsToday,
    copyHabitsFromMonth,
    addHabit,
    updateHabit,
    reorderHabits,
    moveHabit,
    deleteHabit,
  };
  }, [stateRef, setState, enqueueSync, notify]);
}
