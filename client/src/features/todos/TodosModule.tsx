import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader } from '../../components/ui/Primitives';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { useClock } from '../../hooks/useClock';
import { TodoHorizon, TodoItem } from '../../types/zeqon';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  addDaysToKey,
  monthKeyFromDate,
  parseDateKey,
} from '../../../../shared/dateUtils';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { CalendarLogSidebar } from './CalendarLogSidebar';
import { DayAgendaPanel } from './DayAgendaPanel';
import { HorizonsListPanel } from './HorizonsListPanel';
import {
  buildMonthGrid,
  getDateDescriptor,
  sortAgendaTodos,
} from './todosMeta';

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

  const { todayKey, currentMonthKey } = useClock();
  const tomorrowKey = addDaysToKey(todayKey, 1);
  const yesterdayKey = addDaysToKey(todayKey, -1);

  const [viewMode, setViewMode] = useState<'calendar' | 'horizons'>('calendar');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [monthCursor, setMonthCursor] = useState<Date>(() => {
    const now = parseDateKey(todayKey);
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const [horizonFilter, setHorizonFilter] = useState<TodoHorizon | 'all'>('all');
  const [horizonMonth, setHorizonMonth] = useState<string>(currentMonthKey);
  const prevTodayRef = useRef(todayKey);
  const prevMonthRef = useRef(currentMonthKey);
  useEffect(() => {
    if (prevTodayRef.current !== todayKey) {
      const prevDay = prevTodayRef.current;
      prevTodayRef.current = todayKey;
      setSelectedDate((curr) => (curr === prevDay ? todayKey : curr));
    }
    if (prevMonthRef.current !== currentMonthKey) {
      const prevMonth = prevMonthRef.current;
      prevMonthRef.current = currentMonthKey;
      setHorizonMonth((curr) => (curr === prevMonth ? currentMonthKey : curr));
    }
  }, [todayKey, currentMonthKey]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'done'>('all');
  const [query, setQuery] = useState('');

  const allTodos = useMemo(() => state.todos ?? [], [state.todos]);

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

  const selectedDayAll = useMemo(
    () => todosByDate.get(selectedDate) ?? [],
    [todosByDate, selectedDate]
  );

  const selectedDayTodos = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = selectedDayAll.filter((item) => {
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
  }, [selectedDayAll, query, statusFilter, pillars]);

  const selectedMeta = getDateDescriptor(
    selectedDate,
    todayKey,
    tomorrowKey,
    yesterdayKey
  );

  const loggedDateSummaries = useMemo(() => {
    const entries: Array<{
      dateKey: string;
      total: number;
      done: number;
      open: number;
    }> = [];
    todosByDate.forEach((items, dateKey) => {
      const done = items.filter((t) => t.done).length;
      entries.push({ dateKey, total: items.length, done, open: items.length - done });
    });
    return entries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [todosByDate]);

  const backlogTodos = useMemo(
    () =>
      allTodos.filter(
        (t) => !t.done && t.horizon !== 'daily' && t.dueDate !== selectedDate
      ),
    [allTodos, selectedDate]
  );

  const visibleHorizonsTodos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTodos.filter((item) => {
      const matchesHorizon =
        horizonFilter === 'all' || item.horizon === horizonFilter;
      const itemMonth =
        item.monthKey ||
        (item.dueDate ? monthKeyFromDate(item.dueDate) : EPOCH_MONTH_KEY);
      const matchesMonth =
        item.horizon === 'yearly' ||
        item.horizon === 'lifetime' ||
        itemMonth === horizonMonth;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'open' && !item.done) ||
        (statusFilter === 'done' && item.done);
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        (item.notes ?? '').toLowerCase().includes(q) ||
        (pillars[item.pillar]?.label ?? '').toLowerCase().includes(q);
      return matchesHorizon && matchesMonth && matchesStatus && matchesQuery;
    });
  }, [allTodos, horizonFilter, horizonMonth, statusFilter, query, pillars]);

  const totalOpenCount = allTodos.filter((t) => {
    if (t.done) return false;
    if (t.horizon === 'yearly' || t.horizon === 'lifetime') return true;
    const mk = t.monthKey || (t.dueDate ? monthKeyFromDate(t.dueDate) : EPOCH_MONTH_KEY);
    return mk === horizonMonth;
  }).length;

  const jumpToDate = (dateKey: string) => {
    setSelectedDate(dateKey);
    const dt = parseDateKey(dateKey);
    setMonthCursor(new Date(dt.getFullYear(), dt.getMonth(), 1));
  };

  const shiftMonth = (delta: number) => {
    setMonthCursor(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1)
    );
  };

  const moveItemToDate = (item: TodoItem, targetDate: string) => {
    updateTodo(item.id, { horizon: 'daily', dueDate: targetDate });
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

            {viewMode === 'horizons' && (
              <MonthNavigator
                monthKey={horizonMonth}
                onChange={setHorizonMonth}
                compact
              />
            )}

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
          <CalendarLogSidebar
            monthLabel={monthLabel}
            monthCells={monthCells}
            todayKey={todayKey}
            tomorrowKey={tomorrowKey}
            yesterdayKey={yesterdayKey}
            selectedDate={selectedDate}
            selectedMeta={selectedMeta}
            todosByDate={todosByDate}
            loggedDateSummaries={loggedDateSummaries}
            backlogTodos={backlogTodos}
            pillars={pillars}
            onShiftMonth={shiftMonth}
            onJumpToDate={jumpToDate}
            onScheduleBacklogItem={moveItemToDate}
          />
          <DayAgendaPanel
            todayKey={todayKey}
            tomorrowKey={tomorrowKey}
            selectedDate={selectedDate}
            selectedMeta={selectedMeta}
            selectedDayAll={selectedDayAll}
            selectedDayTodos={selectedDayTodos}
            pillarList={pillarList}
            statusFilter={statusFilter}
            query={query}
            onStatusFilterChange={setStatusFilter}
            onQueryChange={setQuery}
            onJumpToDate={jumpToDate}
            onAddCalendarTask={(payload) =>
              addTodo({
                ...payload,
                horizon: 'daily',
                dueDate: selectedDate,
              })
            }
            onToggleTodo={toggleTodo}
            onUpdateTodo={updateTodo}
            onDeleteTodo={deleteTodo}
            onMoveItemToDate={moveItemToDate}
            onCarryForward={carryForwardTodos}
            onClearDoneForDate={(dateKey) => clearCompletedTodos(undefined, dateKey)}
          />
        </div>
      ) : (
        <HorizonsListPanel
          allTodos={allTodos}
          visibleTodos={visibleHorizonsTodos}
          horizonFilter={horizonFilter}
          statusFilter={statusFilter}
          query={query}
          pillarList={pillarList}
          todayKey={todayKey}
          onHorizonFilterChange={setHorizonFilter}
          onStatusFilterChange={setStatusFilter}
          onQueryChange={setQuery}
          onAddTodo={(payload) =>
            addTodo({
              ...payload,
              monthKey:
                payload.horizon === 'daily' ||
                payload.horizon === 'weekly' ||
                payload.horizon === 'monthly'
                  ? payload.dueDate
                    ? monthKeyFromDate(payload.dueDate)
                    : horizonMonth
                  : undefined,
            })
          }
          onToggleTodo={toggleTodo}
          onUpdateTodo={updateTodo}
          onReorderTodos={reorderTodos}
          onMoveTodo={moveTodo}
          onDeleteTodo={deleteTodo}
          onClearCompleted={(horizon) => clearCompletedTodos(horizon)}
          onOpenCalendarDate={(dateKey) => {
            setViewMode('calendar');
            jumpToDate(dateKey);
          }}
        />
      )}
    </div>
  );
};
