import React, { memo, useMemo, useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { LifePillar } from '../../types/zeqon';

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
