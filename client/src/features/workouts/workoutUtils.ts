import { parseDateKey, parseMonthKey, toDateKey } from '../../../../shared/dateUtils';
import type { ExerciseEntry, WorkoutSession } from '../../types/zeqon';

/** Get Monday (YYYY-MM-DD) for the ISO week containing `dateKey` */
export function getMondayKey(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  const day = dt.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return toDateKey(dt);
}

export interface StreakWeekRow {
  mondayKey: string;
  days: Array<{
    dateKey: string;
    dayNum: number;
    inMonth: boolean;
    isToday: boolean;
    isFuture: boolean;
    hasCali: boolean;
    hasYoga: boolean;
    sessionCount: number;
  }>;
  hasWorkout: boolean;
  isCurrentWeek: boolean;
  isStreakHead: boolean;
  streakCountAtWeek: number;
}

/** Build Strava-style Mon–Sun weekly streak calendar rows for `monthKey` */
export function buildWorkoutStreakCalendar(
  monthKey: string,
  workouts: WorkoutSession[],
  todayKey: string = toDateKey()
): {
  weekStreak: number;
  totalActivities: number;
  rows: StreakWeekRow[];
} {
  const byDate = new Map<
    string,
    { hasCali: boolean; hasYoga: boolean; count: number }
  >();
  const activeMondays = new Set<string>();

  for (const w of workouts) {
    if (!w.dateISO) continue;
    const prev = byDate.get(w.dateISO) ?? {
      hasCali: false,
      hasYoga: false,
      count: 0,
    };
    byDate.set(w.dateISO, {
      hasCali: prev.hasCali || w.category === 'calisthenics',
      hasYoga: prev.hasYoga || w.category === 'yoga',
      count: prev.count + 1,
    });
    activeMondays.add(getMondayKey(w.dateISO));
  }

  // Compute current consecutive weekly streak (allow current week to be still in progress)
  const currentMonday = getMondayKey(todayKey);
  const cursor = parseDateKey(currentMonday);
  if (!activeMondays.has(currentMonday)) {
    cursor.setDate(cursor.getDate() - 7);
  }
  let weekStreak = 0;
  for (let i = 0; i < 520; i++) {
    const key = toDateKey(cursor);
    if (activeMondays.has(key)) {
      weekStreak += 1;
      cursor.setDate(cursor.getDate() - 7);
    } else {
      break;
    }
  }

  // Compute cumulative streak number ending at each active Monday for the flame badge
  const streakAtMonday = new Map<string, number>();
  const sortedMondays = Array.from(activeMondays).sort();
  let run = 0;
  let prevMonKey: string | null = null;
  for (const mon of sortedMondays) {
    if (prevMonKey) {
      const prevDt = parseDateKey(prevMonKey);
      prevDt.setDate(prevDt.getDate() + 7);
      run = toDateKey(prevDt) === mon ? run + 1 : 1;
    } else {
      run = 1;
    }
    streakAtMonday.set(mon, run);
    prevMonKey = mon;
  }

  // Build Mon-Sun rows covering every week touching selected month
  const firstOfMonth = parseMonthKey(monthKey);
  const year = firstOfMonth.getFullYear();
  const month = firstOfMonth.getMonth();
  const lastOfMonth = new Date(year, month + 1, 0);

  const startMonday = parseDateKey(getMondayKey(toDateKey(firstOfMonth)));
  const endMonday = parseDateKey(getMondayKey(toDateKey(lastOfMonth)));

  const rows: StreakWeekRow[] = [];
  const rowCursor = new Date(startMonday);
  let lastActiveRowIdx = -1;

  while (rowCursor <= endMonday) {
    const mondayKey = toDateKey(rowCursor);
    const days: StreakWeekRow['days'] = [];
    let hasWorkout = false;
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(rowCursor);
      cellDate.setDate(rowCursor.getDate() + d);
      const dateKey = toDateKey(cellDate);
      const info = byDate.get(dateKey);
      if (info && info.count > 0) hasWorkout = true;
      days.push({
        dateKey,
        dayNum: cellDate.getDate(),
        inMonth: dateKey.startsWith(monthKey),
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
        hasCali: Boolean(info?.hasCali),
        hasYoga: Boolean(info?.hasYoga),
        sessionCount: info?.count ?? 0,
      });
    }
    if (hasWorkout) lastActiveRowIdx = rows.length;
    rows.push({
      mondayKey,
      days,
      hasWorkout,
      isCurrentWeek: mondayKey === currentMonday,
      isStreakHead: false,
      streakCountAtWeek: streakAtMonday.get(mondayKey) ?? 0,
    });
    rowCursor.setDate(rowCursor.getDate() + 7);
  }

  if (lastActiveRowIdx >= 0) {
    rows[lastActiveRowIdx].isStreakHead = true;
  }

  return {
    weekStreak,
    totalActivities: workouts.length,
    rows,
  };
}

/** Find the most recent logged performance for a movement name */
export function getLastExercisePerformance(
  name: string,
  unit: ExerciseEntry['unit'],
  workouts: WorkoutSession[],
  excludeWorkoutId?: string | null
): { dateISO: string; summary: string; peakValue: number; weightKg?: number } | null {
  const clean = name.trim().toLowerCase();
  if (!clean) return null;
  const sorted = [...workouts].sort((a, b) => b.dateISO.localeCompare(a.dateISO));
  for (const wo of sorted) {
    if (excludeWorkoutId && wo.id === excludeWorkoutId) continue;
    for (const ex of wo.exercises) {
      if (ex.name.trim().toLowerCase() !== clean || ex.unit !== unit) continue;
      if (ex.setEntries && ex.setEntries.length > 0) {
        const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
        const pool = done.length > 0 ? done : ex.setEntries;
        const maxLoad = pool.reduce(
          (m, s) => (s.weightKg && s.weightKg > m ? s.weightKg : m),
          0
        );
        const peak = Math.max(0, ...pool.map((s) => s.value));
        return {
          dateISO: wo.dateISO,
          peakValue: peak,
          weightKg: maxLoad > 0 ? maxLoad : undefined,
          summary: `${pool.length}×${peak} ${unit}${maxLoad > 0 ? ` @+${maxLoad}kg` : ''}`,
        };
      }
      return {
        dateISO: wo.dateISO,
        peakValue: ex.amount,
        summary: `${ex.sets}×${ex.amount} ${ex.unit}`,
      };
    }
  }
  return null;
}

export interface MonthlyVolumeStats {
  totalReps: number;
  totalHoldSec: number;
  totalTonnageKg: number;
  avgDurationMin: number;
}

export function computeMonthlyVolume(workouts: WorkoutSession[]): MonthlyVolumeStats {
  let totalReps = 0;
  let totalHoldSec = 0;
  let totalTonnageKg = 0;
  let totalDur = 0;

  for (const wo of workouts) {
    totalDur += wo.durationMin;
    for (const ex of wo.exercises) {
      if (ex.setEntries && ex.setEntries.length > 0) {
        const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
        const pool = done.length > 0 ? done : ex.setEntries;
        for (const s of pool) {
          if (ex.unit === 'reps') {
            totalReps += s.value;
            if (s.weightKg && s.weightKg > 0) {
              totalTonnageKg += s.value * s.weightKg;
            }
          } else if (ex.unit === 'sec') {
            totalHoldSec += s.value;
          } else if (ex.unit === 'min') {
            totalHoldSec += s.value * 60;
          } else if (ex.unit === 'kg' && s.value > 0) {
            totalTonnageKg += s.value;
          }
        }
      } else if (ex.unit === 'reps') {
        totalReps += ex.sets * ex.amount;
      } else if (ex.unit === 'sec') {
        totalHoldSec += ex.sets * ex.amount;
      } else if (ex.unit === 'min') {
        totalHoldSec += ex.sets * ex.amount * 60;
      } else if (ex.unit === 'kg' && ex.amount > 0) {
        totalTonnageKg += ex.sets * ex.amount;
      }
    }
  }

  return {
    totalReps,
    totalHoldSec,
    totalTonnageKg: Math.round(totalTonnageKg),
    avgDurationMin: workouts.length > 0 ? Math.round(totalDur / workouts.length) : 0,
  };
}

import { computeE1Rm } from '../../../../shared/xpEngine';

export interface MovementHistoryPoint {
  dateISO: string;
  label: string;
  score: number;
  detail: string;
}

/** Build chronological progression points for a movement (unit-isolated, e1RM if weighted) */
export function buildMovementHistory(
  movementName: string,
  workouts: WorkoutSession[]
): { unit: ExerciseEntry['unit']; isWeighted: boolean; points: MovementHistoryPoint[] } {
  const clean = movementName.trim().toLowerCase();
  const points: MovementHistoryPoint[] = [];
  let unit: ExerciseEntry['unit'] = 'reps';
  let hasUnit = false;
  let isWeighted = false;

  const chrono = [...workouts].sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  // Lock chart unit to the latest matching session so incompatible units never mix
  for (let i = chrono.length - 1; i >= 0 && !hasUnit; i--) {
    for (const ex of chrono[i].exercises) {
      if (ex.name.trim().toLowerCase() === clean) {
        unit = ex.unit;
        hasUnit = true;
        break;
      }
    }
  }
  const hasWeighted = chrono.some((wo) =>
    wo.exercises.some(
      (ex) =>
        ex.name.trim().toLowerCase() === clean &&
        ex.unit === unit &&
        unit === 'reps' &&
        (ex.setEntries ?? []).some((s) => s.completed && s.value > 0 && (s.weightKg ?? 0) > 0)
    )
  );
  isWeighted = hasWeighted;

  for (const wo of chrono) {
    for (const ex of wo.exercises) {
      if (ex.name.trim().toLowerCase() !== clean || ex.unit !== unit) continue;
      let score = ex.amount;
      let detail = `${ex.sets}×${ex.amount} ${ex.unit}`;

      if (ex.setEntries && ex.setEntries.length > 0) {
        const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
        if (done.length === 0) continue;
        let best1Rm = 0;
        let peakVal = 0;
        let bestLoad = 0;
        for (const s of done) {
          if (s.value > peakVal) peakVal = s.value;
          const w = s.weightKg && s.weightKg > 0 ? s.weightKg : 0;
          if (w > bestLoad) bestLoad = w;
          if (w > 0 && ex.unit === 'reps') {
            const e1rm = computeE1Rm(w, s.value);
            if (e1rm > best1Rm) best1Rm = e1rm;
          }
        }
        if (hasWeighted) {
          if (best1Rm <= 0) continue;
          score = best1Rm;
          detail = `+${bestLoad}kg • e1RM ${best1Rm}kg`;
        } else {
          score = peakVal;
          detail = `${done.length}×${peakVal} ${ex.unit}`;
        }
      } else if (hasWeighted) {
        continue;
      }

      points.push({
        dateISO: wo.dateISO,
        label: wo.dateISO.slice(5),
        score,
        detail,
      });
    }
  }

  return { unit, isWeighted, points: points.slice(-12) };
}
