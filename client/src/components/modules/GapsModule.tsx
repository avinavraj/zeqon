import React, { useState } from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import { PILLAR_LIST, PILLARS } from '../../data/seedData';
import { LifePillar } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../ui/Primitives';

export const GapsModule: React.FC = () => {
  const { state, detectedGaps, updateBenchmark, addBenchmark } = useZeqon();
  const [showAdd, setShowAdd] = useState(false);

  const [metric, setMetric] = useState('');
  const [pillar, setPillar] = useState<LifePillar>('skill');
  const [unit, setUnit] = useState('hrs');
  const [current, setCurrent] = useState(2);
  const [target, setTarget] = useState(8);
  const [actionStep, setActionStep] = useState('');

  const avgAlignment =
    state.benchmarks.length > 0
      ? Math.round(
          state.benchmarks.reduce(
            (acc, b) => acc + Math.min(100, (b.current / Math.max(1, b.target)) * 100),
            0
          ) / state.benchmarks.length
        )
      : 100;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!metric.trim()) return;
    addBenchmark({
      pillar,
      metric: metric.trim(),
      unit: unit.trim() || 'pts',
      current: Number(current) || 0,
      target: Math.max(1, Number(target) || 10),
      actionStep:
        actionStep.trim() || 'Schedule a daily 30-minute block to close the delta.',
    });
    setMetric('');
    setActionStep('');
    setShowAdd(false);
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Dual-Engine Diagnostics"
        title="Gaps & Leaks"
        subtitle="Compare your Current Self vs. Target Self while Zeqon auto-scans your habits, workouts, and pillars for consistency leaks."
        actions={
          <button
            onClick={() => setShowAdd((v) => !v)}
            className="neu-btn px-4 py-2.5 rounded-2xl text-xs font-semibold text-zeqon-accent flex items-center gap-2"
          >
            <GlossIcon name="plus" size={15} />
            {showAdd ? 'Close' : 'Add Benchmark'}
          </button>
        }
      />

      {/* Alignment Overview Banner */}
      <div className="liquid-glass rounded-2xl p-4 sm:p-5 mb-4 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-accent mb-0.5">
              Target-Self Alignment
            </p>
            <h2 className="font-serif text-xl sm:text-2xl text-zeqon-ink">
              {avgAlignment}% aligned with your Target Self
            </h2>
            <p className="text-xs text-zeqon-muted mt-1">
              {detectedGaps.length} active consistency{' '}
              {detectedGaps.length === 1 ? 'leak' : 'leaks'} detected across your
              live execution logs.
            </p>
          </div>
          <div className="w-full md:w-72">
            <ProgressTrack percent={avgAlignment} color="var(--accent-primary)" />
          </div>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="neu-card rounded-2xl p-4 sm:p-5 mb-4 grid grid-cols-1 md:grid-cols-12 gap-3.5"
        >
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Benchmark Metric
            </label>
            <input
              type="text"
              required
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              placeholder="e.g., Cold Outreach Calls / Week"
              className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Pillar
            </label>
            <select
              value={pillar}
              onChange={(e) => setPillar(e.target.value as LifePillar)}
              className="w-full neu-inset rounded-2xl px-3.5 py-2.5 text-sm text-zeqon-ink outline-none"
            >
              {PILLAR_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Unit
            </label>
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="w-full neu-inset rounded-2xl px-3 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Current
            </label>
            <input
              type="number"
              min={0}
              step={0.5}
              value={current}
              onChange={(e) => setCurrent(Number(e.target.value))}
              className="w-full neu-inset rounded-2xl px-3 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Target
            </label>
            <input
              type="number"
              min={1}
              step={0.5}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className="w-full neu-inset rounded-2xl px-3 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>

          <div className="md:col-span-9">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Concrete Action to Close Gap
            </label>
            <input
              type="text"
              value={actionStep}
              onChange={(e) => setActionStep(e.target.value)}
              placeholder="e.g., Block 09:00–10:00 Mon/Wed/Fri exclusively for outreach"
              className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              className="w-full py-2.5 rounded-2xl text-xs font-bold neu-action"
            >
              Save Benchmark
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Engine 1: Current Self vs Target Self */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <GlossIcon name="sliders" size={16} className="text-zeqon-accent" />
            <h3 className="font-serif text-xl text-zeqon-ink">
              Current vs. Target Self
            </h3>
          </div>

          {state.benchmarks.map((b) => {
            const pct = Math.min(
              100,
              Math.round((b.current / Math.max(1, b.target)) * 100)
            );
            const deficit = Math.max(0, +(b.target - b.current).toFixed(1));
            const pColor = PILLARS[b.pillar].color;

            return (
              <div
                key={b.id}
                className="neu-card rounded-2xl p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <PillarBadge pillar={b.pillar} compact />
                    <h4 className="text-sm font-bold text-zeqon-ink mt-2">
                      {b.metric}
                    </h4>
                  </div>

                  <div className="text-right">
                    <span className="text-lg font-bold text-zeqon-ink">
                      {b.current}
                    </span>
                    <span className="text-xs text-zeqon-subtle">
                      {' '}
                      / {b.target} {b.unit}
                    </span>
                    <p
                      className="text-[11px] font-bold tabular-nums"
                      style={{
                        color:
                          deficit === 0
                            ? 'var(--accent-primary)'
                            : 'var(--accent-secondary)',
                      }}
                    >
                      {deficit === 0
                        ? 'Target Closed'
                        : `-${deficit} ${b.unit} gap`}
                    </p>
                  </div>
                </div>

                <ProgressTrack percent={pct} color={pColor} />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-zeqon-muted flex items-center gap-1.5">
                    <GlossIcon name="arrow-up" size={14} className="text-zeqon-accent flex-shrink-0" />
                    {b.actionStep}
                  </p>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(b.target, b.current)}
                      step={b.target >= 20 ? 1 : 0.5}
                      value={b.current}
                      onChange={(e) =>
                        updateBenchmark(b.id, Number(e.target.value))
                      }
                      className="w-28 accent-slate-600 cursor-pointer"
                      aria-label={`Adjust ${b.metric}`}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Engine 2: Auto-Detected Consistency Leaks */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center gap-2 mb-1">
            <GlossIcon name="chart-line" size={16} className="text-zeqon-warm" />
            <h3 className="font-serif text-xl text-zeqon-ink">
              Auto-Detected Leaks
            </h3>
          </div>

          {detectedGaps.length === 0 ? (
            <div className="liquid-glass rounded-[26px] p-6 text-center">
              <p className="font-serif text-lg text-zeqon-accent">
                Zero Leaks Detected
              </p>
              <p className="text-xs text-zeqon-muted mt-1">
                Your habits, workouts, and target benchmarks are all holding
                above threshold.
              </p>
            </div>
          ) : (
            detectedGaps.map((gap) => (
              <div
                key={gap.id}
                className="liquid-glass rounded-2xl p-4 space-y-2"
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
                    <GlossIcon name="activity" size={12} />
                    {gap.severity} leak
                  </span>
                </div>

                <h4 className="text-sm font-bold text-zeqon-ink">{gap.title}</h4>
                <p className="text-xs text-zeqon-muted">{gap.detail}</p>
                <div className="neu-inset rounded-2xl px-3.5 py-2.5 text-xs font-medium text-zeqon-ink">
                  <span className="font-bold text-zeqon-accent">Fix: </span>
                  {gap.suggestedFix}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
