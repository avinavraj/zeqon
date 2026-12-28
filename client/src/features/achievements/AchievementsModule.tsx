import React, { useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { AchievementCategory } from '../../types/zeqon';
import { GlossBadge, GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, ProgressTrack } from '../../components/ui/Primitives';

const CATEGORIES: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'small-wins', label: 'Small Wins' },
  { id: 'habits', label: 'Habits' },
  { id: 'practice', label: 'Body & Flow' },
  { id: 'goals-gaps', label: 'Goals & Gaps' },
  { id: 'squad-xp', label: 'Squad & XP' },
];

const RARITY_STYLES: Record<string, string> = {
  Common: 'text-zeqon-muted',
  Rare: 'text-zeqon-accent',
  Epic: 'text-zeqon-ink',
  Apex: 'text-zeqon-warm',
};

export const AchievementsModule: React.FC = () => {
  const { achievementStatuses } = useZeqon();
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [catFilter, setCatFilter] = useState<'all' | AchievementCategory>('all');

  const unlockedList = achievementStatuses.filter((a) => a.unlocked);
  const unlockedCount = unlockedList.length;
  const bonusXpEarned = unlockedList.reduce((s, a) => s + a.def.xpBonus, 0);
  const overallPct = Math.round(
    (unlockedCount / Math.max(1, achievementStatuses.length)) * 100
  );

  const visible = achievementStatuses.filter((item) => {
    const statusOk =
      statusFilter === 'all'
        ? true
        : statusFilter === 'unlocked'
        ? item.unlocked
        : !item.unlocked;
    const catOk = catFilter === 'all' || item.def.category === catFilter;
    return statusOk && catOk;
  });

  return (
    <div>
      <ModuleHeader
        eyebrow="Milestone Trophies"
        title="Achievements"
        subtitle="Every small win counts—from your first habit check-in and practice session to 14-day streaks and #1 squad rank."
      />

      {/* Mastery Summary + Filters */}
      <div className="liquid-glass rounded-2xl p-4 sm:p-5 mb-4 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl neu-card flex items-center justify-center flex-shrink-0">
              <GlossBadge name="medal" size={28} tone="primary" />
            </div>
            <div>
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-bold tracking-tight text-xl text-zeqon-ink tabular-nums">
                  {unlockedCount} / {achievementStatuses.length} Unlocked
                </h2>
                <span className="text-xs font-semibold text-zeqon-accent tabular-nums">
                  +{bonusXpEarned.toLocaleString()} Bonus XP
                </span>
              </div>
              <div className="w-56 max-w-full mt-1.5">
                <ProgressTrack
                  percent={overallPct}
                  color="var(--accent-primary)"
                  height="sm"
                />
              </div>
            </div>
          </div>

          <div className="neu-inset rounded-xl p-1 flex gap-1 self-start sm:self-auto">
            {(['all', 'unlocked', 'locked'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold capitalize ${
                  statusFilter === tab
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-black/[0.05] dark:border-white/[0.05]">
          {CATEGORIES.map((c) => {
            const count =
              c.id === 'all'
                ? achievementStatuses.length
                : achievementStatuses.filter((a) => a.def.category === c.id)
                    .length;
            return (
              <button
                key={c.id}
                onClick={() => setCatFilter(c.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-75 ${
                  catFilter === c.id
                    ? 'neu-action'
                    : 'neu-btn text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                {c.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Achievement Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {visible.map(({ def, unlocked, progress, max }) => {
          const pct = Math.min(
            100,
            Math.round((progress / Math.max(1, max)) * 100)
          );

          return (
            <div
              key={def.id}
              className={`rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors duration-100 ${
                unlocked ? 'neu-card' : 'neu-card opacity-75'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider ${
                      RARITY_STYLES[def.rarity]
                    }`}
                  >
                    {def.rarity}
                  </span>

                  <span
                    className={`px-2 py-0.5 rounded-full neu-inset text-[10.5px] font-semibold tabular-nums ${
                      unlocked ? 'text-zeqon-accent' : 'text-zeqon-muted'
                    }`}
                  >
                    +{def.xpBonus} XP
                  </span>
                </div>

                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      unlocked ? 'neu-card' : 'neu-inset text-zeqon-subtle'
                    }`}
                  >
                    {unlocked ? (
                      <GlossBadge
                        name={def.rarity === 'Apex' ? 'crown' : 'medal'}
                        size={26}
                        tone={def.rarity === 'Apex' ? 'warm' : 'primary'}
                      />
                    ) : (
                      <GlossIcon name="lock" size={16} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-semibold tracking-tight text-sm text-zeqon-ink leading-snug">
                      {def.title}
                    </h3>
                    <p className="text-xs text-zeqon-muted mt-0.5 leading-relaxed">
                      {def.description}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10.5px] font-medium text-zeqon-subtle mb-1 tabular-nums">
                  <span>{unlocked ? 'Unlocked' : 'Progress'}</span>
                  <span>
                    {progress} / {max}
                  </span>
                </div>
                <ProgressTrack
                  percent={pct}
                  color={
                    unlocked
                      ? def.rarity === 'Apex'
                        ? 'var(--accent-secondary)'
                        : 'var(--accent-primary)'
                      : 'var(--text-muted)'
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
