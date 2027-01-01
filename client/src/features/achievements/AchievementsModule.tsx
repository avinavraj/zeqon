import React, { useMemo, useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { GlossBadge, GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, ProgressTrack } from '../../components/ui/Primitives';
import type { AchievementCategory, AchievementDef } from '../../types/zeqon';

type Rarity = AchievementDef['rarity'];

const CATEGORIES: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'small-wins', label: 'Small Wins' },
  { id: 'habits', label: 'Habits' },
  { id: 'practice', label: 'Body & Flow' },
  { id: 'goals-gaps', label: 'Goals & Gaps' },
  { id: 'squad-xp', label: 'Squad & XP' },
];

const RARITIES: Array<'all' | Rarity> = ['all', 'Common', 'Rare', 'Epic', 'Apex'];

const RARITY_STYLES: Record<Rarity, string> = {
  Common: 'text-zeqon-muted',
  Rare: 'text-zeqon-accent',
  Epic: 'text-zeqon-ink',
  Apex: 'text-zeqon-warm',
};

const RARITY_ORDER: Record<Rarity, number> = {
  Common: 1,
  Rare: 2,
  Epic: 3,
  Apex: 4,
};

export const AchievementsModule: React.FC = () => {
  const { achievementStatuses } = useZeqon();
  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [catFilter, setCatFilter] = useState<'all' | AchievementCategory>('all');
  const [rarityFilter, setRarityFilter] = useState<'all' | Rarity>('all');
  const [query, setQuery] = useState('');

  const { unlockedCount, bonusXpEarned, overallPct, rarityStats } = useMemo(() => {
    const unlockedList = achievementStatuses.filter((a) => a.unlocked);
    const stats: Record<Rarity, { unlocked: number; total: number }> = {
      Common: { unlocked: 0, total: 0 },
      Rare: { unlocked: 0, total: 0 },
      Epic: { unlocked: 0, total: 0 },
      Apex: { unlocked: 0, total: 0 },
    };
    for (const item of achievementStatuses) {
      stats[item.def.rarity].total += 1;
      if (item.unlocked) stats[item.def.rarity].unlocked += 1;
    }
    return {
      unlockedCount: unlockedList.length,
      bonusXpEarned: unlockedList.reduce((s, a) => s + a.def.xpBonus, 0),
      overallPct: Math.round(
        (unlockedList.length / Math.max(1, achievementStatuses.length)) * 100
      ),
      rarityStats: stats,
    };
  }, [achievementStatuses]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return achievementStatuses
      .filter((item) => {
        const statusOk =
          statusFilter === 'all'
            ? true
            : statusFilter === 'unlocked'
              ? item.unlocked
              : !item.unlocked;
        const catOk = catFilter === 'all' || item.def.category === catFilter;
        const rarityOk =
          rarityFilter === 'all' || item.def.rarity === rarityFilter;
        const queryOk =
          !q ||
          item.def.title.toLowerCase().includes(q) ||
          item.def.description.toLowerCase().includes(q);
        return statusOk && catOk && rarityOk && queryOk;
      })
      .sort((a, b) => {
        // Unlocked first (highest rarity), then locked sorted by closest-to-unlock
        if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
        if (a.unlocked) {
          return RARITY_ORDER[b.def.rarity] - RARITY_ORDER[a.def.rarity];
        }
        const aPct = a.progress / Math.max(1, a.max);
        const bPct = b.progress / Math.max(1, b.max);
        if (bPct !== aPct) return bPct - aPct;
        return RARITY_ORDER[a.def.rarity] - RARITY_ORDER[b.def.rarity];
      });
  }, [achievementStatuses, statusFilter, catFilter, rarityFilter, query]);

  return (
    <div>
      <ModuleHeader
        eyebrow="Milestone Trophies"
        title="Achievements"
        subtitle={`${achievementStatuses.length} trophies across every playstyle—from first check-ins and dual-discipline training to 30-day streaks and 10,000 XP.`}
      />

      {/* Mastery Summary + Filters */}
      <div className="liquid-glass rounded-2xl p-4 sm:p-5 mb-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl neu-card flex items-center justify-center flex-shrink-0">
              <GlossBadge name="medal" size={28} tone="primary" />
            </div>
            <div>
              <div className="flex flex-wrap items-baseline gap-2.5">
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

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="neu-inset rounded-xl px-3 py-1.5 flex items-center gap-2 w-48">
              <GlossIcon
                name="search"
                size={13}
                className="text-zeqon-subtle flex-shrink-0"
              />
              <input
                id="achievements-search"
                name="achievementsSearch"
                type="text"
                aria-label="Search trophies"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search trophies..."
                className="w-full bg-transparent text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
              />
            </div>

            <div className="neu-inset rounded-xl p-1 flex gap-1">
              {(['all', 'unlocked', 'locked'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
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
        </div>

        {/* Category & Rarity Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-black/[0.05] dark:border-white/[0.05]">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => {
              const count =
                c.id === 'all'
                  ? achievementStatuses.length
                  : achievementStatuses.filter((a) => a.def.category === c.id)
                      .length;
              return (
                <button
                  key={c.id}
                  type="button"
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

          <div className="flex flex-wrap gap-1.5">
            {RARITIES.map((r) => {
              const active = rarityFilter === r;
              const label =
                r === 'all'
                  ? 'All Tiers'
                  : `${r} ${rarityStats[r].unlocked}/${rarityStats[r].total}`;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRarityFilter(r)}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold tabular-nums transition-colors duration-75 ${
                    active
                      ? 'neu-inset text-zeqon-accent'
                      : r === 'all'
                        ? 'text-zeqon-muted hover:text-zeqon-ink'
                        : `${RARITY_STYLES[r]} opacity-80 hover:opacity-100`
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Achievement Grid */}
      {visible.length === 0 ? (
        <div className="neu-card rounded-2xl p-8 text-center">
          <p className="text-xs font-medium text-zeqon-muted">
            No achievements match your current filters.
          </p>
        </div>
      ) : (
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
      )}
    </div>
  );
};
