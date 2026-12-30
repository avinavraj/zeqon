import React, { useEffect, useMemo, useState } from 'react';
import type { WorkoutSession } from '../../types/zeqon';
import type { PersonalBest } from '../../lib/deriveMetrics';
import {
  buildMovementHistory,
  computeMonthlyVolume,
} from './workoutUtils';

export const WorkoutProgressPanel: React.FC<{
  monthWorkouts: WorkoutSession[];
  allWorkouts: WorkoutSession[];
  personalBests: PersonalBest[];
}> = ({ monthWorkouts, allWorkouts, personalBests }) => {
  const volume = useMemo(
    () => computeMonthlyVolume(monthWorkouts),
    [monthWorkouts]
  );

  const movementNames = useMemo(() => {
    const names = new Set<string>();
    for (const pr of personalBests) names.add(pr.name);
    return Array.from(names);
  }, [personalBests]);

  const [selectedMovement, setSelectedMovement] = useState<string>(
    () => movementNames[0] ?? ''
  );

  useEffect(() => {
    if (
      movementNames.length > 0 &&
      !movementNames.includes(selectedMovement)
    ) {
      setSelectedMovement(movementNames[0]);
    }
  }, [movementNames, selectedMovement]);

  const history = useMemo(
    () =>
      selectedMovement
        ? buildMovementHistory(selectedMovement, allWorkouts)
        : null,
    [selectedMovement, allWorkouts]
  );

  const maxScore = useMemo(
    () =>
      history && history.points.length > 0
        ? Math.max(1, ...history.points.map((p) => p.score))
        : 1,
    [history]
  );

  const latestPoint =
    history && history.points.length > 0
      ? history.points[history.points.length - 1]
      : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 flex-1">
      {/* Progression Chart Tile — clean, matte, minimal */}
      <div className="sm:col-span-7 neu-card rounded-2xl p-4 flex flex-col justify-between gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Progression
            </p>
            <p className="text-[11px] text-zeqon-muted truncate mt-0.5">
              {history && latestPoint
                ? history.isWeighted
                  ? `Latest: ${latestPoint.detail}`
                  : `Latest: ${latestPoint.score} ${history.unit} · ${latestPoint.dateISO}`
                : 'Select a movement to view history'}
            </p>
          </div>
          {movementNames.length > 0 && (
            <select
              id="progression-movement"
              name="progressionMovement"
              aria-label="Select movement for progression chart"
              value={selectedMovement}
              onChange={(e) => setSelectedMovement(e.target.value)}
              className="neu-inset rounded-xl px-2.5 py-1 text-[11px] font-semibold text-zeqon-ink outline-none max-w-[165px]"
            >
              {movementNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>

        {!history || history.points.length === 0 ? (
          <div className="neu-inset rounded-xl flex-1 min-h-[120px] flex flex-col items-center justify-center p-4 text-center">
            <p className="text-xs font-medium text-zeqon-muted">
              No logged sets for this movement yet.
            </p>
          </div>
        ) : history.points.length === 1 ? (
          <div className="neu-inset rounded-xl flex-1 min-h-[120px] p-4 flex flex-col justify-between">
            <div className="flex items-end gap-4 pt-1">
              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-semibold text-zeqon-muted tabular-nums">
                  {history.points[0].score}
                </span>
                <div className="w-7 h-12 rounded-md bg-zeqon-ink/20 dark:bg-white/25" />
                <span className="text-[9.5px] text-zeqon-subtle tabular-nums">
                  {history.points[0].label}
                </span>
              </div>
              <div className="pb-4 space-y-0.5">
                <p className="text-lg font-semibold text-zeqon-ink tabular-nums leading-tight">
                  {history.points[0].score}{' '}
                  <span className="text-xs font-normal text-zeqon-muted">
                    {history.isWeighted ? 'kg e1RM' : history.unit}
                  </span>
                </p>
                <p className="text-[11px] text-zeqon-subtle">
                  Baseline recorded · log one more session to draw your trend.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative flex-1 min-h-[120px] flex flex-col justify-end pt-3">
            {/* Subtle hairline grid */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-3 bottom-5 flex flex-col justify-between"
            >
              <div className="border-t border-black/[0.06] dark:border-white/[0.06]" />
              <div className="border-t border-black/[0.06] dark:border-white/[0.06]" />
              <div className="border-t border-black/[0.08] dark:border-white/[0.08]" />
            </div>

            <div className="relative flex items-end justify-around gap-2 h-[108px]">
              {history.points.map((pt, idx) => {
                const heightPct = Math.max(
                  14,
                  Math.round((pt.score / maxScore) * 100)
                );
                const isLatest = idx === history.points.length - 1;
                return (
                  <div
                    key={`${pt.dateISO}-${idx}`}
                    title={`${pt.dateISO}: ${pt.detail}`}
                    className="flex flex-col items-center gap-1 h-full justify-end min-w-0 flex-1 max-w-[36px]"
                  >
                    <span className="text-[9.5px] font-medium text-zeqon-subtle tabular-nums">
                      {pt.score}
                    </span>
                    <div
                      className={`w-full max-w-[20px] rounded-t-md transition-colors ${
                        isLatest
                          ? 'bg-zeqon-accent/80'
                          : 'bg-black/15 dark:bg-white/20 hover:bg-zeqon-accent/55'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[9px] text-zeqon-subtle tabular-nums truncate max-w-full">
                      {pt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Volume + PR Vault Column */}
      <div className="sm:col-span-5 flex flex-col gap-3.5">
        <div className="neu-card rounded-2xl p-4 space-y-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Monthly Output
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div className="neu-inset rounded-xl p-2 text-center">
              <p className="text-sm sm:text-base font-semibold text-zeqon-ink tabular-nums leading-tight">
                {volume.totalReps.toLocaleString()}
              </p>
              <p className="text-[9px] font-medium uppercase tracking-wider text-zeqon-subtle mt-0.5">
                Reps
              </p>
            </div>
            <div className="neu-inset rounded-xl p-2 text-center">
              <p className="text-sm sm:text-base font-semibold text-zeqon-ink tabular-nums leading-tight">
                {volume.totalHoldSec >= 60
                  ? `${Math.round(volume.totalHoldSec / 60)}m`
                  : `${volume.totalHoldSec}s`}
              </p>
              <p className="text-[9px] font-medium uppercase tracking-wider text-zeqon-subtle mt-0.5">
                Holds
              </p>
            </div>
            <div className="neu-inset rounded-xl p-2 text-center">
              <p className="text-sm sm:text-base font-semibold text-zeqon-ink tabular-nums leading-tight">
                {volume.totalTonnageKg.toLocaleString()}
              </p>
              <p className="text-[9px] font-medium uppercase tracking-wider text-zeqon-subtle mt-0.5">
                +kg
              </p>
            </div>
          </div>
        </div>

        <div className="neu-card rounded-2xl p-4 flex-1 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Personal Bests
            </p>
            <span className="text-[10px] text-zeqon-subtle tabular-nums">
              {personalBests.length}
            </span>
          </div>

          {personalBests.length === 0 ? (
            <p className="text-[11px] text-zeqon-muted neu-inset rounded-xl p-3 text-center my-auto">
              Log weighted sets or holds to track PRs.
            </p>
          ) : (
            <div className="space-y-1.5 overflow-y-auto max-h-[124px] pr-0.5">
              {personalBests.slice(0, 5).map((pr) => (
                <button
                  key={pr.key}
                  type="button"
                  onClick={() => setSelectedMovement(pr.name)}
                  className={`w-full rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[11px] transition-colors ${
                    selectedMovement === pr.name
                      ? 'bg-black/[0.06] dark:bg-white/[0.08] text-zeqon-ink'
                      : 'neu-inset hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="font-medium text-zeqon-ink truncate">
                    {pr.name}
                  </span>
                  <span className="font-semibold text-zeqon-muted tabular-nums flex-shrink-0">
                    {pr.estimated1Rm !== undefined
                      ? `${pr.estimated1Rm}kg`
                      : `${pr.bestAmount} ${pr.unit}`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
