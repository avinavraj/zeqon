import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EPOCH_MONTH_KEY,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_URGE_SURF_XP,
} from '../../../../shared/constants';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { useClock } from '../../hooks/useClock';
import { Habit, HabitType, LifePillar, RoutinePhase } from '../../types/zeqon';
import { UrgeSurfModal } from './UrgeSurfModal';
import {
  formatMonthKeyLabel,
  getCalendarMonthDays,
  getCurrentMonthRolling7Days,
  getHabitEffectiveMissDates,
  shiftMonthKey,
} from '../../../../shared/dateUtils';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader, ProgressTrack } from '../../components/ui/Primitives';
import { HabitCarryOverBanner } from './HabitCarryOverBanner';
import { HabitQuickAddBar } from './HabitQuickAddBar';
import { HabitRow } from './HabitRow';

const EMPTY_DATE_SET: ReadonlySet<string> = new Set();

export const HabitsModule: React.FC = () => {
  const { state, pillarList, streakShields } = useZeqonData();
  const {
    toggleHabitDate,
    toggleHabitMissDate,
    toggleHabitMissToday,
    toggleHabitFloorDate,
    toggleHabitShieldDate,
    logHabitTrigger,
    logUrgeSurf,
    checkAllHabitsToday,
    copyHabitsFromMonth,
    addHabit,
    updateHabit,
    reorderHabits,
    moveHabit,
    deleteHabit,
  } = useZeqonActions();

  const { todayKey, currentMonthKey } = useClock();
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const prevMonthKeyRef = useRef(currentMonthKey);
  useEffect(() => {
    if (prevMonthKeyRef.current !== currentMonthKey) {
      const prev = prevMonthKeyRef.current;
      prevMonthKeyRef.current = currentMonthKey;
      setSelectedMonth((curr) => (curr === prev ? currentMonthKey : curr));
    }
  }, [currentMonthKey]);
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [filter, setFilter] = useState<LifePillar | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | HabitType>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | RoutinePhase>('all');
  const [surfHabit, setSurfHabit] = useState<Habit | null>(null);
  const [query, setQuery] = useState('');
  const [draggedHabitId, setDraggedHabitId] = useState<string | null>(null);
  const [dragOverHabitId, setDragOverHabitId] = useState<string | null>(null);

  const isCurrentMonth = selectedMonth === currentMonthKey;
  const effectiveViewMode = isCurrentMonth ? viewMode : 'month';

  const rolling7 = useMemo(() => getCurrentMonthRolling7Days(), [todayKey]);
  const monthDays = useMemo(
    () => getCalendarMonthDays(selectedMonth),
    [selectedMonth, todayKey]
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
  const [newType, setNewType] = useState<HabitType>('build');
  const [newFloor, setNewFloor] = useState('');
  const [newPhase, setNewPhase] = useState<RoutinePhase>('anytime');
  const [newAnchorId, setNewAnchorId] = useState('');
  const [newGoalId, setNewGoalId] = useState('');
  const [newWorkoutCat, setNewWorkoutCat] = useState<'' | 'calisthenics' | 'yoga'>('');

  // Inline row edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCue, setEditCue] = useState('');
  const [editPillar, setEditPillar] = useState<LifePillar>('discipline');

  const effectiveNewPillar = pillarList.some((p) => p.id === newPillar)
    ? newPillar
    : pillarList[0]?.id ?? 'physical';
  const effectiveEditPillar = pillarList.some((p) => p.id === editPillar)
    ? editPillar
    : pillarList[0]?.id ?? 'physical';

  const startEdit = (h: Habit) => {
    setEditingId(h.id);
    setEditTitle(h.title);
    setEditCue(h.cue ?? '');
    setEditPillar(
      pillarList.some((p) => p.id === h.pillar)
        ? h.pillar
        : pillarList[0]?.id ?? 'physical'
    );
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim()) return;
    updateHabit(editingId, {
      title: editTitle.trim(),
      cue: editCue.trim() || undefined,
      pillar: effectiveEditPillar,
    });
    setEditingId(null);
  };

  const monthGoals = useMemo(
    () =>
      state.goals.filter(
        (g) => (g.monthKey || EPOCH_MONTH_KEY) === selectedMonth
      ),
    [state.goals, selectedMonth]
  );

  const habitTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of monthHabits) map.set(h.id, h.title);
    return map;
  }, [monthHabits]);

  const visibleHabits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthHabits.filter((h) => {
      const pillarOk = filter === 'all' || h.pillar === filter;
      const typeOk = typeFilter === 'all' || (h.habitType || 'build') === typeFilter;
      const phaseOk = phaseFilter === 'all' || (h.phase || 'anytime') === phaseFilter;
      const queryOk =
        !q ||
        h.title.toLowerCase().includes(q) ||
        (h.cue?.toLowerCase().includes(q) ?? false);
      return pillarOk && typeOk && phaseOk && queryOk;
    });
  }, [monthHabits, filter, typeFilter, phaseFilter, query]);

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
        floorSet: Set<string>;
        shieldSet: Set<string>;
        effectiveMissSet: Set<string>;
        weekRatePct: number;
        monthRatePct: number;
      }
    >();
    for (const h of monthHabits) {
      const dates = h.completedDates ?? [];
      const floors = h.floorDates ?? [];
      const shields = h.shieldDates ?? [];
      const dateSet = new Set(dates);
      const floorSet = new Set(floors);
      const shieldSet = new Set(shields);
      const effectiveMissSet = new Set(
        getHabitEffectiveMissDates({
          completedDates: dates,
          missedDates: h.missedDates,
          floorDates: floors,
          shieldDates: shields,
          createdAt: h.createdAt,
          monthKey: h.monthKey || monthKey,
          todayKey,
        })
      );
      let monthHits = 0;
      for (const dt of new Set([...dates, ...floors])) {
        if (dt.startsWith(monthKey)) monthHits += 1;
      }
      const weekHits = rolling7.reduce(
        (count, d) =>
          count +
          (dateSet.has(d.key) || floorSet.has(d.key) || shieldSet.has(d.key)
            ? 1
            : 0),
        0
      );
      map.set(h.id, {
        dateSet,
        floorSet,
        shieldSet,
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
        monthHabits.reduce(
          (sum, h) => sum + (habitRowMeta.get(h.id)?.weekRatePct ?? 0),
          0
        ) / monthHabits.length
      )
      : 0;

  const monthlyRatePct = useMemo(() => {
    if (monthHabits.length === 0) return 0;
    const total = monthHabits.reduce((sum, h) => {
      const protectedDays = new Set([
        ...(h.completedDates ?? []),
        ...(h.floorDates ?? []),
      ]);
      const hits = Array.from(protectedDays).filter((d) =>
        d.startsWith(monthKey)
      ).length;
      return sum + Math.min(1, hits / elapsedMonthDays);
    }, 0);
    return Math.round((total / monthHabits.length) * 100);
  }, [monthHabits, monthKey, elapsedMonthDays]);

  const monthCheckIns = useMemo(
    () =>
      monthHabits.reduce((sum, h) => {
        const protectedDays = new Set([
          ...(h.completedDates ?? []),
          ...(h.floorDates ?? []),
        ]);
        return (
          sum +
          Array.from(protectedDays).filter((d) => d.startsWith(monthKey)).length
        );
      }, 0),
    [monthHabits, monthKey]
  );

  const prevMonthSummary = useMemo(() => {
    const prevHabits = state.habits.filter(
      (h) => (h.monthKey || EPOCH_MONTH_KEY) === prevMonthKey
    );
    if (prevHabits.length === 0) return null;
    const prevDays = getCalendarMonthDays(prevMonthKey);
    const prevElapsed = Math.max(1, prevDays.filter((d) => !d.isFuture).length);
    const checks = prevHabits.reduce((sum, h) => {
      const protectedDays = new Set([
        ...(h.completedDates ?? []),
        ...(h.floorDates ?? []),
      ]);
      return (
        sum +
        Array.from(protectedDays).filter((d) => d.startsWith(prevMonthKey))
          .length
      );
    }, 0);
    const ratePct = Math.round(
      (prevHabits.reduce((sum, h) => {
        const protectedDays = new Set([
          ...(h.completedDates ?? []),
          ...(h.floorDates ?? []),
        ]);
        const hits = Array.from(protectedDays).filter((d) =>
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
        const floors = h.floorDates ?? [];
        const shields = h.shieldDates ?? [];
        const misses = getHabitEffectiveMissDates({
          completedDates: dates,
          missedDates: h.missedDates,
          floorDates: floors,
          shieldDates: shields,
          createdAt: h.createdAt,
          monthKey: h.monthKey || monthKey,
          todayKey,
        });
        const mHits = dates.filter((d) => d.startsWith(monthKey)).length;
        const mFloors = floors.filter((d) => d.startsWith(monthKey)).length;
        const mMisses = misses.filter((d) => d.startsWith(monthKey)).length;
        const mUrges = (h.urgeSurfs ?? []).filter((u) =>
          u.dateKey.startsWith(monthKey)
        ).length;
        return (
          sum +
          mHits * h.xp +
          mFloors * FIXED_HABIT_FLOOR_XP +
          mUrges * FIXED_URGE_SURF_XP -
          mMisses * FIXED_HABIT_MISS_XP
        );
      }, 0),
    [monthHabits, monthKey, todayKey]
  );

  const todayXp =
    monthHabits
      .filter((h) => h.completedToday)
      .reduce((sum, h) => sum + h.xp, 0) +
    monthHabits.filter((h) => h.floorToday).length * FIXED_HABIT_FLOOR_XP -
    missedTodayCount * FIXED_HABIT_MISS_XP;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addHabit({
      title: newTitle.trim(),
      pillar: effectiveNewPillar,
      targetDaysPerWeek: 6,
      cue: newCue.trim() || undefined,
      habitType: newType,
      floorVersion: newFloor.trim() || undefined,
      phase: newPhase,
      anchorHabitId: newAnchorId || undefined,
      goalId: newGoalId || undefined,
      linkedWorkoutCategory: newWorkoutCat || undefined,
      monthKey: selectedMonth,
    });
    setNewTitle('');
    setNewCue('');
    setNewFloor('');
    setNewAnchorId('');
    setNewGoalId('');
    setNewWorkoutCat('');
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
                id="habits-filter-search"
                name="habitsFilterSearch"
                type="text"
                aria-label="Filter habits"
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
            <span className="h-4 w-px bg-black/10 dark:bg-white/10 mx-1 hidden sm:inline-block" />
            {(['all', 'build', 'break'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize ${
                  typeFilter === t ? 'neu-action' : 'neu-btn text-zeqon-muted'
                }`}
              >
                {t === 'all' ? 'All Loops' : t}
              </button>
            ))}
            {(['all', 'morning', 'work', 'evening'] as const).map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => setPhaseFilter(ph)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize ${
                  phaseFilter === ph ? 'neu-card text-zeqon-accent' : 'neu-btn text-zeqon-muted'
                }`}
              >
                {ph === 'all' ? 'All Phases' : ph === 'work' ? 'Deep Work' : ph}
              </button>
            ))}
            <span
              className="neu-inset rounded-xl px-2.5 py-1 text-[11px] font-semibold text-sky-400 tabular-nums"
              title="Earned 1 per 7-day streak (max 2/month)"
            >
              Shields: {streakShields.available}/{streakShields.earned}
            </span>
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
                return (
                  <HabitRow
                    key={habit.id}
                    habit={habit}
                    rowIdx={rowIdx}
                    isLast={rowIdx === visibleHabits.length - 1}
                    effectiveViewMode={effectiveViewMode}
                    days={effectiveViewMode === 'week' ? rolling7 : monthDays}
                    dateSet={rowMeta?.dateSet ?? EMPTY_DATE_SET}
                    floorSet={rowMeta?.floorSet ?? EMPTY_DATE_SET}
                    shieldSet={rowMeta?.shieldSet ?? EMPTY_DATE_SET}
                    effectiveMissSet={rowMeta?.effectiveMissSet ?? EMPTY_DATE_SET}
                    anchorTitle={
                      habit.anchorHabitId
                        ? habitTitleById.get(habit.anchorHabitId)
                        : undefined
                    }
                    shieldsAvailable={streakShields.available}
                    ratePct={
                      effectiveViewMode === 'week'
                        ? rowMeta?.weekRatePct ?? 0
                        : rowMeta?.monthRatePct ?? 0
                    }
                    pillarList={pillarList}
                    visibleIds={visibleIds}
                    isEditing={editingId === habit.id}
                    editTitle={editTitle}
                    editCue={editCue}
                    editPillar={effectiveEditPillar}
                    isDragged={draggedHabitId === habit.id}
                    isDragOver={dragOverHabitId === habit.id}
                    onEditTitleChange={setEditTitle}
                    onEditCueChange={setEditCue}
                    onEditPillarChange={setEditPillar}
                    onStartEdit={startEdit}
                    onSaveEdit={saveEdit}
                    onCancelEdit={() => setEditingId(null)}
                    onToggleDate={toggleHabitDate}
                    onToggleFloorToday={(id) => toggleHabitFloorDate(id, todayKey)}
                    onToggleShieldToday={(id) => toggleHabitShieldDate(id, todayKey)}
                    onOpenUrgeSurf={setSurfHabit}
                    onToggleMissDate={toggleHabitMissDate}
                    onToggleMissToday={toggleHabitMissToday}
                    onMove={moveHabit}
                    onDelete={deleteHabit}
                    onDragStart={setDraggedHabitId}
                    onDragOver={(id) => {
                      if (draggedHabitId && draggedHabitId !== id) {
                        setDragOverHabitId(id);
                      }
                    }}
                    onDragLeave={(id) => {
                      if (dragOverHabitId === id) setDragOverHabitId(null);
                    }}
                    onDrop={(transferred, targetId) => {
                      const src = draggedHabitId || transferred;
                      if (src && src !== targetId) reorderHabits(src, targetId);
                      setDraggedHabitId(null);
                      setDragOverHabitId(null);
                    }}
                    onDragEnd={() => {
                      setDraggedHabitId(null);
                      setDragOverHabitId(null);
                    }}
                  />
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
          newPillar={effectiveNewPillar}
          newType={newType}
          newFloor={newFloor}
          newPhase={newPhase}
          newAnchorId={newAnchorId}
          newGoalId={newGoalId}
          newWorkoutCat={newWorkoutCat}
          pillarList={pillarList}
          anchorOptions={monthHabits}
          goalOptions={monthGoals}
          onTitleChange={setNewTitle}
          onCueChange={setNewCue}
          onPillarChange={setNewPillar}
          onTypeChange={setNewType}
          onFloorChange={setNewFloor}
          onPhaseChange={setNewPhase}
          onAnchorChange={setNewAnchorId}
          onGoalChange={setNewGoalId}
          onWorkoutCatChange={setNewWorkoutCat}
          onSubmit={handleQuickAdd}
        />
      </div>

      <UrgeSurfModal
        habit={surfHabit}
        onClose={() => setSurfHabit(null)}
        onCompleteSurf={(habitId, durationSec) => logUrgeSurf(habitId, durationSec)}
        onLogTrigger={(habitId, mood, cueNote) => logHabitTrigger(habitId, mood, cueNote)}
      />
    </div>
  );
};
