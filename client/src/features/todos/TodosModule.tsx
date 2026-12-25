import React, { useMemo, useState } from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import {
  LifePillar,
  TodoHorizon,
  TodoItem,
  TodoPriority,
} from '../../types/zeqon';
import { GlossIcon } from '../../components/icons/GlossIcon';
import {
  ModuleHeader,
  PillarBadge,
  ProgressTrack,
} from '../../components/ui/Primitives';
import { toDateKey, tomorrowDateKey } from '../../utils/dateUtils';

const HORIZONS: Array<{ id: TodoHorizon; label: string; hint: string }> = [
  { id: 'daily', label: 'Daily', hint: "Today's execution & day logs" },
  { id: 'weekly', label: 'Weekly', hint: 'This week’s targets' },
  { id: 'monthly', label: 'Monthly', hint: '30-day deliverables' },
  { id: 'yearly', label: 'Yearly', hint: 'Annual milestones' },
  { id: 'lifetime', label: 'Lifetime', hint: 'Someday & life list' },
];

const PRIORITY_META: Record<
  TodoPriority,
  { label: string; badgeClass: string; rank: number }
> = {
  high: {
    label: 'High',
    badgeClass: 'text-zeqon-warm bg-zeqon-warm/10 border-zeqon-warm/25',
    rank: 0,
  },
  medium: {
    label: 'Med',
    badgeClass: 'text-zeqon-accent bg-zeqon-accent/10 border-zeqon-accent/25',
    rank: 1,
  },
  low: {
    label: 'Low',
    badgeClass: 'text-zeqon-muted bg-white/5 border-white/10',
    rank: 2,
  },
};

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDaysToKey(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

function formatTime12h(hhmm?: string): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${period}`;
}

function getDateDescriptor(
  dateKey: string,
  todayKey: string,
  tomorrowKey: string,
  yesterdayKey: string
) {
  const dt = parseDateKey(dateKey);
  const full = dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const short = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });

  if (dateKey === todayKey) return { badge: 'Today', tone: 'accent', full, short, weekday };
  if (dateKey === tomorrowKey) return { badge: 'Tomorrow', tone: 'emerald', full, short, weekday };
  if (dateKey === yesterdayKey) return { badge: 'Yesterday', tone: 'muted', full, short, weekday };
  if (dateKey < todayKey) return { badge: 'Past Log', tone: 'muted', full, short, weekday };
  return { badge: 'Planned', tone: 'emerald', full, short, weekday };
}

function buildMonthGrid(monthCursor: Date): Array<{
  dateKey: string;
  dayNum: number;
  inCurrentMonth: boolean;
}> {
  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  const startOffset = firstDayOfMonth.getDay();
  const gridStart = new Date(year, month, 1 - startOffset);

  const cells: Array<{
    dateKey: string;
    dayNum: number;
    inCurrentMonth: boolean;
  }> = [];

  for (let i = 0; i < 42; i++) {
    const d = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      dateKey: toDateKey(d),
      dayNum: d.getDate(),
      inCurrentMonth: d.getMonth() === month,
    });
  }
  return cells;
}

function sortAgendaTodos(list: TodoItem[]): TodoItem[] {
  return [...list].sort((a, b) => {
    const aHasTime = Boolean(a.scheduledTime);
    const bHasTime = Boolean(b.scheduledTime);
    if (aHasTime !== bHasTime) return aHasTime ? -1 : 1;
    if (a.scheduledTime && b.scheduledTime && a.scheduledTime !== b.scheduledTime) {
      return a.scheduledTime.localeCompare(b.scheduledTime);
    }
    if (a.done !== b.done) return a.done ? 1 : -1;
    const pDiff = PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
    if (pDiff !== 0) return pDiff;
    return a.title.localeCompare(b.title);
  });
}

export const TodosModule: React.FC = () => {
  const {
    state,
    pillars,
    pillarList,
    addTodo,
    toggleTodo,
    updateTodo,
    reorderTodos,
    moveTodo,
    deleteTodo,
    clearCompletedTodos,
    carryForwardTodos,
  } = useZeqon();

  const todayKey = toDateKey();
  const tomorrowKey = tomorrowDateKey();
  const yesterdayKey = addDaysToKey(todayKey, -1);

  const [viewMode, setViewMode] = useState<'calendar' | 'horizons'>('calendar');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [monthCursor, setMonthCursor] = useState<Date>(() => {
    const now = parseDateKey(todayKey);
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [showBacklogPicker, setShowBacklogPicker] = useState(false);

  // Horizons view state
  const [horizonFilter, setHorizonFilter] = useState<TodoHorizon | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'done'>('all');
  const [query, setQuery] = useState('');

  // Quick-add planner state
  const defaultPillar = pillarList[0]?.id ?? 'productivity';
  const [newTitle, setNewTitle] = useState('');
  const [newHorizon, setNewHorizon] = useState<TodoHorizon>('daily');
  const [newPriority, setNewPriority] = useState<TodoPriority>('medium');
  const [newPillar, setNewPillar] = useState<LifePillar>(defaultPillar);
  const [newDueDate, setNewDueDate] = useState<string>('');
  const [newTime, setNewTime] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');
  const [showExtraFields, setShowExtraFields] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editHorizon, setEditHorizon] = useState<TodoHorizon>('daily');
  const [editPriority, setEditPriority] = useState<TodoPriority>('medium');
  const [editPillar, setEditPillar] = useState<LifePillar>(defaultPillar);
  const [editDueDate, setEditDueDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [dragTodoId, setDragTodoId] = useState<string | null>(null);

  const allTodos = useMemo(() => state.todos ?? [], [state.todos]);

  // Group dated todos by YYYY-MM-DD (undated daily todos attach to todayKey cleanly)
  const todosByDate = useMemo(() => {
    const map = new Map<string, TodoItem[]>();
    for (const item of allTodos) {
      const effectiveDate =
        item.dueDate || (item.horizon === 'daily' ? todayKey : '');
      if (!effectiveDate) continue;
      const list = map.get(effectiveDate) ?? [];
      list.push(item);
      map.set(effectiveDate, list);
    }
    return map;
  }, [allTodos, todayKey]);

  const monthCells = useMemo(() => buildMonthGrid(monthCursor), [monthCursor]);
  const monthLabel = monthCursor.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayTodos = useMemo(() => {
    const raw = todosByDate.get(selectedDate) ?? [];
    const q = query.trim().toLowerCase();
    const filtered = raw.filter((item) => {
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'open' && !item.done) ||
        (statusFilter === 'done' && item.done);
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.notes ?? '').toLowerCase().includes(q) ||
        (pillars[item.pillar]?.label ?? '').toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
    return sortAgendaTodos(filtered);
  }, [todosByDate, selectedDate, query, statusFilter, pillars]);

  const selectedDayAll = useMemo(
    () => todosByDate.get(selectedDate) ?? [],
    [todosByDate, selectedDate]
  );
  const selectedDayDone = selectedDayAll.filter((t) => t.done).length;
  const selectedDayOpen = selectedDayAll.length - selectedDayDone;
  const selectedDayPct =
    selectedDayAll.length > 0
      ? Math.round((selectedDayDone / selectedDayAll.length) * 100)
      : 0;

  const selectedMeta = getDateDescriptor(
    selectedDate,
    todayKey,
    tomorrowKey,
    yesterdayKey
  );

  // Recent & upcoming logged dates for quick navigation
  const loggedDateSummaries = useMemo(() => {
    const entries: Array<{
      dateKey: string;
      total: number;
      done: number;
      open: number;
    }> = [];
    todosByDate.forEach((items, dateKey) => {
      const done = items.filter((t) => t.done).length;
      entries.push({
        dateKey,
        total: items.length,
        done,
        open: items.length - done,
      });
    });
    return entries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [todosByDate]);

  // Open non-daily tasks available to schedule onto any selected day
  const backlogTodos = useMemo(
    () =>
      allTodos.filter(
        (t) =>
          !t.done &&
          t.horizon !== 'daily' &&
          t.dueDate !== selectedDate
      ),
    [allTodos, selectedDate]
  );

  // Horizons view filtered list
  const visibleHorizonsTodos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTodos.filter((item) => {
      const matchesHorizon =
        horizonFilter === 'all' || item.horizon === horizonFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'open' && !item.done) ||
        (statusFilter === 'done' && item.done);
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.notes ?? '').toLowerCase().includes(q) ||
        (pillars[item.pillar]?.label ?? '').toLowerCase().includes(q);
      return matchesHorizon && matchesStatus && matchesQuery;
    });
  }, [allTodos, horizonFilter, statusFilter, query, pillars]);

  const totalDoneCount = allTodos.filter((t) => t.done).length;
  const totalOpenCount = allTodos.length - totalDoneCount;

  const jumpToDate = (dateKey: string) => {
    setSelectedDate(dateKey);
    const dt = parseDateKey(dateKey);
    setMonthCursor(new Date(dt.getFullYear(), dt.getMonth(), 1));
    setEditingId(null);
  };

  const shiftMonth = (delta: number) => {
    setMonthCursor(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    );
  };

  const handleAddCalendarTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addTodo({
      title: newTitle.trim(),
      horizon: 'daily',
      priority: newPriority,
      pillar: newPillar,
      dueDate: selectedDate,
      scheduledTime: newTime || undefined,
      notes: newNotes.trim() || undefined,
    });
    setNewTitle('');
    setNewTime('');
    setNewNotes('');
  };

  const handleAddHorizonTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const resolvedHorizon = horizonFilter !== 'all' ? horizonFilter : newHorizon;
    addTodo({
      title: newTitle.trim(),
      horizon: resolvedHorizon,
      priority: newPriority,
      pillar: newPillar,
      dueDate:
        newDueDate || (resolvedHorizon === 'daily' ? todayKey : undefined),
      scheduledTime: newTime || undefined,
      notes: newNotes.trim() || undefined,
    });
    setNewTitle('');
    setNewDueDate('');
    setNewTime('');
    setNewNotes('');
  };

  const startEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditHorizon(item.horizon);
    setEditPriority(item.priority);
    setEditPillar(item.pillar);
    setEditDueDate(item.dueDate ?? (item.horizon === 'daily' ? todayKey : ''));
    setEditTime(item.scheduledTime ?? '');
    setEditNotes(item.notes ?? '');
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim()) return;
    updateTodo(editingId, {
      title: editTitle.trim(),
      horizon: editHorizon,
      priority: editPriority,
      pillar: editPillar,
      dueDate: editDueDate || undefined,
      scheduledTime: editTime || undefined,
      notes: editNotes.trim() || undefined,
    });
    setEditingId(null);
  };

  const moveItemToDate = (item: TodoItem, targetDate: string) => {
    updateTodo(item.id, {
      horizon: 'daily',
      dueDate: targetDate,
    });
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Day Planner & Archive"
        title="Calendar To-Do Log"
        subtitle="Review past completed days, execute today’s timed agenda, and plan tomorrow ahead."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="neu-inset rounded-xl p-1 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors duration-100 ${
                  viewMode === 'calendar'
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                <GlossIcon name="calendar" size={13} />
                Calendar Log
              </button>
              <button
                type="button"
                onClick={() => setViewMode('horizons')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors duration-100 ${
                  viewMode === 'horizons'
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                <GlossIcon name="calendar-check" size={13} />
                Horizons ({totalOpenCount})
              </button>
            </div>

            {viewMode === 'calendar' && (
              <>
                <button
                  type="button"
                  onClick={() => jumpToDate(todayKey)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors duration-100 ${
                    selectedDate === todayKey
                      ? 'neu-action'
                      : 'neu-btn text-zeqon-ink'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => jumpToDate(tomorrowKey)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors duration-100 ${
                    selectedDate === tomorrowKey
                      ? 'neu-action'
                      : 'neu-btn text-zeqon-emerald'
                  }`}
                >
                  Plan Tomorrow
                </button>
              </>
            )}
          </div>
        }
      />

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Notion / Google Calendar Navigator + Day Logs + Backlog */}
          <div className="lg:col-span-5 space-y-4">
            <div className="neu-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-zeqon-subtle">
                    Schedule & Archive
                  </p>
                  <h3 className="text-base font-semibold text-zeqon-ink">
                    {monthLabel}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="neu-btn w-8 h-8 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink"
                    title="Previous month"
                  >
                    <GlossIcon name="chevron-left" size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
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
                      onClick={() => jumpToDate(cell.dateKey)}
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
                          isSelected
                            ? 'text-zeqon-accent'
                            : isToday
                              ? 'text-zeqon-accent'
                              : 'text-zeqon-ink'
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
                              allDone
                                ? 'bg-zeqon-emerald'
                                : 'bg-zeqon-accent'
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

            {/* Quick History & Future Log Jump List */}
            <div className="neu-card rounded-2xl p-4">
              <div className="flex items-center justify-between mb-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zeqon-subtle">
                  Saved Day Logs
                </h4>
                <span className="text-[11px] text-zeqon-muted">
                  Click any date to inspect
                </span>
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
                        onClick={() => jumpToDate(entry.dateKey)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-colors duration-100 ${
                          active
                            ? 'neu-card ring-1 ring-zeqon-accent/50'
                            : 'neu-inset hover:ring-1 hover:ring-white/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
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
                        </div>
                        <span
                          className={`text-[11px] font-mono font-semibold ${
                            complete
                              ? 'text-zeqon-emerald'
                              : 'text-zeqon-muted'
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

            {/* Pull Backlog Tasks into Selected Date */}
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
                    {backlogTodos.length} open weekly/monthly/goal tasks can be pulled into {selectedMeta.short}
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
                          onClick={() => moveItemToDate(item, selectedDate)}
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

          {/* Right Column: Selected Day Agenda & Quick Planner */}
          <div className="lg:col-span-7 space-y-4">
            {/* Day Header + Progress + Day Actions */}
            <div className="neu-card rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        selectedMeta.tone === 'accent'
                          ? 'bg-zeqon-accent/15 text-zeqon-accent border-zeqon-accent/30'
                          : selectedMeta.tone === 'emerald'
                            ? 'bg-zeqon-emerald/15 text-zeqon-emerald border-zeqon-emerald/30'
                            : 'bg-white/5 text-zeqon-muted border-white/10'
                      }`}
                    >
                      {selectedMeta.badge}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => jumpToDate(addDaysToKey(selectedDate, -1))}
                        className="neu-btn px-2 py-0.5 rounded-md text-[11px] text-zeqon-muted hover:text-zeqon-ink"
                        title="Previous day"
                      >
                        ← Prev Day
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToDate(addDaysToKey(selectedDate, 1))}
                        className="neu-btn px-2 py-0.5 rounded-md text-[11px] text-zeqon-muted hover:text-zeqon-ink"
                        title="Next day"
                      >
                        Next Day →
                      </button>
                    </div>
                  </div>
                  <h3 className="text-lg font-bold text-zeqon-ink tracking-tight">
                    {selectedMeta.full}
                  </h3>
                </div>

                <div className="text-right">
                  <div className="text-lg font-bold font-mono text-zeqon-ink">
                    {selectedDayDone}
                    <span className="text-zeqon-subtle text-sm font-normal">
                      /{selectedDayAll.length} done
                    </span>
                  </div>
                  <p className="text-[11px] text-zeqon-muted">
                    {selectedDayAll.length === 0
                      ? 'Clean slate'
                      : `${selectedDayPct}% completed`}
                  </p>
                </div>
              </div>

              <ProgressTrack percent={selectedDayPct} />

              {/* Context Actions: Carry forward from past days, clear done on selected day */}
              {(selectedDayOpen > 0 && selectedDate < todayKey) ||
              selectedDayDone > 0 ? (
                <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedDayOpen > 0 && selectedDate < todayKey && (
                      <>
                        <button
                          type="button"
                          onClick={() => carryForwardTodos(selectedDate, todayKey)}
                          className="neu-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-zeqon-accent"
                        >
                          Carry {selectedDayOpen} open → Today
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            carryForwardTodos(selectedDate, tomorrowKey)
                          }
                          className="neu-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-zeqon-emerald"
                        >
                          Carry → Tomorrow
                        </button>
                      </>
                    )}
                  </div>
                  {selectedDayDone > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        clearCompletedTodos(undefined, selectedDate)
                      }
                      className="neu-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-danger"
                    >
                      Clear {selectedDayDone} Done ({selectedMeta.short})
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {/* Add / Plan Task Form for Selected Date */}
            <form
              onSubmit={handleAddCalendarTask}
              className="neu-card rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={
                    selectedDate === tomorrowKey
                      ? 'Plan a task for tomorrow...'
                      : selectedDate === todayKey
                        ? 'Add a task to today’s log...'
                        : `Log or schedule task for ${selectedMeta.short}...`
                  }
                  className="flex-1 neu-inset rounded-xl px-3.5 py-2.5 text-sm text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <div className="neu-inset rounded-xl px-2.5 py-2 flex items-center gap-1.5">
                    <GlossIcon
                      name="clock"
                      size={13}
                      className="text-zeqon-muted flex-shrink-0"
                    />
                    <input
                      type="time"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      aria-label="Optional time slot"
                      className="bg-transparent text-xs text-zeqon-ink focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="neu-action px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <GlossIcon name="plus" size={14} />
                    Add to {selectedMeta.badge === 'Past Log' || selectedMeta.badge === 'Planned' ? selectedMeta.short : selectedMeta.badge}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={newPriority}
                    onChange={(e) =>
                      setNewPriority(e.target.value as TodoPriority)
                    }
                    className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                  >
                    <option value="high">High Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="low">Low Priority</option>
                  </select>
                  <select
                    value={newPillar}
                    onChange={(e) => setNewPillar(e.target.value as LifePillar)}
                    className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                  >
                    {pillarList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowExtraFields((v) => !v)}
                    className="neu-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-ink"
                  >
                    {showExtraFields ? 'Hide Notes' : '+ Note'}
                  </button>
                </div>

                {selectedDayAll.length > 0 && (
                  <div className="flex items-center gap-2">
                    <div className="neu-inset rounded-xl p-0.5 flex items-center gap-0.5">
                      {(['all', 'open', 'done'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setStatusFilter(s)}
                          className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold capitalize ${
                            statusFilter === s
                              ? 'neu-card text-zeqon-accent'
                              : 'text-zeqon-muted hover:text-zeqon-ink'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {showExtraFields && (
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  maxLength={280}
                  placeholder="Optional Notion-style note or context..."
                  className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
                />
              )}
            </form>

            {/* Chronological Day Log & Agenda List */}
            <div className="neu-card rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zeqon-subtle">
                  {selectedMeta.badge} Agenda ({selectedDayTodos.length})
                </h4>
                {selectedDayAll.length > 3 && (
                  <div className="neu-inset rounded-xl px-2.5 py-1 flex items-center gap-1.5">
                    <GlossIcon
                      name="search"
                      size={12}
                      className="text-zeqon-subtle"
                    />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter this day..."
                      className="bg-transparent text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none w-32"
                    />
                  </div>
                )}
              </div>

              {selectedDayTodos.length === 0 ? (
                <div className="neu-inset rounded-2xl p-8 text-center space-y-2">
                  <p className="text-sm font-medium text-zeqon-muted">
                    No tasks logged for {selectedMeta.short}.
                  </p>
                  <p className="text-xs text-zeqon-subtle">
                    Add a timed block above or pull an open item from your Horizon Backlog.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedDayTodos.map((item) => {
                    const prio = PRIORITY_META[item.priority];
                    const isEditing = editingId === item.id;

                    if (isEditing) {
                      return (
                        <div
                          key={item.id}
                          className="neu-inset rounded-xl p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="flex-1 min-w-[200px] neu-card rounded-xl px-3 py-1.5 text-sm text-zeqon-ink focus:outline-none"
                            />
                            <input
                              type="time"
                              value={editTime}
                              onChange={(e) => setEditTime(e.target.value)}
                              className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                            />
                            <input
                              type="date"
                              value={editDueDate}
                              onChange={(e) => setEditDueDate(e.target.value)}
                              className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={editHorizon}
                              onChange={(e) =>
                                setEditHorizon(e.target.value as TodoHorizon)
                              }
                              className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                            >
                              {HORIZONS.map((h) => (
                                <option key={h.id} value={h.id}>
                                  {h.label}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editPriority}
                              onChange={(e) =>
                                setEditPriority(e.target.value as TodoPriority)
                              }
                              className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                            >
                              <option value="high">High Priority</option>
                              <option value="medium">Medium Priority</option>
                              <option value="low">Low Priority</option>
                            </select>
                            <select
                              value={editPillar}
                              onChange={(e) =>
                                setEditPillar(e.target.value as LifePillar)
                              }
                              className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                            >
                              {pillarList.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <input
                            type="text"
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            maxLength={280}
                            placeholder="Notes (optional)..."
                            className="w-full neu-card rounded-xl px-3 py-1.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="neu-btn px-3 py-1.5 rounded-lg text-xs text-zeqon-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={saveEdit}
                              className="neu-action px-3 py-1.5 rounded-lg text-xs font-semibold"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const nextDayForItem = addDaysToKey(selectedDate, 1);

                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-[background-color,opacity] duration-150 ${
                          item.done ? 'neu-inset opacity-75' : 'neu-btn'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => toggleTodo(item.id)}
                            aria-label={
                              item.done ? 'Mark incomplete' : 'Mark complete'
                            }
                            className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 active:scale-90 transition-[transform,background-color] duration-150 ${
                              item.done
                                ? 'bg-zeqon-accent text-white'
                                : 'neu-inset text-transparent hover:text-zeqon-subtle'
                            }`}
                          >
                            <GlossIcon name="check" size={14} strokeWidth={15} />
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              {item.scheduledTime && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md neu-inset text-[11px] font-mono font-semibold text-zeqon-accent">
                                  <GlossIcon name="clock" size={11} />
                                  {formatTime12h(item.scheduledTime)}
                                </span>
                              )}
                              <p
                                className={`text-sm font-medium break-words ${
                                  item.done
                                    ? 'line-through text-zeqon-subtle'
                                    : 'text-zeqon-ink'
                                }`}
                              >
                                {item.title}
                              </p>
                            </div>
                            {item.notes && (
                              <p className="text-xs text-zeqon-muted mt-1 break-words">
                                {item.notes}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <PillarBadge pillar={item.pillar} />
                              <span
                                className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${prio.badgeClass}`}
                              >
                                {prio.label}
                              </span>
                              {item.horizon !== 'daily' && (
                                <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full neu-inset text-zeqon-muted">
                                  {item.horizon}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                          {!item.done && (
                            <button
                              type="button"
                              onClick={() => moveItemToDate(item, nextDayForItem)}
                              className="neu-inset px-2 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-emerald"
                              title={`Move to ${addDaysToKey(selectedDate, 1)}`}
                            >
                              +1d
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="neu-inset px-2 py-1 rounded-lg text-[11px] font-medium text-zeqon-muted hover:text-zeqon-accent"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteTodo(item.id)}
                            className="neu-inset p-1.5 rounded-lg text-zeqon-subtle hover:text-zeqon-danger"
                            title="Delete task"
                          >
                            <GlossIcon name="trash" size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Horizons Overview View */
        <div className="space-y-4">
          <div className="neu-card rounded-2xl p-2 flex flex-wrap gap-1.5 items-center justify-between">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setHorizonFilter('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors duration-100 ${
                  horizonFilter === 'all'
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                All Horizons ({allTodos.filter((t) => !t.done).length})
              </button>
              {HORIZONS.map((h) => {
                const openCount = allTodos.filter(
                  (t) => t.horizon === h.id && !t.done
                ).length;
                const active = horizonFilter === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHorizonFilter(h.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors duration-100 flex items-center gap-1.5 ${
                      active
                        ? 'neu-card text-zeqon-accent'
                        : 'text-zeqon-muted hover:text-zeqon-ink'
                    }`}
                  >
                    <span>{h.label}</span>
                    {openCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full neu-inset text-[10px] font-mono text-zeqon-ink">
                        {openCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pr-1">
              <span className="text-[11px] font-mono text-zeqon-muted">
                {totalDoneCount}/{allTodos.length} done
              </span>
              {totalDoneCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    clearCompletedTodos(
                      horizonFilter === 'all' ? undefined : horizonFilter
                    )
                  }
                  className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-danger"
                >
                  Clear Completed
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={handleAddHorizonTask}
            className="neu-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
          >
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={`Add a ${horizonFilter === 'all' ? newHorizon : horizonFilter} task...`}
              className="md:col-span-4 neu-inset rounded-xl px-3.5 py-2.5 text-sm text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
            />
            {horizonFilter === 'all' && (
              <select
                value={newHorizon}
                onChange={(e) => setNewHorizon(e.target.value as TodoHorizon)}
                className="md:col-span-2 neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink focus:outline-none"
              >
                {HORIZONS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.label}
                  </option>
                ))}
              </select>
            )}
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TodoPriority)}
              className="md:col-span-2 neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink focus:outline-none"
            >
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
            <select
              value={newPillar}
              onChange={(e) => setNewPillar(e.target.value as LifePillar)}
              className="md:col-span-2 neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink focus:outline-none"
            >
              {pillarList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={newDueDate}
              onChange={(e) => setNewDueDate(e.target.value)}
              className={`${
                horizonFilter === 'all' ? 'md:col-span-1' : 'md:col-span-2'
              } neu-inset rounded-xl px-2.5 py-2.5 text-xs text-zeqon-ink focus:outline-none`}
              title="Optional date"
            />
            <button
              type="submit"
              className={`${
                horizonFilter === 'all' ? 'md:col-span-1' : 'md:col-span-2'
              } neu-action px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5`}
            >
              <GlossIcon name="plus" size={14} />
              Add
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="neu-inset rounded-xl p-1 flex items-center gap-1">
              {(['all', 'open', 'done'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    statusFilter === s
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted hover:text-zeqon-ink'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="neu-inset rounded-xl px-3 py-1.5 flex items-center gap-2 min-w-[210px]">
              <GlossIcon name="search" size={13} className="text-zeqon-subtle" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tasks..."
                className="bg-transparent text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none flex-1"
              />
            </div>
          </div>

          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-2">
            {visibleHorizonsTodos.length === 0 ? (
              <div className="neu-inset rounded-2xl p-8 text-center">
                <p className="text-sm font-medium text-zeqon-muted">
                  No tasks matching this view.
                </p>
                <p className="text-xs text-zeqon-subtle mt-1">
                  Add a task above across Daily, Weekly, Monthly, Yearly, or Lifetime horizons.
                </p>
              </div>
            ) : (
              visibleHorizonsTodos.map((item) => {
                const prio = PRIORITY_META[item.priority];
                const isEditing = editingId === item.id;
                const isDragging = dragTodoId === item.id;

                if (isEditing) {
                  return (
                    <div
                      key={item.id}
                      className="neu-inset rounded-xl p-3 flex flex-wrap gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="flex-1 min-w-[200px] neu-card rounded-xl px-3 py-1.5 text-sm text-zeqon-ink focus:outline-none"
                      />
                      <select
                        value={editHorizon}
                        onChange={(e) =>
                          setEditHorizon(e.target.value as TodoHorizon)
                        }
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      >
                        {HORIZONS.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editPriority}
                        onChange={(e) =>
                          setEditPriority(e.target.value as TodoPriority)
                        }
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                      <select
                        value={editPillar}
                        onChange={(e) =>
                          setEditPillar(e.target.value as LifePillar)
                        }
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      >
                        {pillarList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      />
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={saveEdit}
                        className="neu-action px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="neu-btn px-3 py-1.5 rounded-lg text-xs text-zeqon-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragTodoId(item.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragTodoId && dragTodoId !== item.id) {
                        reorderTodos(dragTodoId, item.id);
                      }
                      setDragTodoId(null);
                    }}
                    onDragEnd={() => setDragTodoId(null)}
                    className={`rounded-xl px-3.5 py-3 flex items-center justify-between gap-3 transition-[background-color,opacity] duration-150 ${
                      item.done ? 'neu-inset opacity-75' : 'neu-btn'
                    } ${isDragging ? 'ring-1 ring-zeqon-accent opacity-60' : ''}`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleTodo(item.id)}
                        aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                        className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 active:scale-90 transition-[transform,background-color] duration-150 ${
                          item.done
                            ? 'bg-zeqon-accent text-white'
                            : 'neu-inset text-transparent hover:text-zeqon-subtle'
                        }`}
                      >
                        <GlossIcon name="check" size={14} strokeWidth={15} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium truncate ${
                            item.done
                              ? 'line-through text-zeqon-subtle'
                              : 'text-zeqon-ink'
                          }`}
                        >
                          {item.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <PillarBadge pillar={item.pillar} />
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${prio.badgeClass}`}
                          >
                            {prio.label}
                          </span>
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full neu-inset text-zeqon-muted">
                            {item.horizon}
                          </span>
                          {item.dueDate && (
                            <button
                              type="button"
                              onClick={() => {
                                setViewMode('calendar');
                                jumpToDate(item.dueDate!);
                              }}
                              className="text-[10px] font-mono text-zeqon-accent hover:underline"
                            >
                              {item.dueDate}
                              {item.scheduledTime
                                ? ` • ${formatTime12h(item.scheduledTime)}`
                                : ''}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          moveTodo(
                            item.id,
                            'up',
                            visibleHorizonsTodos.map((t) => t.id)
                          )
                        }
                        className="neu-inset w-7 h-7 rounded-lg text-xs text-zeqon-muted hover:text-zeqon-ink"
                        title="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          moveTodo(
                            item.id,
                            'down',
                            visibleHorizonsTodos.map((t) => t.id)
                          )
                        }
                        className="neu-inset w-7 h-7 rounded-lg text-xs text-zeqon-muted hover:text-zeqon-ink"
                        title="Move down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="neu-inset px-2 py-1 rounded-lg text-[11px] font-medium text-zeqon-muted hover:text-zeqon-accent"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTodo(item.id)}
                        className="neu-inset p-1.5 rounded-lg text-zeqon-subtle hover:text-zeqon-danger"
                        title="Delete task"
                      >
                        <GlossIcon name="trash" size={13} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
