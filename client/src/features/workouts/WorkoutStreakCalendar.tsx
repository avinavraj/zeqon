import React, { useMemo } from 'react';
import { formatMonthKeyLabel } from '../../../../shared/dateUtils';
import type { WorkoutSession } from '../../types/zeqon';
import { buildWorkoutStreakCalendar } from './workoutUtils';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

const StrengthIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M6.5 6.5v11" />
    <path d="M17.5 6.5v11" />
    <path d="M3.5 9.5v5" />
    <path d="M20.5 9.5v5" />
    <path d="M6.5 12h11" />
  </svg>
);

const YogaIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="5.5" r="2" />
    <path d="M12 9v4.5" />
    <path d="M7.5 11.5h9" />
    <path d="M6.5 18.5c1.5-2.6 3.4-4 5.5-4s4 1.4 5.5 4" />
  </svg>
);

const StreakFlameBadge: React.FC<{ count: number }> = ({ count }) => (
  <div
    className="relative w-8 h-8 flex items-center justify-center"
    title={`${count}-week streak`}
  >
    <svg
      viewBox="0 0 24 24"
      className="w-8 h-8"
      aria-hidden="true"
    >
      <path
        d="M12 2.2c.6 3.1 4.4 5.4 6 8.4a6.8 6.8 0 0 1-1.3 8.1A6.6 6.6 0 0 1 12 21a6.6 6.6 0 0 1-4.7-2.3 6.8 6.8 0 0 1-1.3-8.1c.6-1.2 1.4-2.2 2.3-3.2.1 1.4.8 2.4 1.8 2.9-.1-2.8.6-5.7 1.9-8.1Z"
        fill="#f97316"
      />
    </svg>
    <span
      className="absolute inset-0 flex items-center justify-center text-[10.5px] font-bold leading-none tabular-nums text-[#111316]"
      style={{ paddingTop: '7px' }}
    >
      {count}
    </span>
  </div>
);

export const WorkoutStreakCalendar: React.FC<{
  monthKey: string;
  workouts: WorkoutSession[];
  selectedDate: string | null;
  onSelectDate: (dateKey: string) => void;
  practice?: 'both' | 'calisthenics' | 'yoga';
}> = ({ monthKey, workouts, selectedDate, onSelectDate, practice = 'both' }) => {
  const { weekStreak, totalActivities, rows } = useMemo(
    () => buildWorkoutStreakCalendar(monthKey, workouts),
    [monthKey, workouts]
  );

  const firstActiveIdx = rows.findIndex((r) => r.hasWorkout);
  const lastActiveIdx = rows.reduce(
    (last, r, i) => (r.hasWorkout ? i : last),
    -1
  );
  const multiRowTrack = firstActiveIdx >= 0 && lastActiveIdx > firstActiveIdx;

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 h-full flex flex-col justify-between gap-4">
      {/* Header & Hero Stats */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold tracking-tight text-base sm:text-lg text-zeqon-ink leading-none">
            {formatMonthKeyLabel(monthKey)}
          </h2>
          <div className="flex items-center gap-2.5 text-[10.5px] font-medium text-zeqon-muted">
            {practice !== 'yoga' && (
              <span className="inline-flex items-center gap-1" title="Calisthenics">
                <span className="w-5 h-5 rounded-full bg-[#f4f6f8] text-[#111316] inline-flex items-center justify-center border border-black/10">
                  <StrengthIcon size={11} />
                </span>
                Cali
              </span>
            )}
            {practice !== 'calisthenics' && (
              <span className="inline-flex items-center gap-1" title="Yoga">
                <span className="w-5 h-5 rounded-full bg-zeqon-accent text-[#0d1214] inline-flex items-center justify-center">
                  <YogaIcon size={11} />
                </span>
                Yoga
              </span>
            )}
          </div>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-[10.5px] font-medium text-zeqon-subtle">
                Your Streak
              </p>
              <p className="font-semibold tracking-tight text-xl sm:text-2xl text-zeqon-ink tabular-nums leading-tight">
                {weekStreak} {weekStreak === 1 ? 'Week' : 'Weeks'}
              </p>
            </div>
            <div>
              <p className="text-[10.5px] font-medium text-zeqon-subtle">
                Streak Activities
              </p>
              <p className="font-semibold tracking-tight text-xl sm:text-2xl text-zeqon-ink tabular-nums leading-tight">
                {totalActivities}
              </p>
            </div>
          </div>

          {selectedDate && (
            <button
              type="button"
              onClick={() => onSelectDate(selectedDate)}
              className="px-2 py-0.5 rounded-full neu-inset text-[10px] font-semibold text-[#f97316] flex-shrink-0"
            >
              {selectedDate.slice(5)} ×
            </button>
          )}
        </div>
      </div>

      {/* Calendar Grid + Right Weekly Streak Rail */}
      <div className="grid grid-cols-[minmax(0,1fr)_40px] gap-2 items-stretch">
        {/* Days Columns */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-semibold text-zeqon-subtle pb-1">
            {WEEKDAYS.map((wd, i) => (
              <span key={i}>{wd}</span>
            ))}
          </div>

          {rows.map((row) => (
            <div key={row.mondayKey} className="grid grid-cols-7 gap-1">
              {row.days.map((cell) => {
                const active = cell.sessionCount > 0;
                const isSelected = selectedDate === cell.dateKey;
                const showDot =
                  cell.sessionCount > 1 || (cell.hasCali && cell.hasYoga);

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    disabled={cell.isFuture}
                    onClick={() => onSelectDate(cell.dateKey)}
                    title={
                      active
                        ? `${cell.dateKey}: ${cell.sessionCount} ${
                            cell.sessionCount === 1 ? 'session' : 'sessions'
                          }`
                        : `Log workout on ${cell.dateKey}`
                    }
                    aria-label={
                      active
                        ? `${cell.dateKey}: ${cell.sessionCount} ${
                            cell.sessionCount === 1 ? 'session' : 'sessions'
                          }${
                            cell.hasCali && cell.hasYoga
                              ? ' (Calisthenics and Yoga)'
                              : cell.hasCali
                                ? ' (Calisthenics)'
                                : ' (Yoga)'
                          }`
                        : `Log workout on ${cell.dateKey}`
                    }
                    className="relative h-9 sm:h-10 flex items-center justify-center rounded-full transition-transform active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    {active ? (
                      <span
                        className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors ${
                          cell.hasCali
                            ? 'bg-[#f4f6f8] text-[#111316] border border-black/10'
                            : 'bg-zeqon-accent text-[#0d1214]'
                        } ${
                          isSelected
                            ? 'ring-2 ring-[#f97316] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : cell.isToday
                              ? 'ring-1 ring-zeqon-accent/70'
                              : ''
                        }`}
                      >
                        {cell.hasCali ? (
                          <StrengthIcon size={15} />
                        ) : (
                          <YogaIcon size={15} />
                        )}
                        {showDot && (
                          <span
                            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#f97316] ring-2 ring-[var(--bg-surface)]"
                            title="Multiple sessions or both disciplines"
                          />
                        )}
                      </span>
                    ) : (
                      <span
                        className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-xs font-medium tabular-nums transition-colors ${
                          isSelected
                            ? 'ring-1 ring-[#f97316] text-zeqon-ink bg-black/[0.06] dark:bg-white/[0.08]'
                            : cell.isToday
                              ? 'ring-1 ring-black/25 dark:ring-white/30 text-zeqon-ink font-semibold'
                              : cell.inMonth
                                ? 'text-zeqon-muted hover:bg-black/[0.05] dark:hover:bg-white/[0.06]'
                                : 'text-zeqon-subtle/40'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Right Vertical Weekly Streak Rail */}
        <div className="flex flex-col pt-6">
          <div className="relative flex-1 flex flex-col justify-between gap-1.5">
            {multiRowTrack && (
              <div
                aria-hidden="true"
                className="absolute left-1/2 -translate-x-1/2 w-8 rounded-full pointer-events-none"
                style={{
                  top: `${(firstActiveIdx / Math.max(1, rows.length)) * 100}%`,
                  bottom: `${((rows.length - 1 - lastActiveIdx) / Math.max(1, rows.length)) * 100}%`,
                  background: 'rgba(249, 115, 22, 0.14)',
                }}
              />
            )}

            {rows.map((row) => (
              <div
                key={row.mondayKey}
                className="relative z-10 h-9 sm:h-10 flex items-center justify-center"
              >
                {row.isStreakHead ? (
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center ${
                      multiRowTrack ? '' : 'bg-[#f97316]/15'
                    }`}
                  >
                    <StreakFlameBadge count={row.streakCountAtWeek} />
                  </span>
                ) : row.hasWorkout ? (
                  <span
                    className="w-6 h-6 rounded-full bg-[#f97316] text-[#111316] flex items-center justify-center"
                    title="Weekly streak complete"
                  >
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                ) : (
                  <span className="w-6 h-6 rounded-full border border-black/15 dark:border-white/15" />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
