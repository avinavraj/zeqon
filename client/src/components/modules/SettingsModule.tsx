import React from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import { PILLAR_LIST } from '../../data/seedData';
import { LifePillar } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { ModuleHeader } from '../ui/Primitives';

export const SettingsModule: React.FC = () => {
  const { state, updateSettings, resetDemoData } = useZeqon();

  const togglePillar = (pillar: LifePillar) => {
    const active = state.settings.activePillars;
    if (active.includes(pillar)) {
      if (active.length <= 2) return; // keep at least 2 pillars active
      updateSettings({
        activePillars: active.filter((p) => p !== pillar),
      });
    } else {
      updateSettings({ activePillars: [...active, pillar] });
    }
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="System Preferences"
        title="Settings"
        subtitle="Customize your squad identity, active transformation pillars, tactile theme, and Phase 2 Supabase sync readiness."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Identity & Scoring */}
        <div className="xl:col-span-7 space-y-4">
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h2 className="font-serif text-xl text-zeqon-ink">
              Profile & Squad Identity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  value={state.settings.displayName}
                  onChange={(e) =>
                    updateSettings({ displayName: e.target.value })
                  }
                  className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                  Handle
                </label>
                <input
                  type="text"
                  value={state.settings.handle}
                  onChange={(e) => updateSettings({ handle: e.target.value })}
                  className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                  Squad Name (4 Friends)
                </label>
                <input
                  type="text"
                  value={state.settings.squadName}
                  onChange={(e) =>
                    updateSettings({ squadName: e.target.value })
                  }
                  className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                  Daily XP Target
                </label>
                <input
                  type="number"
                  min={50}
                  max={1000}
                  step={10}
                  value={state.settings.dailyXpTarget}
                  onChange={(e) =>
                    updateSettings({ dailyXpTarget: Number(e.target.value) })
                  }
                  className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
                />
              </div>
            </div>
          </div>

          {/* Active Life Pillars */}
          <div className="neu-card rounded-2xl p-4 sm:p-5">
            <h2 className="font-serif text-xl text-zeqon-ink mb-1">
              Active Life Pillars
            </h2>
            <p className="text-xs text-zeqon-muted mb-4">
              Choose which dimensions appear on your Dashboard balance index.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PILLAR_LIST.map((p) => {
                const enabled = state.settings.activePillars.includes(p.id);
                return (
                  <button
                    key={p.id}
                    onClick={() => togglePillar(p.id)}
                    className={`p-3.5 rounded-2xl text-left transition-all ${
                      enabled ? 'liquid-glass' : 'neu-inset opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-zeqon-ink">
                        {p.label}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{
                          backgroundColor: enabled ? p.color : '#94a3b8',
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-zeqon-muted">
                      {p.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Aesthetic, Units & Phase 2 Supabase Card */}
        <div className="xl:col-span-5 space-y-4">
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h2 className="font-serif text-xl text-zeqon-ink">
              Surface & Units
            </h2>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-zeqon-ink">
                  Neumorphic Surface Mode
                </p>
                <p className="text-xs text-zeqon-muted">
                  Switch between Mineral Ceramic & Obsidian Glass
                </p>
              </div>
              <button
                onClick={() =>
                  updateSettings({
                    theme: state.settings.theme === 'light' ? 'dark' : 'light',
                  })
                }
                className="neu-btn px-4 py-2 rounded-2xl text-xs font-semibold flex items-center gap-2 text-zeqon-ink"
              >
                {state.settings.theme === 'light' ? (
                  <>
                    <GlossIcon name="moon" size={15} className="text-zeqon-accent" /> Obsidian
                  </>
                ) : (
                  <>
                    <GlossIcon name="sun" size={15} className="text-zeqon-warm" /> Mineral
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/5">
              <div>
                <p className="text-sm font-semibold text-zeqon-ink">
                  Primary Practice
                </p>
                <p className="text-xs text-zeqon-muted">
                  Default discipline in Workout Logger
                </p>
              </div>
              <div className="neu-inset rounded-xl p-1 flex gap-1">
                {(['both', 'calisthenics', 'yoga'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => updateSettings({ primaryPractice: mode })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                      state.settings.primaryPractice === mode
                        ? 'neu-card text-zeqon-accent'
                        : 'text-zeqon-muted'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Phase 2 Supabase Readiness */}
          <div className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GlossIcon name="database" size={16} className="text-zeqon-accent" />
                <h2 className="font-serif text-xl text-zeqon-ink">
                  Phase 2: Supabase Sync
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-full neu-inset text-zeqon-accent text-[10px] font-bold uppercase">
                Scaffold Ready
              </span>
            </div>

            <p className="text-xs text-zeqon-muted leading-relaxed">
              Phase 1 runs live in your browser with local persistence so you can
              test the full 8-module loop. In Phase 2, we’ll wire Supabase Auth,
              Postgres tables, Row-Level Security, and real-time 4-friend squad
              sync.
            </p>

            <div className="space-y-2 pt-1 text-xs">
              <div className="neu-inset rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-zeqon-muted flex items-center gap-2">
                  <GlossIcon name="shield-check" size={15} className="text-zeqon-accent" />
                  Supabase Auth & RLS
                </span>
                <span className="font-semibold text-zeqon-ink">Phase 2</span>
              </div>
              <div className="neu-inset rounded-2xl px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-zeqon-muted">Express API Scaffold</span>
                <span className="font-semibold text-zeqon-accent">
                  server/src/index.js
                </span>
              </div>
            </div>

            <button
              onClick={resetDemoData}
              className="mt-2 w-full neu-btn py-2.5 rounded-2xl text-xs font-semibold text-zeqon-warm flex items-center justify-center gap-2"
            >
              <GlossIcon name="refresh" size={14} />
              Reset Local Demo Baseline
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
