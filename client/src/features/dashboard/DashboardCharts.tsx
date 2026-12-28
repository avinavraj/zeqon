import React, { memo, useMemo, useState } from 'react';
import { FIXED_HABIT_MISS_XP, useZeqon } from '../../app/providers/ZeqonContext';
import { Habit, LifePillar } from '../../types/zeqon';
import {
  getHabitEffectiveMissDates,
  getRolling7Days,
  toDateKey,
} from '../../../../shared/dateUtils';

interface WeeklyBarChartProps {
  habits: Habit[];
  dailyTarget: number;
}

export const WeeklyExecutionBarChart: React.FC<WeeklyBarChartProps> = memo(({
  habits,
  dailyTarget,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const rolling7 = useMemo(() => getRolling7Days(), []);
  const todayKey = useMemo(() => toDateKey(), []);

  const bars = useMemo(() => {
    const totalHabits = Math.max(1, habits.length);
    // Precompute each habit's date & miss sets once instead of per-day loops
    const habitSets = habits.map((h) => ({
      xp: h.xp,
      doneSet: new Set(h.completedDates ?? []),
      missSet: new Set(
        getHabitEffectiveMissDates({
          completedDates: h.completedDates,
          missedDates: h.missedDates,
          createdAt: h.createdAt,
          monthKey: h.monthKey,
          todayKey,
        })
      ),
    }));

    return rolling7.map((day) => {
      let doneCount = 0;
      let xp = 0;
      for (const h of habitSets) {
        if (h.doneSet.has(day.key)) {
          doneCount++;
          xp += h.xp;
        } else if (h.missSet.has(day.key)) {
          xp -= FIXED_HABIT_MISS_XP;
        }
      }
      const pct = Math.round((doneCount / totalHabits) * 100);
      return {
        label: day.shortLabel,
        count: doneCount,
        total: habits.length,
        xp,
        pct,
        isToday: day.isToday,
      };
    });
  }, [habits, rolling7, todayKey]);

  const { maxXp, avgPct } = useMemo(() => {
    const mx = Math.max(dailyTarget, ...bars.map((b) => b.xp), 100);
    const avg =
      bars.length > 0
        ? Math.round(bars.reduce((acc, b) => acc + b.pct, 0) / bars.length)
        : 0;
    return { maxXp: mx, avgPct: avg };
  }, [bars, dailyTarget]);
  const activeBar = hoveredIdx !== null ? bars[hoveredIdx] : bars[bars.length - 1];

  const targetLinePct = Math.min(95, Math.round((dailyTarget / maxXp) * 100));

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            {bars.length}-Day Velocity • Target {dailyTarget} XP
          </p>
          <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Daily Habit XP & Consistency
          </h3>
        </div>

        <div className="neu-inset rounded-xl px-3 py-1.5 text-right tabular-nums">
          <p className="text-[10px] font-semibold text-zeqon-subtle">
            {activeBar.label} • {activeBar.count}/{activeBar.total} habits
          </p>
          <p className="text-xs font-bold text-zeqon-ink">
            <span className={activeBar.xp < 0 ? 'text-red-500' : ''}>
              {activeBar.xp >= 0 ? `+${activeBar.xp}` : activeBar.xp} XP
            </span>{' '}
            <span className="text-zeqon-accent">({activeBar.pct}%)</span>
          </p>
        </div>
      </div>

      {/* Interactive Bar Chart */}
      <div className="relative h-44 flex items-end justify-between gap-2 sm:gap-3 pt-4 pb-1 px-1">
        <div
          aria-hidden="true"
          className="absolute left-0 right-0 border-t border-dashed border-black/15 dark:border-white/15 pointer-events-none"
          style={{ bottom: `${Math.max(16, targetLinePct * 0.84 + 22)}px` }}
        />

        {bars.map((bar, idx) => {
          const heightPct =
            bar.xp <= 0 ? 6 : Math.max(8, Math.round((bar.xp / maxXp) * 100));
          const isHovered = hoveredIdx === idx;

          return (
            <button
              key={bar.label}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              className="flex-1 h-full flex flex-col items-center justify-end gap-2 group outline-none"
            >
              <span
                className={`text-[10px] font-semibold tabular-nums transition-opacity ${
                  isHovered || bar.isToday
                    ? 'opacity-100 text-zeqon-ink'
                    : 'opacity-0 group-hover:opacity-100 text-zeqon-muted'
                }`}
              >
                {bar.xp}
              </span>

              <div className="w-full max-w-[34px] h-[118px] rounded-xl neu-inset p-1 flex items-end overflow-hidden">
                <div
                  className="w-full h-full rounded-lg origin-bottom transition-[transform,background-color] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `scaleY(${(heightPct / 100).toFixed(3)})`,
                    backgroundColor:
                      bar.xp < 0
                        ? '#ef4444'
                        : bar.isToday
                          ? 'var(--accent-primary)'
                          : isHovered
                            ? 'var(--text-secondary)'
                            : 'rgba(132, 141, 154, 0.42)',
                  }}
                />
              </div>

              <span
                className={`text-[10.5px] font-semibold ${
                  bar.isToday ? 'text-zeqon-accent' : 'text-zeqon-subtle'
                }`}
              >
                {bar.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-3 mt-2 border-t border-black/5 dark:border-white/5 text-[11px] text-zeqon-muted tabular-nums">
        <span>
          {bars.length}-Day Average Completion:{' '}
          <strong className="text-zeqon-ink">{avgPct}%</strong>
        </span>
        <span>Hover any bar to inspect</span>
      </div>
    </div>
  );
});

interface PieSlice {
  id: LifePillar;
  label: string;
  score: number;
  color: string;
}

interface DistributionPieChartProps {
  pillarScores: Record<LifePillar, number>;
  activePillars: LifePillar[];
  pinnedPillar: LifePillar | null;
  onTogglePin: (id: LifePillar | null) => void;
}

const TOTAL_BLOCKS = 24;

function buildRadialBlockPath(
  index: number,
  total: number,
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  gapDeg = 3.2
): string {
  const step = 360 / total;
  const a1 = ((index * step + gapDeg / 2 - 90) * Math.PI) / 180;
  const a2 = (((index + 1) * step - gapDeg / 2 - 90) * Math.PI) / 180;

  const x1o = cx + rOut * Math.cos(a1);
  const y1o = cy + rOut * Math.sin(a1);
  const x2o = cx + rOut * Math.cos(a2);
  const y2o = cy + rOut * Math.sin(a2);
  const x2i = cx + rIn * Math.cos(a2);
  const y2i = cy + rIn * Math.sin(a2);
  const x1i = cx + rIn * Math.cos(a1);
  const y1i = cy + rIn * Math.sin(a1);

  return `M ${x1o.toFixed(2)} ${y1o.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${x2o.toFixed(
    2
  )} ${y2o.toFixed(2)} L ${x2i.toFixed(2)} ${y2i.toFixed(
    2
  )} A ${rIn} ${rIn} 0 0 0 ${x1i.toFixed(2)} ${y1i.toFixed(2)} Z`;
}

export const DistributionPieChart: React.FC<DistributionPieChartProps> = memo(({
  pillarScores,
  activePillars,
  pinnedPillar,
  onTogglePin,
}) => {
  const { pillars } = useZeqon();
  const [hoveredId, setHoveredId] = useState<LifePillar | null>(null);

  const items: PieSlice[] = useMemo(() => {
    const validActive = activePillars.filter((pid) => Boolean(pillars[pid]));
    const sourceIds =
      validActive.length > 0 ? validActive : Object.keys(pillars);
    return sourceIds.map((pid) => {
      const score = Math.max(0, Math.min(100, pillarScores[pid] ?? 0));
      const meta = pillars[pid];
      return {
        id: pid,
        label: meta.label,
        score,
        color: meta.color,
      };
    });
  }, [activePillars, pillarScores, pillars]);

  const overallAvg =
    items.length > 0
      ? Math.round(items.reduce((sum, s) => sum + s.score, 0) / items.length)
      : 0;

  const activeId = hoveredId ?? pinnedPillar;
  const focusedItem = activeId
    ? items.find((s) => s.id === activeId) ?? null
    : null;

  const displayPct = focusedItem ? focusedItem.score : overallAvg;
  const displayLabel = focusedItem ? focusedItem.label : 'Overall';
  const litCount = Math.round((displayPct / 100) * TOTAL_BLOCKS);

  const blockPaths = useMemo(
    () =>
      Array.from({ length: TOTAL_BLOCKS }, (_, i) =>
        buildRadialBlockPath(i, TOTAL_BLOCKS, 80, 80, 47, 73)
      ),
    []
  );

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Overall Balance
          </p>
          <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Transformation Progress
          </h3>
        </div>
        {pinnedPillar ? (
          <button
            type="button"
            onClick={() => onTogglePin(null)}
            className="text-[10.5px] font-semibold text-zeqon-accent hover:underline"
          >
            Pinned • Clear
          </button>
        ) : (
          <span className="text-[10.5px] font-medium text-zeqon-subtle">
            Click to pin
          </span>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5 my-auto py-1">
        {/* Monochrome 24-Block Radial Dial */}
        <div className="relative w-[166px] h-[166px] flex items-center justify-center flex-shrink-0">
          <svg
            viewBox="0 0 160 160"
            className="w-full h-full"
            role="img"
            aria-label={`${displayLabel} ${displayPct}%`}
          >
            {blockPaths.map((d, idx) => {
              const isLit = idx < litCount;
              return (
                <path
                  key={idx}
                  d={d}
                  strokeLinejoin="round"
                  strokeWidth={1.2}
                  className={`transition-colors duration-200 ${
                    isLit ? 'dial-block-active' : 'dial-block-empty'
                  }`}
                />
              );
            })}
          </svg>

          {/* Clean Hollow Center Readout */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6">
            <span className="font-bold tracking-tight text-[28px] text-zeqon-ink leading-none tabular-nums">
              {displayPct}%
            </span>
            <span className="text-[10px] font-medium text-zeqon-muted mt-1 truncate max-w-[78px]">
              {displayLabel}
            </span>
          </div>
        </div>

        {/* Clean Monochrome Interactive Legend */}
        <div className="flex-1 w-full divide-y divide-black/[0.05] dark:divide-white/[0.05]">
          {items.map((item) => {
            const isFocused = focusedItem?.id === item.id;
            const isPinned = pinnedPillar === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTogglePin(isPinned ? null : item.id)}
                onMouseEnter={() => setHoveredId(item.id)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(item.id)}
                onBlur={() => setHoveredId(null)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-left transition-colors duration-75 rounded-lg ${
                  isFocused
                    ? 'neu-inset text-zeqon-ink'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-1.5 h-1.5 rounded-full flex-shrink-0 transition-colors ${
                      isFocused || isPinned
                        ? 'bg-zeqon-accent'
                        : 'bg-zeqon-subtle'
                    }`}
                  />
                  <span
                    className={`text-xs truncate ${
                      isFocused ? 'font-semibold text-zeqon-ink' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </span>
                <span className="text-xs font-semibold text-zeqon-ink tabular-nums ml-2">
                  {item.score}%
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
