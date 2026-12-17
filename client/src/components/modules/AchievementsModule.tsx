import React, { useState } from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import { GlossBadge } from '../icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../ui/Primitives';

const RARITY_STYLES: Record<string, string> = {
  Common: 'text-zeqon-muted',
  Rare: 'text-zeqon-accent',
  Epic: 'text-zeqon-accent',
  Apex: 'text-zeqon-warm',
};

export const AchievementsModule: React.FC = () => {
  const { achievementStatuses } = useZeqon();
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const unlockedCount = achievementStatuses.filter((a) => a.unlocked).length;
  const visible = achievementStatuses.filter((item) => {
    if (filter === 'unlocked') return item.unlocked;
    if (filter === 'locked') return !item.unlocked;
    return true;
  });

  return (
    <div>
      <ModuleHeader
        eyebrow="Milestone Trophies"
        title="Achievements"
        subtitle="Badges unlock automatically from real habits, workouts, closed gaps, and squad rank."
      />

      <div className="liquid-glass rounded-2xl p-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl neu-card flex items-center justify-center">
            <GlossBadge name="medal" size={28} tone="primary" />
          </div>
          <div>
            <h2 className="font-serif text-xl text-zeqon-ink tabular-nums">
              {unlockedCount} of {achievementStatuses.length} Unlocked
            </h2>
            <p className="text-xs text-zeqon-muted">
              Complete actions across modules to unlock higher-tier trophies.
            </p>
          </div>
        </div>

        <div className="neu-inset rounded-2xl p-1 flex gap-1 self-start sm:self-auto">
          {(['all', 'unlocked', 'locked'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                filter === tab
                  ? 'neu-card text-zeqon-accent'
                  : 'text-zeqon-muted'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {visible.map(({ def, unlocked, progress, max }) => {
          const pct = Math.min(
            100,
            Math.round((progress / Math.max(1, max)) * 100)
          );

          return (
            <div
              key={def.id}
              className={`rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all ${
                unlocked ? 'liquid-glass' : 'neu-card opacity-85'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      RARITY_STYLES[def.rarity]
                    }`}
                  >
                    {def.rarity} Tier
                  </span>

                  <div className="flex items-center gap-2">
                    {def.pillar && <PillarBadge pillar={def.pillar} compact />}
                    <span className="px-2.5 py-0.5 rounded-full neu-inset text-[11px] font-semibold text-zeqon-accent tabular-nums">
                      +{def.xpBonus} XP
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl neu-inset flex items-center justify-center flex-shrink-0">
                    <GlossBadge
                      name={unlocked ? 'medal' : 'lock'}
                      size={30}
                      tone={unlocked ? 'primary' : 'warm'}
                    />
                  </div>

                  <div>
                    <h3 className="font-serif text-lg text-zeqon-ink">
                      {def.title}
                    </h3>
                    <p className="text-xs text-zeqon-muted mt-0.5 leading-relaxed">
                      {def.description}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-medium text-zeqon-subtle mb-1.5 tabular-nums">
                  <span>{unlocked ? 'Unlocked' : 'Progress'}</span>
                  <span>
                    {progress} / {max}
                  </span>
                </div>
                <ProgressTrack
                  percent={pct}
                  color={
                    unlocked
                      ? 'var(--accent-secondary)'
                      : 'var(--accent-primary)'
                  }
                  height="sm"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
