import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  addDaysToKey,
  formatMonthKeyLabel,
  shiftMonthKey,
} from '../../../../shared/dateUtils';
import { useClock } from '../../hooks/useClock';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { DetectedGap, LifePillar, ModuleId } from '../../types/zeqon';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../../components/ui/Primitives';

const safeTargetDenominator = (target: number) => Math.max(0.001, target);

interface GapsModuleProps {
  onNavigate?: (id: ModuleId) => void;
}

export const GapsModule: React.FC<GapsModuleProps> = ({ onNavigate }) => {
  const { state, pillarList, detectedGaps, correlationInsights } = useZeqonData();
  const {
    updateBenchmark,
    addBenchmark,
    copyBenchmarksFromMonth,
    deleteBenchmark,
    addTodo,
    addHabit,
    toggleHabitFloorDate,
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
  const prevMonthKey = useMemo(
    () => shiftMonthKey(selectedMonth, -1),
    [selectedMonth]
  );
  const monthBenchmarks = useMemo(
    () =>
      state.benchmarks.filter(
        (b) => (b.monthKey || EPOCH_MONTH_KEY) === selectedMonth
      ),
    [state.benchmarks, selectedMonth]
  );
  const prevMonthBenchmarkCount = useMemo(
    () =>
      state.benchmarks.filter(
        (b) => (b.monthKey || EPOCH_MONTH_KEY) === prevMonthKey
      ).length,
    [state.benchmarks, prevMonthKey]
  );
  const monthLabel = formatMonthKeyLabel(selectedMonth);

  const [showAdd, setShowAdd] = useState(false);
  const [metric, setMetric] = useState('');
  const [pillar, setPillar] = useState<LifePillar>(
    () => pillarList[0]?.id ?? 'physical'
  );
  const [unit, setUnit] = useState('hrs');
  const [current, setCurrent] = useState(0);
  const [target, setTarget] = useState(10);
  const [actionStep, setActionStep] = useState('');
  const [goalId, setGoalId] = useState('');

  const monthGoals = useMemo(
    () =>
      state.goals.filter(
        (g) => (g.monthKey || EPOCH_MONTH_KEY) === selectedMonth
      ),
    [state.goals, selectedMonth]
  );

  const handleScheduleTomorrow = (gap: DetectedGap) => {
    const tomorrow = addDaysToKey(todayKey, 1);
    addTodo({
      title: `Recover: ${gap.title.replace(/^[^:]+:\s*/, '')}`,
      horizon: 'daily',
      pillar: gap.pillar,
      priority: gap.severity === 'high' ? 'high' : 'medium',
      dueDate: tomorrow,
      notes: gap.suggestedFix,
      goalId: gap.source === 'goal' ? gap.entityId : undefined,
      monthKey: tomorrow.slice(0, 7),
    });
  };

  const handleTurnIntoHabit = (gap: DetectedGap) => {
    const bench = state.benchmarks.find((b) => b.id === gap.entityId);
    const title = bench ? `Daily step: ${bench.metric}` : gap.title.replace(/^[^:]+:\s*/, '');
    addHabit({
      title: title.slice(0, 100),
      pillar: gap.pillar,
      targetDaysPerWeek: 6,
      cue: bench?.actionStep ? bench.actionStep.slice(0, 60) : undefined,
      goalId: bench?.goalId,
      monthKey: currentMonthKey,
      habitType: 'build',
      phase: 'anytime',
    });
  };

  const avgAlignment =
    monthBenchmarks.length > 0
      ? Math.round(
          monthBenchmarks.reduce(
            (acc, b) =>
              acc +
              Math.min(100, (b.current / safeTargetDenominator(b.target)) * 100),
            0
          ) / monthBenchmarks.length
        )
      : 0;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!metric.trim()) return;
    addBenchmark({
      pillar: pillarList.some((p) => p.id === pillar)
        ? pillar
        : pillarList[0]?.id ?? 'physical',
      metric: metric.trim(),
      unit: unit.trim() || 'pts',
      current: Math.max(0, Number(current) || 0),
      target: Math.max(0.5, Number(target) || 10),
      actionStep:
        actionStep.trim() ||
        'Take one small daily step to close this gap.',
      monthKey: selectedMonth,
      goalId: goalId || undefined,
    });
    setMetric('');
    setActionStep('');
    setGoalId('');
    setCurrent(0);
    setTarget(10);
    setShowAdd(false);
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Weak-Spot Radar"
        title="Gaps"
        subtitle="Track where you are vs. where you want to be, and see which habits or workouts are slipping."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthNavigator
              monthKey={selectedMonth}
              onChange={setSelectedMonth}
            />
            <button
              onClick={() => setShowAdd((v) => !v)}
              className="neu-action px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2"
            >
              <GlossIcon name={showAdd ? 'close' : 'plus'} size={14} />
              {showAdd ? 'Close' : 'Add Target'}
            </button>
          </div>
        }
      />

      {/* Simple Overview Strip */}
      <div className="liquid-glass rounded-2xl p-4 sm:p-5 mb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-subtle mb-0.5">
            Personal Target Progress
          </p>
          <h2 className="font-bold tracking-tight text-xl sm:text-2xl text-zeqon-ink">
            {monthBenchmarks.length === 0
              ? `No targets set for ${monthLabel}`
              : `${avgAlignment}% closer to your targets`}
          </h2>
          <p className="text-xs text-zeqon-muted mt-0.5">
            {detectedGaps.length === 0
              ? 'Everything looks solid right now.'
              : `${detectedGaps.length} ${
                  detectedGaps.length === 1 ? 'area needs' : 'areas need'
                } attention this week.`}
          </p>
        </div>
        <div className="w-full md:w-64">
          <ProgressTrack
            percent={avgAlignment}
            color="var(--accent-primary)"
          />
        </div>
      </div>

      {/* Add New Target Form */}
      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="neu-card rounded-2xl p-4 sm:p-5 mb-4 grid grid-cols-1 md:grid-cols-12 gap-3.5"
        >
          <div className="md:col-span-4">
            <label htmlFor="gap-metric-input" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              What do you want to measure?
            </label>
            <input
              id="gap-metric-input"
              name="gapMetric"
              type="text"
              required
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              placeholder="e.g., Deep Work Hours / Week"
              className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="gap-pillar-select" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Pillar
            </label>
            <select
              id="gap-pillar-select"
              name="gapPillar"
              value={pillar}
              onChange={(e) => setPillar(e.target.value as LifePillar)}
              className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
            >
              {pillarList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-1">
            <label htmlFor="gap-unit-input" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Unit
            </label>
            <input
              id="gap-unit-input"
              name="gapUnit"
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="hrs"
              className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="gap-current-input" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Where I Am
            </label>
            <input
              id="gap-current-input"
              name="gapCurrent"
              type="number"
              min={0}
              step={0.5}
              value={current}
              onChange={(e) => setCurrent(Number(e.target.value))}
              className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="gap-target-input" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Target Goal
            </label>
            <input
              id="gap-target-input"
              name="gapTarget"
              type="number"
              min={0.5}
              step={0.5}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
            />
          </div>

          <div className="md:col-span-6">
            <label htmlFor="gap-action-input" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Next Step to Close It
            </label>
            <input
              id="gap-action-input"
              name="gapActionStep"
              type="text"
              value={actionStep}
              onChange={(e) => setActionStep(e.target.value)}
              placeholder="e.g., Block 1 hour every morning before checking messages"
              className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="gap-goal-select" className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Link Goal (Optional)
            </label>
            <select
              id="gap-goal-select"
              name="gapGoalId"
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
            >
              <option value="">No linked goal</option>
              {monthGoals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-xs font-bold neu-action"
            >
              Save Target
            </button>
          </div>
        </form>
      )}

      {/* Correlation Insights Strip */}
      {correlationInsights.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
          {correlationInsights.map((ins) => (
            <div
              key={ins.id}
              className="neu-card rounded-2xl p-3.5 flex items-start gap-2.5"
            >
              <span
                className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${
                  ins.tone === 'positive'
                    ? 'bg-zeqon-accent'
                    : ins.tone === 'warning'
                      ? 'bg-zeqon-warm'
                      : 'bg-zeqon-subtle'
                }`}
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-zeqon-ink">{ins.title}</p>
                <p className="text-[11px] text-zeqon-muted mt-0.5 leading-relaxed">
                  {ins.detail}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Personal Targets (Now vs Target) */}
        <div className="xl:col-span-7 space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <GlossIcon
                name="sliders"
                size={15}
                className="text-zeqon-accent"
              />
              <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                Where You Are vs. Target
              </h3>
            </div>
            <p className="text-xs text-zeqon-muted mt-0.5">
              Tap + or − as you improve to close each gap.
            </p>
          </div>

          {monthBenchmarks.length === 0 && (
            <div className="neu-card rounded-2xl p-6 text-center space-y-2.5">
              <p className="font-semibold tracking-tight text-base text-zeqon-ink">
                No personal targets for {monthLabel}
              </p>
              <p className="text-xs text-zeqon-muted max-w-md mx-auto">
                Each month keeps its own isolated snapshot so updating targets
                here never overwrites previous months.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {prevMonthBenchmarkCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      copyBenchmarksFromMonth(prevMonthKey, selectedMonth)
                    }
                    className="neu-btn px-4 py-2 rounded-xl text-xs font-semibold text-zeqon-accent"
                  >
                    Carry Over {prevMonthBenchmarkCount} from{' '}
                    {formatMonthKeyLabel(prevMonthKey)}
                  </button>
                )}
                <button
                  onClick={() => setShowAdd(true)}
                  className="neu-action px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <GlossIcon name="plus" size={13} />
                  Add First Target
                </button>
              </div>
            </div>
          )}

          {monthBenchmarks.map((b) => {
            const pct = Math.min(
              100,
              Math.round((b.current / safeTargetDenominator(b.target)) * 100)
            );
            const deficit = Math.max(0, Number((b.target - b.current).toFixed(2)));
            const step = b.target >= 20 ? 1 : b.target < 2 ? 0.1 : 0.5;
            const closed = deficit === 0;

            return (
              <div
                key={b.id}
                className="neu-card rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <PillarBadge pillar={b.pillar} compact />
                    <h4 className="text-sm font-bold text-zeqon-ink mt-1.5">
                      {b.metric}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full neu-inset text-[10.5px] font-semibold tabular-nums ${
                        closed ? 'text-zeqon-accent' : 'text-zeqon-warm'
                      }`}
                    >
                      {closed
                        ? 'Target Reached'
                        : `${deficit} ${b.unit} left`}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteBenchmark(b.id)}
                      className="p-1.5 rounded-lg text-zeqon-subtle hover:text-zeqon-warm"
                      title="Delete target"
                    >
                      <GlossIcon name="trash" size={13} />
                    </button>
                  </div>
                </div>

                <ProgressTrack
                  percent={pct}
                  color={closed ? 'var(--accent-primary)' : undefined}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                  <p className="text-xs text-zeqon-muted flex items-center gap-1.5">
                    <GlossIcon
                      name="arrow-up"
                      size={13}
                      className="text-zeqon-accent flex-shrink-0"
                    />
                    {b.actionStep}
                  </p>

                  {/* Clear Stepper instead of unlabeled slider */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateBenchmark(
                          b.id,
                          Math.max(0, Number((b.current - step).toFixed(2)))
                        )
                      }
                      className="w-7 h-7 rounded-lg neu-btn text-xs font-bold text-zeqon-ink flex items-center justify-center"
                      aria-label={`Decrease ${b.metric}`}
                    >
                      −
                    </button>
                    <div className="neu-inset rounded-lg px-2.5 py-1 text-xs font-semibold text-zeqon-ink tabular-nums">
                      {b.current} / {b.target} {b.unit}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateBenchmark(b.id, Number((b.current + step).toFixed(2)))
                      }
                      className="w-7 h-7 rounded-lg neu-btn text-xs font-bold text-zeqon-ink flex items-center justify-center"
                      aria-label={`Increase ${b.metric}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: What's Slipping (Auto-Detected from Habits, Workouts, Targets) */}
        <div className="xl:col-span-5 space-y-3">
          <div>
            <div className="flex items-center gap-2">
              <GlossIcon
                name="chart-line"
                size={15}
                className="text-zeqon-warm"
              />
              <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                What’s Slipping
              </h3>
            </div>
            <p className="text-xs text-zeqon-muted mt-0.5">
              Spotted automatically from missed habits, skipped practice, or open targets.
            </p>
          </div>

          {selectedMonth !== currentMonthKey ? (
            <div className="liquid-glass rounded-2xl p-6 text-center space-y-1.5">
              <p className="font-semibold tracking-tight text-base text-zeqon-ink">
                Live Radar Tracks {formatMonthKeyLabel(currentMonthKey)}
              </p>
              <p className="text-xs text-zeqon-muted leading-relaxed">
                Switch back to {formatMonthKeyLabel(currentMonthKey)} to inspect active habit drifts, target deficits, and workout gaps.
              </p>
            </div>
          ) : detectedGaps.length === 0 ? (
            <div className="liquid-glass rounded-2xl p-6 text-center space-y-1.5">
              <p className="font-semibold tracking-tight text-base text-zeqon-ink">
                All Clear
              </p>
              <p className="text-xs text-zeqon-muted leading-relaxed">
                {state.habits.filter((h) => (h.monthKey || EPOCH_MONTH_KEY) === selectedMonth).length === 0 &&
                state.workouts.filter((w) => w.dateISO.startsWith(selectedMonth)).length === 0 &&
                monthBenchmarks.length === 0
                  ? 'Add habits, log workouts, or set a target on the left—anything falling behind will show up here automatically.'
                  : 'No consistency leaks detected right now. Keep showing up.'}
              </p>
            </div>
          ) : (
            detectedGaps.map((gap) => {
              const linkedHabit =
                gap.source === 'habit' && gap.entityId
                  ? state.habits.find((h) => h.id === gap.entityId)
                  : undefined;
              const actionTarget: ModuleId | null =
                gap.source === 'habit' || gap.source === 'trigger'
                  ? 'habits'
                  : gap.source === 'workout'
                    ? 'workouts'
                    : gap.source === 'goal'
                      ? 'goals'
                      : null;
              const actionLabel =
                gap.source === 'habit'
                  ? 'Open Habits'
                  : gap.source === 'trigger'
                    ? 'Urge Surf'
                    : gap.source === 'workout'
                      ? 'Log Practice'
                      : gap.source === 'goal'
                        ? 'Open Goals'
                        : null;

              return (
                <div
                  key={gap.id}
                  className="liquid-glass rounded-2xl p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <PillarBadge pillar={gap.pillar} compact />
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider neu-inset ${
                        gap.severity === 'high'
                          ? 'text-zeqon-warm'
                          : 'text-zeqon-muted'
                      }`}
                    >
                      {gap.severity} priority
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-zeqon-ink">
                    {gap.title}
                  </h4>
                  <p className="text-xs text-zeqon-muted">{gap.detail}</p>

                  <div className="neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink">
                    <span className="font-semibold text-zeqon-muted">
                      Next step:{' '}
                    </span>
                    {gap.suggestedFix}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {actionTarget && actionLabel && onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate(actionTarget)}
                        className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-accent inline-flex items-center gap-1.5"
                      >
                        {actionLabel}
                        <GlossIcon name="arrow-right" size={12} />
                      </button>
                    )}
                    {(gap.source === 'habit' || gap.source === 'goal' || gap.source === 'pillar') && (
                      <button
                        type="button"
                        onClick={() => handleScheduleTomorrow(gap)}
                        className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink inline-flex items-center gap-1"
                      >
                        + Schedule Tomorrow
                      </button>
                    )}
                    {gap.source === 'pillar' && (
                      <button
                        type="button"
                        onClick={() => handleTurnIntoHabit(gap)}
                        className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink inline-flex items-center gap-1"
                      >
                        + Make Daily Habit
                      </button>
                    )}
                    {linkedHabit?.floorVersion && !linkedHabit.completedToday && !linkedHabit.floorToday && (
                      <button
                        type="button"
                        onClick={() => toggleHabitFloorDate(linkedHabit.id, todayKey)}
                        className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-accent inline-flex items-center gap-1"
                      >
                        Floor Rep (+10 XP)
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
