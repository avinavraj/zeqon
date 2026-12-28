import React, { useMemo, useRef, useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { LifePillar, PillarMeta, TodoItem } from '../../types/zeqon';
import { addDaysToKey, parseDateKey } from '../../../../shared/dateUtils';
import {
  DateDescriptor,
  WEEKDAY_HEADERS,
  getDateDescriptor,
} from './todosMeta';

interface CalendarLogSidebarProps {
  monthLabel: string;
  monthCells: Array<{ dateKey: string; dayNum: number; inCurrentMonth: boolean }>;
  todayKey: string;
  tomorrowKey: string;
  yesterdayKey: string;
  selectedDate: string;
  selectedMeta: DateDescriptor;
  todosByDate: Map<string, TodoItem[]>;
  loggedDateSummaries: Array<{
    dateKey: string;
    total: number;
    done: number;
    open: number;
  }>;
  backlogTodos: TodoItem[];
  pillars: Record<LifePillar, PillarMeta>;
  onShiftMonth: (delta: number) => void;
  onJumpToDate: (dateKey: string) => void;
  onScheduleBacklogItem: (item: TodoItem, targetDate: string) => void;
}

const EMERALD = '#3ea87f';

function getDayStats(items: TodoItem[]) {
  const total = items.length;
  let done = 0;
  let highOpen = 0;
  for (const t of items) {
    if (t.done) done++;
    else if (t.priority === 'high') highOpen++;
  }
  const open = total - done;
  const allDone = total > 0 && open === 0;
  const progressPct = total > 0 ? Math.round((done / total) * 100) : 0;
  return { total, done, open, highOpen, allDone, progressPct };
}

export const CalendarLogSidebar: React.FC<CalendarLogSidebarProps> = ({
  monthLabel,
  monthCells,
  todayKey,
  tomorrowKey,
  yesterdayKey,
  selectedDate,
  selectedMeta,
  todosByDate,
  loggedDateSummaries,
  backlogTodos,
  pillars,
  onShiftMonth,
  onJumpToDate,
  onScheduleBacklogItem,
}) => {
  const [showBacklogPicker, setShowBacklogPicker] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);

  const monthHeading = useMemo(() => {
    const parts = monthLabel.trim().split(/\s+/);
    if (parts.length >= 2) {
      return { month: parts.slice(0, -1).join(' '), year: parts[parts.length - 1] };
    }
    return { month: monthLabel, year: '' };
  }, [monthLabel]);

  // Group cells into week rows so the active week can sit on a subtle spotlight band
  const weekRows = useMemo(() => {
    const rows: Array<typeof monthCells> = [];
    for (let i = 0; i < monthCells.length; i += 7) {
      rows.push(monthCells.slice(i, i + 7));
    }
    return rows;
  }, [monthCells]);

  // Month-level telemetry (only days belonging to the current visible month)
  const monthStats = useMemo(() => {
    let total = 0;
    let done = 0;
    let activeDays = 0;
    let completedDays = 0;
    let highOpen = 0;

    for (const cell of monthCells) {
      if (!cell.inCurrentMonth) continue;
      const items = todosByDate.get(cell.dateKey) ?? [];
      if (items.length === 0) continue;
      const s = getDayStats(items);
      activeDays++;
      total += s.total;
      done += s.done;
      highOpen += s.highOpen;
      if (s.allDone) completedDays++;
    }

    const open = total - done;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, open, activeDays, completedDays, highOpen, pct };
  }, [monthCells, todosByDate]);

  const selectedDayStats = useMemo(
    () => getDayStats(todosByDate.get(selectedDate) ?? []),
    [todosByDate, selectedDate]
  );

  // Subtle radial gauge geometry for month completion
  const ringRadius = 11;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference - (ringCircumference * monthStats.pct) / 100;

  const isOnToday = selectedDate === todayKey;

  const handleGridKeyDown = (e: React.KeyboardEvent, dateKey: string) => {
    let delta = 0;
    if (e.key === 'ArrowLeft') delta = -1;
    else if (e.key === 'ArrowRight') delta = 1;
    else if (e.key === 'ArrowUp') delta = -7;
    else if (e.key === 'ArrowDown') delta = 7;
    else return;

    e.preventDefault();
    const nextDateKey = addDaysToKey(dateKey, delta);
    onJumpToDate(nextDateKey);
    requestAnimationFrame(() => {
      const btn = gridRef.current?.querySelector<HTMLButtonElement>(
        `button[data-date="${nextDateKey}"]`
      );
      btn?.focus();
    });
  };

  return (
    <div className="lg:col-span-5 space-y-4">
      {/* Primary Cadence Calendar Card — Single unified matte surface, zero nested boxes */}
      <div className="neu-card rounded-2xl p-5">
        {/* Top Row: Month Title + Live Month Ring + Stable Segmented Controls */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zeqon-subtle">
              Schedule & Archive
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <h3 className="font-serif text-[22px] leading-none font-medium tracking-tight text-zeqon-ink">
                {monthHeading.month}
              </h3>
              {monthHeading.year && (
                <span className="text-sm font-mono text-zeqon-subtle tabular-nums">
                  {monthHeading.year}
                </span>
              )}
            </div>
          </div>

          {/* Stable Nav Control — Today stays mounted to prevent layout shift */}
          <div
            className="flex items-center rounded-xl p-0.5 flex-shrink-0 border border-black/[0.08] dark:border-white/[0.08]"
            style={{ backgroundColor: 'var(--bg-base)' }}
          >
            <button
              type="button"
              onClick={() => onShiftMonth(-1)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors duration-100"
              aria-label="Previous month"
              title="Previous month"
            >
              <GlossIcon name="chevron-left" size={13} />
            </button>
            <button
              type="button"
              onClick={() => onJumpToDate(todayKey)}
              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-colors duration-100 flex items-center gap-1.5"
              style={
                isOnToday
                  ? { color: 'var(--text-muted)' }
                  : { color: 'var(--accent-primary)' }
              }
              title={isOnToday ? 'Viewing today' : 'Jump to today'}
            >
              {!isOnToday && (
                <span
                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                />
              )}
              Today
            </button>
            <button
              type="button"
              onClick={() => onShiftMonth(1)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors duration-100"
              aria-label="Next month"
              title="Next month"
            >
              <GlossIcon name="chevron-right" size={13} />
            </button>
          </div>
        </div>

        {/* Compact Month Telemetry Strip (replaces dead vertical space with real value) */}
        <div className="mt-4 pb-3.5 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative w-7 h-7 flex-shrink-0" aria-hidden="true">
              <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
                <circle
                  cx="14"
                  cy="14"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.25"
                  className="text-black/[0.09] dark:text-white/[0.09]"
                />
                {monthStats.total > 0 && (
                  <circle
                    cx="14"
                    cy="14"
                    r={ringRadius}
                    fill="none"
                    stroke={
                      monthStats.pct === 100 ? EMERALD : 'var(--accent-primary)'
                    }
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                    className="transition-[stroke-dashoffset] duration-300 ease-out"
                  />
                )}
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-[8px] font-mono font-bold tabular-nums text-zeqon-ink">
                {monthStats.total > 0 ? monthStats.pct : '—'}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-medium text-zeqon-ink leading-tight truncate tabular-nums">
                {monthStats.total === 0 ? (
                  'No tasks scheduled'
                ) : (
                  <>
                    {monthStats.done}
                    <span className="text-zeqon-subtle">/{monthStats.total}</span>{' '}
                    completed
                  </>
                )}
              </p>
              <p className="text-[10px] text-zeqon-subtle leading-tight mt-0.5 tabular-nums">
                {monthStats.total === 0
                  ? 'Select a date to log or plan ahead'
                  : monthStats.highOpen > 0
                    ? `${monthStats.open} open · ${monthStats.highOpen} high priority`
                    : monthStats.open > 0
                      ? `${monthStats.open} remaining this month`
                      : `All ${monthStats.completedDays} active day${monthStats.completedDays === 1 ? '' : 's'} cleared`}
              </p>
            </div>
          </div>

          <span className="text-[10px] font-mono uppercase tracking-wider text-zeqon-subtle tabular-nums flex-shrink-0">
            {monthStats.activeDays === loggedDateSummaries.length
              ? `${monthStats.activeDays} logged`
              : `${monthStats.activeDays} mo · ${loggedDateSummaries.length} all`}
          </span>
        </div>

        {/* Weekday Headers — Soft weekend cadence */}
        <div className="grid grid-cols-7 gap-1 pt-3 pb-1.5">
          {WEEKDAY_HEADERS.map((wd, idx) => {
            const isWeekend = idx === 0 || idx === 6;
            return (
              <div
                key={wd}
                className={`text-center text-[10px] font-semibold uppercase tracking-[0.14em] ${
                  isWeekend ? 'text-zeqon-subtle/70' : 'text-zeqon-subtle'
                }`}
              >
                {wd}
              </div>
            );
          })}
        </div>

        {/* Open-Canvas Week Rows — Active week band + zero bordered cell cages */}
        <div ref={gridRef} className="space-y-0.5" role="grid" aria-label={monthLabel}>
          {weekRows.map((week, rowIdx) => {
            const isSelectedWeek = week.some((c) => c.dateKey === selectedDate);
            return (
              <div
                key={week[0]?.dateKey ?? rowIdx}
                role="row"
                className={`grid grid-cols-7 gap-1 rounded-xl px-0.5 py-0.5 transition-colors duration-150 ${
                  isSelectedWeek ? 'bg-black/[0.03] dark:bg-white/[0.03]' : ''
                }`}
              >
                {week.map((cell, colIdx) => {
                  const dayItems = todosByDate.get(cell.dateKey) ?? [];
                  const stats = getDayStats(dayItems);
                  const isToday = cell.dateKey === todayKey;
                  const isSelected = cell.dateKey === selectedDate;
                  const isWeekend = colIdx === 0 || colIdx === 6;
                  const isPast = cell.dateKey < todayKey;
                  const dayAriaLabel = `${cell.dateKey}${isToday ? ' (Today)' : ''}${
                    stats.total > 0
                      ? `, ${stats.done} of ${stats.total} completed${
                          stats.highOpen > 0 ? `, ${stats.highOpen} high priority` : ''
                        }`
                      : ''
                  }`;

                  // Build ordered pips (max 5) for tactile at-a-glance task status
                  const pips =
                    stats.total > 0 && stats.total <= 5
                      ? [...dayItems]
                          .sort((a, b) => {
                            const rank = (t: TodoItem) =>
                              t.done ? 2 : t.priority === 'high' ? 0 : 1;
                            return rank(a) - rank(b);
                          })
                          .map((t) => ({
                            id: t.id,
                            color: isSelected
                              ? t.done
                                ? 'rgba(var(--accent-ink-rgb), 0.35)'
                                : 'var(--accent-ink)'
                              : t.done
                                ? EMERALD
                                : t.priority === 'high'
                                  ? 'var(--accent-secondary)'
                                  : 'var(--accent-primary)',
                          }))
                      : [];

                  // Subtle workload tint only on unselected days that carry tasks
                  const hasDensityBg = !isSelected && stats.total > 0;

                  return (
                    <button
                      key={cell.dateKey}
                      data-date={cell.dateKey}
                      type="button"
                      role="gridcell"
                      aria-selected={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={dayAriaLabel}
                      title={dayAriaLabel}
                      onClick={() => onJumpToDate(cell.dateKey)}
                      onKeyDown={(e) => handleGridKeyDown(e, cell.dateKey)}
                      className={`group relative h-12 rounded-[11px] flex flex-col items-center justify-center gap-1 transition-[background-color,color,transform] duration-100 focus:outline-none focus-visible:ring-1 focus-visible:ring-zeqon-accent/50 ${
                        !cell.inCurrentMonth && !isSelected ? 'opacity-30' : ''
                      } ${
                        !isSelected
                          ? 'hover:bg-black/[0.055] dark:hover:bg-white/[0.065] active:scale-[0.96]'
                          : 'active:scale-[0.97]'
                      }`}
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-ink)',
                            }
                          : isToday
                            ? {
                                backgroundColor:
                                  'rgba(var(--accent-primary-rgb), 0.11)',
                                boxShadow:
                                  'inset 0 0 0 1px rgba(var(--accent-primary-rgb), 0.48)',
                              }
                            : hasDensityBg
                              ? {
                                  backgroundColor: stats.allDone
                                    ? 'rgba(62, 168, 127, 0.08)'
                                    : stats.highOpen > 0
                                      ? 'rgba(var(--accent-secondary-rgb), 0.08)'
                                      : 'rgba(var(--accent-primary-rgb), 0.06)',
                                }
                              : undefined
                      }
                    >
                      {/* Date numeral — Locked optical datum on every single cell */}
                      <span
                        className={`text-[13px] tabular-nums leading-none tracking-tight ${
                          isSelected
                            ? 'font-bold'
                            : isToday
                              ? 'font-bold'
                              : stats.total > 0
                                ? 'font-semibold text-zeqon-ink'
                                : isWeekend
                                  ? 'font-normal text-zeqon-muted/75 group-hover:text-zeqon-ink'
                                  : isPast
                                    ? 'font-normal text-zeqon-muted group-hover:text-zeqon-ink'
                                    : 'font-medium text-zeqon-ink/90 group-hover:text-zeqon-ink'
                        }`}
                        style={
                          !isSelected && isToday
                            ? { color: 'var(--accent-primary)' }
                            : undefined
                        }
                      >
                        {cell.dayNum}
                      </span>

                      {/* Fixed-height micro telemetry slot — Zero vertical shifting */}
                      <span className="h-1.5 flex items-center justify-center gap-[3px]">
                        {stats.total > 0 && stats.total <= 5 ? (
                          pips.map((pip) => (
                            <span
                              key={pip.id}
                              className="w-[4.5px] h-[4.5px] rounded-full flex-shrink-0"
                              style={{ backgroundColor: pip.color }}
                            />
                          ))
                        ) : stats.total > 5 ? (
                          <span
                            className="w-7 h-[3px] rounded-full overflow-hidden flex"
                            style={{
                              backgroundColor: isSelected
                                ? 'rgba(var(--accent-ink-rgb), 0.25)'
                                : 'rgba(128, 133, 143, 0.25)',
                            }}
                          >
                            <span
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(20, stats.progressPct)}%`,
                                backgroundColor: isSelected
                                  ? 'var(--accent-ink)'
                                  : stats.allDone
                                    ? EMERALD
                                    : stats.highOpen > 0
                                      ? 'var(--accent-secondary)'
                                      : 'var(--accent-primary)',
                              }}
                            />
                          </span>
                        ) : isToday ? (
                          <span
                            className="w-3 h-[2px] rounded-full"
                            style={{
                              backgroundColor: isSelected
                                ? 'var(--accent-ink)'
                                : 'var(--accent-primary)',
                            }}
                          />
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Footer: Legend + Selected Day Readout */}
        <div className="mt-3.5 pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <div className="flex items-center gap-3.5 text-zeqon-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: EMERALD }}
              />
              Done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full flex-shrink-0"
                style={{ backgroundColor: 'var(--accent-secondary)' }}
              />
              Priority
            </span>
          </div>

          <span className="font-mono text-[10px] text-zeqon-subtle tabular-nums">
            {selectedMeta.short} ·{' '}
            {selectedDayStats.total === 0
              ? 'clear'
              : `${selectedDayStats.done}/${selectedDayStats.total}`}
          </span>
        </div>
      </div>

      {/* Saved Day Logs Jump List */}
      <div className="neu-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2.5">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zeqon-subtle">
            Saved Day Logs
          </h4>
          <span className="text-[10.5px] font-mono text-zeqon-subtle tabular-nums">
            {loggedDateSummaries.length} day{loggedDateSummaries.length === 1 ? '' : 's'}
          </span>
        </div>
        {loggedDateSummaries.length === 0 ? (
          <p className="text-xs text-zeqon-muted py-1.5 leading-relaxed">
            No dated tasks yet. Pick any date above and log your first block.
          </p>
        ) : (
          <div className="space-y-1 max-h-56 overflow-y-auto pr-0.5">
            {loggedDateSummaries.map((entry) => {
              const meta = getDateDescriptor(
                entry.dateKey,
                todayKey,
                tomorrowKey,
                yesterdayKey
              );
              const active = entry.dateKey === selectedDate;
              const complete = entry.total > 0 && entry.done === entry.total;
              const pct =
                entry.total > 0 ? Math.round((entry.done / entry.total) * 100) : 0;
              const dt = parseDateKey(entry.dateKey);
              const dayNum = dt.getDate();
              const monShort = dt.toLocaleDateString('en-US', { month: 'short' });

              return (
                <button
                  key={entry.dateKey}
                  type="button"
                  onClick={() => onJumpToDate(entry.dateKey)}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors duration-100 ${
                    active
                      ? ''
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                  }`}
                  style={
                    active
                      ? {
                          backgroundColor: 'rgba(var(--accent-primary-rgb), 0.1)',
                          boxShadow:
                            'inset 0 0 0 1px rgba(var(--accent-primary-rgb), 0.38)',
                        }
                      : undefined
                  }
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-8 h-8 rounded-lg flex flex-col items-center justify-center flex-shrink-0 leading-none"
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-ink)',
                            }
                          : {
                              backgroundColor: 'var(--bg-base)',
                              color: 'var(--text-primary)',
                            }
                      }
                    >
                      <span className="text-[8px] font-semibold uppercase opacity-70">
                        {monShort}
                      </span>
                      <span className="text-[11px] font-bold tabular-nums mt-[1px]">
                        {dayNum}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zeqon-ink truncate">
                        {meta.weekday} · {meta.badge}
                      </p>
                      <div className="mt-1 w-20 h-[2.5px] rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: complete
                              ? EMERALD
                              : 'var(--accent-primary)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-[11px] font-mono font-semibold tabular-nums flex-shrink-0"
                    style={{
                      color: complete ? EMERALD : 'var(--text-secondary)',
                    }}
                  >
                    {entry.done}/{entry.total}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Backlog Quick-Schedule Drawer */}
      <div className="neu-card rounded-2xl p-4">
        <button
          type="button"
          onClick={() => setShowBacklogPicker((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 text-left"
        >
          <div className="min-w-0">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zeqon-subtle">
              Pull From Horizon Backlog
            </h4>
            <p className="text-[11px] text-zeqon-muted mt-0.5 truncate">
              {backlogTodos.length} open target
              {backlogTodos.length === 1 ? '' : 's'} ready for {selectedMeta.short}
            </p>
          </div>
          <span
            className="neu-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold flex-shrink-0"
            style={{ color: 'var(--accent-primary)' }}
          >
            {showBacklogPicker ? 'Hide' : 'Schedule'}
          </span>
        </button>

        {showBacklogPicker && (
          <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.06] space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
            {backlogTodos.length === 0 ? (
              <p className="text-xs text-zeqon-muted">
                No open weekly, monthly, yearly, or lifetime tasks waiting.
              </p>
            ) : (
              backlogTodos.map((item) => (
                <div
                  key={item.id}
                  className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zeqon-ink truncate">
                      {item.title}
                    </p>
                    <p className="text-[10px] text-zeqon-subtle capitalize">
                      {item.horizon} · {pillars[item.pillar]?.shortLabel ?? item.pillar}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onScheduleBacklogItem(item, selectedDate)}
                    className="neu-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold flex-shrink-0"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    + {selectedMeta.short}
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
