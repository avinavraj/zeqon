import React, { useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { LifePillar, PillarMeta, TodoItem } from '../../types/zeqon';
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

  return (
    <div className="lg:col-span-5 space-y-4">
      <div className="neu-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-zeqon-subtle">
              Schedule & Archive
            </p>
            <h3 className="text-base font-semibold text-zeqon-ink">{monthLabel}</h3>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onShiftMonth(-1)}
              className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink"
              title="Previous month"
            >
              <GlossIcon name="chevron-left" size={14} />
            </button>
            <button
              type="button"
              onClick={() => onShiftMonth(1)}
              className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink"
              title="Next month"
            >
              <GlossIcon name="chevron-right" size={14} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAY_HEADERS.map((wd) => (
            <div
              key={wd}
              className="text-center text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle py-1"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {monthCells.map((cell) => {
            const dayItems = todosByDate.get(cell.dateKey) ?? [];
            const total = dayItems.length;
            const done = dayItems.filter((t) => t.done).length;
            const allDone = total > 0 && done === total;
            const hasOpen = total > done;
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDate;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => onJumpToDate(cell.dateKey)}
                className={`relative rounded-xl p-1.5 min-h-[52px] flex flex-col items-center justify-between transition-colors duration-100 ${
                  isSelected
                    ? 'neu-card ring-2 ring-zeqon-accent text-zeqon-accent'
                    : isToday
                      ? 'neu-btn ring-1 ring-zeqon-accent/45 text-zeqon-ink'
                      : 'neu-inset hover:ring-1 hover:ring-white/15'
                } ${!cell.inCurrentMonth ? 'opacity-45' : ''}`}
              >
                <span
                  className={`text-xs font-semibold leading-none ${
                    isSelected || isToday ? 'text-zeqon-accent' : 'text-zeqon-ink'
                  }`}
                >
                  {cell.dayNum}
                </span>

                {total > 0 ? (
                  <div className="flex flex-col items-center gap-0.5 w-full">
                    <span
                      className={`text-[9px] font-mono font-semibold leading-none px-1 py-0.5 rounded ${
                        allDone
                          ? 'text-zeqon-emerald bg-zeqon-emerald/15'
                          : hasOpen
                            ? 'text-zeqon-accent bg-zeqon-accent/15'
                            : 'text-zeqon-muted'
                      }`}
                    >
                      {done}/{total}
                    </span>
                    <span
                      className={`w-3.5 h-1 rounded-full ${
                        allDone ? 'bg-zeqon-emerald' : 'bg-zeqon-accent'
                      }`}
                    />
                  </div>
                ) : (
                  <span className="h-2.5" />
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] text-zeqon-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-zeqon-emerald" />
              All done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-zeqon-accent" />
              Open / Planned
            </span>
          </div>
          <span className="font-mono text-zeqon-subtle">
            {loggedDateSummaries.length} logged day
            {loggedDateSummaries.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Saved Day Logs Jump List */}
      <div className="neu-card rounded-2xl p-4">
        <div className="flex items-center justify-between mb-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zeqon-subtle">
            Saved Day Logs
          </h4>
          <span className="text-[11px] text-zeqon-muted">Click any date to inspect</span>
        </div>
        {loggedDateSummaries.length === 0 ? (
          <p className="text-xs text-zeqon-muted py-2">
            No dated tasks yet. Pick a date and log your first task.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {loggedDateSummaries.map((entry) => {
              const meta = getDateDescriptor(
                entry.dateKey,
                todayKey,
                tomorrowKey,
                yesterdayKey
              );
              const active = entry.dateKey === selectedDate;
              const complete = entry.total > 0 && entry.done === entry.total;
              return (
                <button
                  key={entry.dateKey}
                  type="button"
                  onClick={() => onJumpToDate(entry.dateKey)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors duration-100 ${
                    active
                      ? 'neu-card ring-1 ring-zeqon-accent/50'
                      : 'neu-inset hover:ring-1 hover:ring-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-semibold text-zeqon-ink">
                      {meta.short} ({meta.weekday})
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                        meta.tone === 'accent'
                          ? 'bg-zeqon-accent/15 text-zeqon-accent'
                          : meta.tone === 'emerald'
                            ? 'bg-zeqon-emerald/15 text-zeqon-emerald'
                            : 'bg-white/5 text-zeqon-muted'
                      }`}
                    >
                      {meta.badge}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      complete ? 'text-zeqon-emerald' : 'text-zeqon-muted'
                    }`}
                  >
                    {entry.done}/{entry.total} done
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
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-zeqon-subtle">
              Pull From Horizon Backlog
            </h4>
            <p className="text-[11px] text-zeqon-muted mt-0.5">
              {backlogTodos.length} open weekly/monthly/goal tasks can be pulled into{' '}
              {selectedMeta.short}
            </p>
          </div>
          <span className="neu-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zeqon-accent">
            {showBacklogPicker ? 'Hide' : 'Schedule'}
          </span>
        </button>

        {showBacklogPicker && (
          <div className="mt-3 pt-3 border-t border-white/10 space-y-2 max-h-56 overflow-y-auto pr-1">
            {backlogTodos.length === 0 ? (
              <p className="text-xs text-zeqon-muted">
                No open weekly/monthly/yearly/lifetime tasks waiting.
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
                      {item.horizon} • {pillars[item.pillar]?.shortLabel ?? item.pillar}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onScheduleBacklogItem(item, selectedDate)}
                    className="neu-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zeqon-accent flex-shrink-0"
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
