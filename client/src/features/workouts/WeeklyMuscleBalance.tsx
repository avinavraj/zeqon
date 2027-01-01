import React, { useEffect, useMemo, useState } from 'react';
import { addDaysToKey } from '../../../../shared/dateUtils';
import { useClock } from '../../hooks/useClock';
import type { WorkoutSession } from '../../types/zeqon';
import {
  formatSlugLabel,
  loadRepDbExercises,
  type RepDbExercise,
} from './repdbService';

function normalizeKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export const WeeklyMuscleBalance: React.FC<{
  workouts: WorkoutSession[];
}> = ({ workouts }) => {
  const { todayKey } = useClock();
  const [catalog, setCatalog] = useState<RepDbExercise[]>([]);

  const hasRecent = useMemo(() => {
    const cutoff = addDaysToKey(todayKey, -6);
    return workouts.some((w) => w.dateISO >= cutoff && w.dateISO <= todayKey);
  }, [workouts, todayKey]);

  useEffect(() => {
    if (!hasRecent) return;
    let active = true;
    loadRepDbExercises()
      .then((res) => {
        if (active) setCatalog(res.exercises);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hasRecent]);

  const stats = useMemo(() => {
    const cutoff = addDaysToKey(todayKey, -6);
    const recent = workouts.filter(
      (w) => w.dateISO >= cutoff && w.dateISO <= todayKey
    );
    if (recent.length === 0 || catalog.length === 0) return [];

    const muscleByName = new Map<string, string[]>();
    for (const ex of catalog) {
      if (ex.primary_muscles && ex.primary_muscles.length > 0) {
        muscleByName.set(normalizeKey(ex.name_en), ex.primary_muscles);
      }
    }

    const counts = new Map<string, number>();
    for (const wo of recent) {
      for (const ex of wo.exercises) {
        const muscles = muscleByName.get(normalizeKey(ex.name));
        if (!muscles) continue;
        const setCount =
          ex.setEntries && ex.setEntries.length > 0
            ? ex.setEntries.filter((s) => s.completed).length
            : Math.max(1, ex.sets || 1);
        if (setCount <= 0) continue;
        for (const m of muscles) {
          counts.set(m, (counts.get(m) ?? 0) + setCount);
        }
      }
    }

    return Array.from(counts.entries())
      .map(([slug, sets]) => ({ slug, label: formatSlugLabel(slug), sets }))
      .sort((a, b) => b.sets - a.sets)
      .slice(0, 6);
  }, [workouts, catalog]);

  if (stats.length === 0) return null;

  const maxSets = Math.max(1, ...stats.map((s) => s.sets));

  return (
    <div className="neu-card rounded-2xl px-4 py-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
          Weekly Muscle Balance
        </p>
        <span className="text-[10px] text-zeqon-subtle">Last 7 days · sets</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
        {stats.map((item) => {
          const pct = Math.max(14, Math.round((item.sets / maxSets) * 100));
          return (
            <div key={item.slug} className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                <span className="font-medium text-zeqon-ink truncate">
                  {item.label}
                </span>
                <span className="text-zeqon-muted tabular-nums flex-shrink-0">
                  {item.sets}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-zeqon-accent/75"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
