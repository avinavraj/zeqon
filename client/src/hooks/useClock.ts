import { useEffect, useState } from 'react';
import { toDateKey, toMonthKey } from '../../../shared/dateUtils';

export interface ClockSnapshot {
  todayKey: string;
  currentMonthKey: string;
  hour: number;
  isEvening: boolean;
}

function readClockSnapshot(now: Date = new Date()): ClockSnapshot {
  const todayKey = toDateKey(now);
  const hour = now.getHours();
  return {
    todayKey,
    currentMonthKey: toMonthKey(now),
    hour,
    isEvening: hour >= 17,
  };
}

/**
 * Lightweight wall-clock hook that stays synchronized across minute/hour
 * boundaries, overnight midnights, month rollovers, and tab visibility changes.
 */
export function useClock(): ClockSnapshot {
  const [snapshot, setSnapshot] = useState<ClockSnapshot>(() => readClockSnapshot());

  useEffect(() => {
    let timerId: number | null = null;

    const refresh = () => {
      const next = readClockSnapshot();
      setSnapshot((prev) =>
        prev.todayKey === next.todayKey &&
        prev.currentMonthKey === next.currentMonthKey &&
        prev.hour === next.hour
          ? prev
          : next
      );
    };

    const scheduleNextMinute = () => {
      const now = new Date();
      const msUntilNextMinute =
        (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 50;
      timerId = window.setTimeout(() => {
        refresh();
        scheduleNextMinute();
      }, Math.max(1000, msUntilNextMinute));
    };

    const onVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refresh();
    };

    scheduleNextMinute();
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    window.addEventListener('focus', onVisibilityOrFocus);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.removeEventListener('focus', onVisibilityOrFocus);
    };
  }, []);

  return snapshot;
}
