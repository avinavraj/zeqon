import React, { useMemo, useState } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  useZeqon,
} from '../../app/providers/ZeqonContext';
import { Habit, LifePillar } from '../../types/zeqon';
import {
  formatMonthKeyLabel,
  getCalendarMonthDays,
  getHabitEffectiveMissDates,
  getRolling7Days,
  shiftMonthKey,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../../components/ui/Primitives';
import { HabitCarryOverBanner } from './HabitCarryOverBanner';
import { HabitQuickAddBar } from './HabitQuickAddBar';

export const HabitsModule: React.FC = () => {
  const {
    state,
    pillarList,
    toggleHabitDate,
    toggleHabitMissDate,
    toggleHabitMissToday,
    checkAllHabitsToday,
    copyHabitsFromMonth,
    addHabit,
    updateHabit,
    reorderHabits,
    moveHabit,
    deleteHabit,
  } = useZeqon();

  const currentMonthKey = useMemo(() => toMonthKey(), []);
  const todayKey = useMemo(() => toDateKey(), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [filter, setFilter] = useState<LifePillar | 'all'>('all');
  const [query, setQuery] = useState('');
  const [draggedHabitId, setDraggedHabitId] = useState<string | null>(null);
  const [dragOverHabitId, setDragOverHabitId] = useState<string | null>(null);

  const isCurrentMonth = selectedMonth === currentMonthKey;
  const effectiveViewMode = isCurrentMonth ? viewMode : 'month';

  const rolling7 = useMemo(() => getRolling7Days(), []);
  const monthDays = useMemo(
    () => getCalendarMonthDays(selectedMonth),
    [selectedMonth]
  );
  const elapsedMonthDays = useMemo(
    () => Math.max(1, monthDays.filter((d) => !d.isFuture).length),
    [monthDays]
  );
  const monthLabel = useMemo(
    () => formatMonthKeyLabel(selectedMonth),
    [selectedMonth]
  );
  const monthKey = selectedMonth;
  const prevMonthKey = useMemo(
    () => shiftMonthKey(selectedMonth, -1),
    [selectedMonth]
  );

  // Habits strictly isolated to the selected month
  const monthHabits = useMemo(
    () =>
      state.habits.filter(
        (h) => (h.monthKey || EPOCH_MONTH_KEY) === selectedMonth
      ),
    [state.habits, selectedMonth]
  );
  const prevMonthHabitCount = useMemo(
    () =>
      state.habits.filter(
        (h) => (h.monthKey || EPOCH_MONTH_KEY) === prevMonthKey
      ).length,
    [state.habits, prevMonthKey]
  );

  // Quick-add spreadsheet row state
  const [newTitle, setNewTitle] = useState('');
  const [newPillar, setNewPillar] = useState<LifePillar>(
    () => pillarList[0]?.id ?? 'physical'
  );
  const [newCue, setNewCue] = useState('');

  // Inline row edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCue, setEditCue] = useState('');
  const [editPillar, setEditPillar] = useState<LifePillar>('discipline');

  const startEdit = (h: Habit) => {
    setEditingId(h.id);
    setEditTitle(h.title);
    setEditCue(h.cue ?? '');
    setEditPillar(h.pillar);
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim()) return;
    updateHabit(editingId, {
      title: editTitle.trim(),
      cue: editCue.trim() || undefined,
      pillar: editPillar,
    });
    setEditingId(null);
  };

  const visibleHabits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthHabits.filter((h) => {
      const pillarOk = filter === 'all' || h.pillar === filter;
      const queryOk =
        !q ||
        h.title.toLowerCase().includes(q) ||
        (h.cue?.toLowerCase().includes(q) ?? false);
      return pillarOk && queryOk;
    });
  }, [monthHabits, filter, query]);

  const visibleIds = useMemo(
    () => visibleHabits.map((h) => h.id),
    [visibleHabits]
  );

  const rollingWindowDays = Math.max(1, rolling7.length);

  // Precompute per-habit date & miss sets once so typing/hovering stays instant
  const habitRowMeta = useMemo(() => {
    const map = new Map<
      string,
      {
        dateSet: Set<string>;
        effectiveMissSet: Set<string>;
        weekRatePct: number;
        monthRatePct: number;
      }
    >();
    for (const h of monthHabits) {
      const dates = h.completedDates ?? [];
      const dateSet = new Set(dates);
      const effectiveMissSet = new Set(
        getHabitEffectiveMissDates({
          completedDates: dates,
          missedDates: h.missedDates,
          createdAt: h.createdAt,
          monthKey: h.monthKey || monthKey,
          todayKey,
        })
      );
      let monthHits = 0;
      for (const dt of dates) {
        if (dt.startsWith(monthKey)) monthHits += 1;
      }
      const weekHits = h.history7d.filter(Boolean).length;
      map.set(h.id, {
        dateSet,
        effectiveMissSet,
        weekRatePct: Math.round((weekHits / rollingWindowDays) * 100),
        monthRatePct: Math.min(
          100,
          Math.round((monthHits / elapsedMonthDays) * 100)
        ),
      });
    }
    return map;
  }, [monthHabits, monthKey, todayKey, rollingWindowDays, elapsedMonthDays]);

  const completedToday = monthHabits.filter((h) => h.completedToday).length;
  const missedTodayCount = monthHabits.filter((h) => h.missedToday).length;
  const pctToday =
    monthHabits.length > 0
      ? Math.round((completedToday / monthHabits.length) * 100)
      : 0;

  const weeklyRatePct =
    monthHabits.length > 0
      ? Math.round(
        (monthHabits.reduce(
          (sum, h) => sum + h.history7d.filter(Boolean).length / rollingWindowDays,
          0
        ) /
          monthHabits.length) *
        100
      )
      : 0;

  const monthlyRatePct = useMemo(() => {
    if (monthHabits.length === 0) return 0;
    const total = monthHabits.reduce((sum, h) => {
      const hits = (h.completedDates ?? []).filter((d) =>
        d.startsWith(monthKey)
      ).length;
      return sum + Math.min(1, hits / elapsedMonthDays);
    }, 0);
    return Math.round((total / monthHabits.length) * 100);
  }, [monthHabits, monthKey, elapsedMonthDays]);

  const monthCheckIns = useMemo(
    () =>
      monthHabits.reduce(
        (sum, h) =>
          sum +
          (h.completedDates ?? []).filter((d) => d.startsWith(monthKey)).length,
        0
      ),
    [monthHabits, monthKey]
  );

  const prevMonthSummary = useMemo(() => {
    const prevHabits = state.habits.filter(
      (h) => (h.monthKey || EPOCH_MONTH_KEY) === prevMonthKey
    );
    if (prevHabits.length === 0) return null;
    const prevDays = getCalendarMonthDays(prevMonthKey);
    const prevElapsed = Math.max(1, prevDays.filter((d) => !d.isFuture).length);
    const checks = prevHabits.reduce(
      (sum, h) =>
        sum +
        (h.completedDates ?? []).filter((d) => d.startsWith(prevMonthKey))
          .length,
      0
    );
    const ratePct = Math.round(
      (prevHabits.reduce((sum, h) => {
        const hits = (h.completedDates ?? []).filter((d) =>
          d.startsWith(prevMonthKey)
        ).length;
        return sum + Math.min(1, hits / prevElapsed);
      }, 0) /
        prevHabits.length) *
        100
    );
    return {
      label: formatMonthKeyLabel(prevMonthKey),
      checks,
      ratePct,
      deltaPct: monthlyRatePct - ratePct,
    };
  }, [state.habits, prevMonthKey, monthlyRatePct]);

  const monthXp = useMemo(
    () =>
      monthHabits.reduce((sum, h) => {
        const dates = h.completedDates ?? [];
        const misses = getHabitEffectiveMissDates({
          completedDates: dates,
          missedDates: h.missedDates,
          createdAt: h.createdAt,
          monthKey: h.monthKey || monthKey,
          todayKey,
        });
        const mHits = dates.filter((d) => d.startsWith(monthKey)).length;
        const mMisses = misses.filter((d) => d.startsWith(monthKey)).length;
        return sum + mHits * h.xp - mMisses * FIXED_HABIT_MISS_XP;
      }, 0),
    [monthHabits, monthKey, todayKey]
  );

  const todayXp =
    monthHabits
      .filter((h) => h.completedToday)
      .reduce((sum, h) => sum + h.xp, 0) -
    missedTodayCount * FIXED_HABIT_MISS_XP;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addHabit({
      title: newTitle.trim(),
      pillar: pillarList.some((p) => p.id === newPillar)
        ? newPillar
        : pillarList[0]?.id ?? 'physical',
      targetDaysPerWeek: 6,
      cue: newCue.trim() || undefined,
      monthKey: selectedMonth,
    });
    setNewTitle('');
    setNewCue('');
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Habit Matrix"
        title="Habit Tracker"
        subtitle={`Drag rows or arrows to reorder. +${FIXED_HABIT_XP} XP per check • Missed habits deduct 1.5× (−${FIXED_HABIT_MISS_XP} XP).`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthNavigator
              monthKey={selectedMonth}
              onChange={(next) => {
                setSelectedMonth(next);
                setEditingId(null);
              }}
            />
            {isCurrentMonth && (
              <div className="neu-inset rounded-xl p-1 flex gap-1">
                <button
                  type="button"
                  onClick={() => setViewMode('week')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold ${viewMode === 'week'
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                    }`}
                >
                  7D Week
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('month')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold ${viewMode === 'month'
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                    }`}
                >
                  Month
                </button>
              </div>
            )}
            {isCurrentMonth && (
              <button
                onClick={() => checkAllHabitsToday(selectedMonth)}
                disabled={
                  monthHabits.length === 0 || completedToday === monthHabits.length
                }
                className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 ${monthHabits.length === 0 || completedToday === monthHabits.length
                  ? 'neu-inset text-zeqon-subtle cursor-default'
                  : 'neu-btn text-zeqon-accent'
                  }`}
              >
                <GlossIcon name="calendar-check" size={15} />
                Check All Today
              </button>
            )}
          </div>
        }
      />

      {/* Compact Metrics + Filter Toolbar */}
      <div className="liquid-glass rounded-2xl p-3.5 sm:p-4 mb-4 space-y-3">
        {!isCurrentMonth && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.06] text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-zeqon-muted">
              <span
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{
                  backgroundColor:
                    selectedMonth < currentMonthKey
                      ? 'var(--text-muted)'
                      : 'var(--accent-primary)',
                }}
              />
              {selectedMonth < currentMonthKey
                ? `Viewing archived sheet for ${monthLabel}. Changes here will not affect other months.`
                : `Planning upcoming sheet for ${monthLabel}. Changes here will not affect ${formatMonthKeyLabel(currentMonthKey)}.`}
            </span>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 flex items-center gap-5">
            {isCurrentMonth ? (
              <>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    Today
                  </p>
                  <p className="font-bold tracking-tight text-2xl text-zeqon-ink tabular-nums">
                    {completedToday}/{monthHabits.length}
                  </p>
                </div>
                <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    {rollingWindowDays}D Consistency
                  </p>
                  <p className="font-bold tracking-tight text-2xl text-zeqon-ink tabular-nums">
                    {weeklyRatePct}%
                  </p>
                </div>
                <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    Habit XP
                  </p>
                  <p
                    className={`font-bold tracking-tight text-2xl tabular-nums ${
                      todayXp < 0 ? 'text-red-500' : 'text-zeqon-ink'
                    }`}
                  >
                    {todayXp > 0 ? `+${todayXp}` : todayXp}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    Habits
                  </p>
                  <p className="font-bold tracking-tight text-2xl text-zeqon-ink tabular-nums">
                    {monthHabits.length}
                  </p>
                </div>
                <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    Month Rate
                  </p>
                  <p className="font-bold tracking-tight text-2xl text-zeqon-ink tabular-nums">
                    {monthlyRatePct}%
                  </p>
                </div>
                <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    Month XP
                  </p>
                  <p
                    className={`font-bold tracking-tight text-2xl tabular-nums ${
                      monthXp < 0 ? 'text-red-500' : 'text-zeqon-ink'
                    }`}
                  >
                    {monthXp > 0 ? `+${monthXp}` : monthXp}
                  </p>
                </div>
              </>
            )}
            {isCurrentMonth && missedTodayCount > 0 && (
              <>
                <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-red-500/80">
                    Missed Today
                  </p>
                  <p className="font-bold tracking-tight text-2xl text-red-500 tabular-nums">
                    −{missedTodayCount * FIXED_HABIT_MISS_XP}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="md:col-span-3">
            <ProgressTrack
              percent={isCurrentMonth ? pctToday : monthlyRatePct}
              color="var(--accent-primary)"
              height="sm"
            />
          </div>

          <div className="md:col-span-4">
            <div className="neu-inset rounded-2xl px-3.5 py-2 flex items-center gap-2">
              <GlossIcon
                name="search"
                size={14}
                className="text-zeqon-subtle flex-shrink-0"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter habits..."
                className="w-full bg-transparent text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-75 ${filter === 'all' ? 'neu-action' : 'neu-btn text-zeqon-muted'
                }`}
            >
              All ({monthHabits.length})
            </button>
            {pillarList.map((p) => (
              <button
                key={p.id}
                onClick={() => setFilter(p.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-75 ${filter === p.id ? 'neu-action' : 'neu-btn text-zeqon-muted'
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {monthHabits.length > 0 && prevMonthSummary && (
            <div className="neu-inset rounded-xl px-3 py-1.5 flex items-center gap-2 text-[11px] tabular-nums">
              <span className="text-zeqon-subtle">
                vs. {prevMonthSummary.label}:
              </span>
              <span className="font-semibold text-zeqon-ink">
                {monthlyRatePct}% vs {prevMonthSummary.ratePct}%
              </span>
              <span
                className={`font-bold ${
                  prevMonthSummary.deltaPct > 0
                    ? 'text-zeqon-accent'
                    : prevMonthSummary.deltaPct < 0
                      ? 'text-zeqon-warm'
                      : 'text-zeqon-subtle'
                }`}
              >
                {prevMonthSummary.deltaPct > 0
                  ? `+${prevMonthSummary.deltaPct}%`
                  : `${prevMonthSummary.deltaPct}%`}
              </span>
              <span className="text-zeqon-subtle hidden sm:inline">
                ({monthCheckIns} vs {prevMonthSummary.checks} checks)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Carry-over banner when starting a fresh month */}
      {monthHabits.length === 0 && prevMonthHabitCount > 0 && (
        <HabitCarryOverBanner
          monthLabel={monthLabel}
          prevMonthKey={prevMonthKey}
          prevMonthCount={prevMonthHabitCount}
          onCarryOver={() => copyHabitsFromMonth(prevMonthKey, selectedMonth)}
        />
      )}

      {/* Google Sheets-style Habit Matrix */}
      <div className="neu-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left min-w-[840px]">
            <thead>
              <tr className="border-b border-black/[0.07] dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                <th className="py-3 pl-3 pr-2 w-14 text-center">#</th>
                <th className="py-3 px-3 min-w-[200px]">Habit</th>
                <th className="py-3 px-3 w-28">Pillar</th>
                <th className="py-3 px-2 w-16 text-right">XP</th>
                {effectiveViewMode === 'week'
                  ? rolling7.map((d) => (
                    <th
                      key={d.key}
                      className={`py-2.5 px-1.5 w-12 text-center ${d.isToday
                        ? 'text-zeqon-accent bg-black/[0.025] dark:bg-white/[0.03]'
                        : ''
                        }`}
                    >
                      <div className="leading-tight">{d.shortLabel}</div>
                      <div className="text-[9px] font-medium opacity-75 tabular-nums">
                        {d.dayNum}
                      </div>
                    </th>
                  ))
                  : monthDays.map((d) => (
                    <th
                      key={d.key}
                      className={`py-2.5 px-0.5 w-8 text-center text-[10px] tabular-nums ${d.isToday
                        ? 'text-zeqon-accent bg-black/[0.025] dark:bg-white/[0.03]'
                        : ''
                        }`}
                    >
                      {d.dayNum}
                    </th>
                  ))}
                <th className="py-3 px-3 w-20 text-center">Streak</th>
                <th className="py-3 px-3 w-16 text-right">
                  {effectiveViewMode === 'week' ? `${rollingWindowDays}D` : 'Mo'}
                </th>
                <th className="py-3 pl-2 pr-4 w-28" />
              </tr>
            </thead>

            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
              {visibleHabits.map((habit, rowIdx) => {
                const rowMeta = habitRowMeta.get(habit.id);
                const dateSet = rowMeta?.dateSet ?? new Set<string>();
                const effectiveMissSet =
                  rowMeta?.effectiveMissSet ?? new Set<string>();
                const ratePct =
                  effectiveViewMode === 'week'
                    ? rowMeta?.weekRatePct ?? 0
                    : rowMeta?.monthRatePct ?? 0;
                const isEditing = editingId === habit.id;

                return (
                  <tr
                    key={habit.id}
                    draggable={!isEditing}
                    onDragStart={(e) => {
                      if (isEditing) return;
                      setDraggedHabitId(habit.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', habit.id);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (draggedHabitId && draggedHabitId !== habit.id) {
                        setDragOverHabitId(habit.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverHabitId === habit.id) setDragOverHabitId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const src =
                        draggedHabitId || e.dataTransfer.getData('text/plain');
                      if (src && src !== habit.id) {
                        reorderHabits(src, habit.id);
                      }
                      setDraggedHabitId(null);
                      setDragOverHabitId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedHabitId(null);
                      setDragOverHabitId(null);
                    }}
                    className={`group hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors duration-75 ${
                      dragOverHabitId === habit.id
                        ? 'border-t-2 border-t-zeqon-accent bg-zeqon-accent/[0.04]'
                        : ''
                    } ${draggedHabitId === habit.id ? 'opacity-50' : ''}`}
                  >
                    <td
                      className="py-2 pl-3 pr-2 text-center text-[11px] font-medium text-zeqon-subtle tabular-nums select-none cursor-grab active:cursor-grabbing"
                      title="Drag row to reorder"
                    >
                      <span className="inline-flex items-center gap-1">
                        <span className="opacity-35 group-hover:opacity-90 tracking-tighter text-[10px]">
                          ⋮⋮
                        </span>
                        <span>{rowIdx + 1}</span>
                      </span>
                    </td>

                    <td className="py-2 px-3">
                      {isEditing ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveEdit();
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            className="flex-1 neu-inset rounded-lg px-2.5 py-1 text-xs text-zeqon-ink outline-none"
                            autoFocus
                          />
                          <input
                            type="text"
                            value={editCue}
                            onChange={(e) => setEditCue(e.target.value)}
                            placeholder="Cue"
                            className="w-24 neu-inset rounded-lg px-2 py-1 text-xs text-zeqon-ink outline-none"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[13px] font-medium ${habit.completedToday
                              ? 'text-zeqon-muted'
                              : 'text-zeqon-ink'
                              }`}
                          >
                            {habit.title}
                          </span>
                          {habit.cue && (
                            <span className="text-[10px] text-zeqon-subtle hidden sm:inline flex-shrink-0">
                              {habit.cue}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-2 px-3">
                      {isEditing ? (
                        <select
                          value={editPillar}
                          onChange={(e) =>
                            setEditPillar(e.target.value as LifePillar)
                          }
                          className="neu-inset rounded-lg px-2 py-1 text-[11px] text-zeqon-ink outline-none"
                        >
                          {pillarList.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.shortLabel}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <PillarBadge pillar={habit.pillar} compact />
                      )}
                    </td>

                    <td
                      className="py-2 px-2 text-right text-xs font-medium text-zeqon-muted tabular-nums"
                      title="Fixed XP per check"
                    >
                      +{FIXED_HABIT_XP}
                    </td>

                    {effectiveViewMode === 'week'
                      ? rolling7.map((d) => {
                        const checked = dateSet.has(d.key);
                        const missed = !checked && effectiveMissSet.has(d.key);
                        return (
                          <td
                            key={d.key}
                            className={`py-1.5 px-1.5 text-center ${d.isToday
                              ? 'bg-black/[0.025] dark:bg-white/[0.03]'
                              : ''
                              }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleHabitDate(habit.id, d.key)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                toggleHabitMissDate(habit.id, d.key);
                              }}
                              title={
                                missed
                                  ? `Missed (−${FIXED_HABIT_MISS_XP} XP) • Click to check off`
                                  : checked
                                    ? `Checked (+${FIXED_HABIT_XP} XP)`
                                    : d.isToday
                                      ? `Click to check (+${FIXED_HABIT_XP} XP) • Right-click to mark missed (−${FIXED_HABIT_MISS_XP} XP)`
                                      : `${d.key}`
                              }
                              aria-label={`${habit.title} — ${d.key}`}
                              className={`w-7 h-7 mx-auto rounded-lg flex items-center justify-center active:scale-90 transition-[transform,background-color,color] duration-150 ${checked
                                ? d.isToday
                                  ? 'habit-checked-today'
                                  : 'habit-checked-past'
                                : missed
                                  ? 'habit-missed'
                                  : d.isToday
                                    ? 'neu-btn text-transparent hover:border-zeqon-accent'
                                    : 'neu-inset text-transparent opacity-70 hover:opacity-100'
                                }`}
                            >
                              {checked ? (
                                <GlossIcon
                                  name="check"
                                  size={15}
                                  strokeWidth={15}
                                />
                              ) : missed ? (
                                <GlossIcon
                                  name="close"
                                  size={13}
                                  strokeWidth={15}
                                />
                              ) : null}
                            </button>
                          </td>
                        );
                      })
                      : monthDays.map((d) => {
                        const checked = dateSet.has(d.key);
                        const missed =
                          !d.isFuture && !checked && effectiveMissSet.has(d.key);
                        return (
                          <td
                            key={d.key}
                            className={`py-1.5 px-0.5 text-center ${d.isToday
                              ? 'bg-black/[0.025] dark:bg-white/[0.03]'
                              : ''
                              }`}
                          >
                            <button
                              type="button"
                              disabled={d.isFuture}
                              onClick={() => toggleHabitDate(habit.id, d.key)}
                              onContextMenu={(e) => {
                                if (d.isFuture) return;
                                e.preventDefault();
                                toggleHabitMissDate(habit.id, d.key);
                              }}
                              title={
                                missed
                                  ? `Missed (−${FIXED_HABIT_MISS_XP} XP)`
                                  : `${d.key}`
                              }
                              aria-label={`${habit.title} — ${d.key}`}
                              className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center active:scale-90 transition-[transform,background-color,color] duration-150 ${d.isFuture
                                ? 'opacity-20 cursor-not-allowed neu-inset'
                                : checked
                                  ? d.isToday
                                    ? 'habit-checked-today'
                                    : 'habit-checked-past'
                                  : missed
                                    ? 'habit-missed'
                                    : d.isToday
                                      ? 'neu-btn text-transparent'
                                      : 'neu-inset text-transparent opacity-65 hover:opacity-100'
                                }`}
                            >
                              {checked ? (
                                <GlossIcon
                                  name="check"
                                  size={12}
                                  strokeWidth={16}
                                />
                              ) : missed ? (
                                <GlossIcon
                                  name="close"
                                  size={10}
                                  strokeWidth={16}
                                />
                              ) : null}
                            </button>
                          </td>
                        );
                      })}

                    <td className="py-2 px-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-zeqon-warm tabular-nums">
                        <GlossIcon name="sparkles" size={12} />
                        {habit.streak}d
                      </span>
                    </td>

                    <td className="py-2 px-3 text-right">
                      <span
                        className={`text-xs font-semibold tabular-nums ${ratePct >= 80
                          ? 'text-zeqon-ink'
                          : ratePct < 55
                            ? 'text-zeqon-warm'
                            : 'text-zeqon-muted'
                          }`}
                      >
                        {ratePct}%
                      </span>
                    </td>

                    <td className="py-2 pl-2 pr-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={saveEdit}
                              className="px-2 py-1 rounded-lg neu-action text-[10px] font-semibold"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1 text-zeqon-subtle hover:text-zeqon-ink"
                              title="Cancel"
                            >
                              <GlossIcon name="close" size={13} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleHabitMissToday(habit.id)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors duration-75 tabular-nums ${
                                habit.missedToday
                                  ? 'habit-missed'
                                  : 'text-zeqon-subtle opacity-55 group-hover:opacity-100 hover:text-red-500'
                              }`}
                              title={
                                habit.missedToday
                                  ? `Clear miss penalty (−${FIXED_HABIT_MISS_XP} XP)`
                                  : `Mark missed today (−${FIXED_HABIT_MISS_XP} XP)`
                              }
                            >
                              {habit.missedToday ? `−${FIXED_HABIT_MISS_XP}` : 'Miss'}
                            </button>
                            <button
                              type="button"
                              disabled={rowIdx === 0}
                              onClick={() => moveHabit(habit.id, 'up', visibleIds)}
                              className="px-1 py-0.5 rounded-md text-[11px] font-bold text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-ink disabled:opacity-15 disabled:cursor-default transition-opacity duration-75"
                              title="Move up"
                              aria-label={`Move ${habit.title} up`}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={rowIdx === visibleHabits.length - 1}
                              onClick={() =>
                                moveHabit(habit.id, 'down', visibleIds)
                              }
                              className="px-1 py-0.5 rounded-md text-[11px] font-bold text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-ink disabled:opacity-15 disabled:cursor-default transition-opacity duration-75"
                              title="Move down"
                              aria-label={`Move ${habit.title} down`}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(habit)}
                              className="p-1.5 rounded-lg text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-accent transition-opacity duration-75"
                              title="Edit habit"
                            >
                              <GlossIcon name="sliders" size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteHabit(habit.id)}
                              className="p-1.5 rounded-lg text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-warm transition-opacity duration-75"
                              title="Delete row"
                            >
                              <GlossIcon name="trash" size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visibleHabits.length === 0 && (
                <tr>
                  <td
                    colSpan={effectiveViewMode === 'week' ? 14 : 7 + monthDays.length}
                    className="py-8 text-center text-xs text-zeqon-muted"
                  >
                    No habits logged for {monthLabel} yet. Add your first habit
                    row below{prevMonthHabitCount > 0 ? ' or carry them over above' : ''}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Responsive Quick-Add Bar outside horizontal scroll so Add Row is never clipped */}
        <HabitQuickAddBar
          newTitle={newTitle}
          newCue={newCue}
          newPillar={newPillar}
          pillarList={pillarList}
          onTitleChange={setNewTitle}
          onCueChange={setNewCue}
          onPillarChange={setNewPillar}
          onSubmit={handleQuickAdd}
        />
      </div>
    </div>
  );
};
