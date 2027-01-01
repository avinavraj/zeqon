import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { WorkoutSession } from '../../types/zeqon';
import type { SkillTier } from './skillTreesData';
import { TOTAL_YOGA_NODES, YOGA_TRACKS, type YogaNode } from './yogaTreesData';

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const TIER_FILTERS: ReadonlyArray<{ id: 'all' | SkillTier; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Interm.' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'elite', label: 'Elite' },
];

const TIER_BADGE: Record<SkillTier, string> = {
  beginner: 'text-zeqon-accent bg-zeqon-accent/10',
  intermediate: 'text-sky-400 bg-sky-400/10',
  advanced: 'text-amber-400 bg-amber-400/10',
  elite: 'text-purple-400 bg-purple-400/10',
};

export const YogaTreesDrawer: React.FC<{
  open: boolean;
  workouts: WorkoutSession[];
  onClose: () => void;
  onInspectPose: (query: string) => void;
  onLogPose?: (name: string, unit: 'reps' | 'sec' | 'min') => void;
}> = ({ open, workouts, onClose, onInspectPose, onLogPose }) => {
  const [trackId, setTrackId] = useState<string>('vinyasa');
  const [tierFilter, setTierFilter] = useState<'all' | SkillTier>('all');
  const [query, setQuery] = useState('');

  const bestByName = useMemo(() => {
    const map = new Map<string, { value: number; unit: string }>();
    for (const wo of workouts) {
      for (const ex of wo.exercises) {
        let peak = 0;
        if (ex.setEntries && ex.setEntries.length > 0) {
          const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
          if (done.length === 0) continue;
          for (const s of done) {
            if (s.value > peak) peak = s.value;
          }
        } else {
          peak = ex.amount;
        }
        if (peak <= 0) continue;
        const key = `${normalizeName(ex.name)}::${ex.unit}`;
        const prev = map.get(key);
        if (!prev || peak > prev.value) {
          map.set(key, { value: peak, unit: ex.unit });
        }
      }
    }
    return map;
  }, [workouts]);

  const getNodeBest = useMemo(
    () => (node: YogaNode) => {
      // Match strictly by exact name/unique alias + matching unit (avoids cross-node Sanskrit collisions & sec/min mismatch)
      const candidates = [node.name, ...(node.aliases ?? [])].map(normalizeName);
      for (const name of candidates) {
        const hit = bestByName.get(`${name}::${node.unit}`);
        if (hit) return hit;
      }
      return null;
    },
    [bestByName]
  );

  const overallStats = useMemo(() => {
    let mastered = 0;
    for (const t of YOGA_TRACKS) {
      for (const n of t.nodes) {
        const best = getNodeBest(n);
        if (best && best.value >= n.targetValue) mastered += 1;
      }
    }
    return { mastered };
  }, [getNodeBest]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const matches: Array<{ node: YogaNode; trackLabel: string }> = [];
    for (const t of YOGA_TRACKS) {
      for (const n of t.nodes) {
        if (tierFilter !== 'all' && n.tier !== tierFilter) continue;
        // Search strictly against pose name, Sanskrit name, cue, and aliases
        const hay = `${n.name} ${n.sanskrit ?? ''} ${n.cue ?? ''} ${(n.aliases ?? []).join(' ')}`.toLowerCase();
        if (hay.includes(q)) {
          matches.push({ node: n, trackLabel: t.shortLabel });
        }
      }
    }
    return matches;
  }, [query, tierFilter]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(open, onClose, dialogRef);

  if (!open) return null;

  const track = YOGA_TRACKS.find((t) => t.id === trackId) ?? YOGA_TRACKS[0];
  const isSearching = searchResults !== null;
  const visibleEntries = isSearching
    ? searchResults
    : (tierFilter === 'all'
        ? track.nodes
        : track.nodes.filter((n) => n.tier === tierFilter)
      ).map((node) => ({ node, trackLabel: track.shortLabel }));

  const trackMastered = track.nodes.filter((n) => {
    const b = getNodeBest(n);
    return b && b.value >= n.targetValue;
  }).length;

  return createPortal(
    <div className="fixed inset-0 h-[100dvh] z-[115] flex justify-end">
      <div
        className="fixed inset-0 bg-black/50 animate-fade-in"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Yoga asana trees"
        className="relative z-10 w-full md:max-w-xl h-full bg-zeqon-base border-l border-black/[0.08] dark:border-white/[0.08] flex flex-col animate-enter"
      >
        {/* Header */}
        <div
          className="px-4 sm:px-5 pb-3 border-b border-black/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-3 flex-shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              {YOGA_TRACKS.length} Paths · {TOTAL_YOGA_NODES} Asanas &amp; Breath ·{' '}
              {overallStats.mastered} Mastered
            </p>
            <h2 className="text-base font-semibold text-zeqon-ink">
              Yoga Asana Trees
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl neu-btn flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink flex-shrink-0"
            aria-label="Close yoga asana trees"
          >
            <GlossIcon name="close" size={15} />
          </button>
        </div>

        {/* Cross-track search */}
        <div className="px-4 sm:px-5 pt-2.5 pb-2 flex-shrink-0">
          <div className="min-h-[38px] neu-inset rounded-xl px-3 flex items-center gap-2">
            <GlossIcon name="search" size={14} className="text-zeqon-subtle flex-shrink-0" />
            <input
              id="yoga-tree-search"
              name="yogaTreeSearch"
              type="text"
              aria-label="Search yoga poses and breathwork"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search pigeon, bakasana, wheel, pranayama..."
              className="flex-1 bg-transparent text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear yoga search"
                className="text-zeqon-subtle hover:text-zeqon-ink p-1"
              >
                <GlossIcon name="close" size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Track tabs */}
        {!isSearching && (
          <div className="px-4 sm:px-5 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.06] flex gap-1.5 overflow-x-auto flex-shrink-0">
            {YOGA_TRACKS.map((t) => {
              const active = t.id === track.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrackId(t.id)}
                  className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-colors flex-shrink-0 ${
                    active
                      ? 'neu-card text-zeqon-accent border border-zeqon-accent/35'
                      : 'text-zeqon-muted hover:text-zeqon-ink'
                  }`}
                >
                  {t.shortLabel}
                </button>
              );
            })}
          </div>
        )}

        {/* Tier filter pills */}
        <div className="px-4 sm:px-5 py-2 border-b border-black/[0.05] dark:border-white/[0.05] flex items-center gap-1 overflow-x-auto flex-shrink-0">
          {TIER_FILTERS.map((tf) => (
            <button
              key={tf.id}
              type="button"
              onClick={() => setTierFilter(tf.id)}
              className={`min-h-[28px] px-2.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap transition-colors ${
                tierFilter === tf.id
                  ? 'bg-black/[0.08] dark:bg-white/[0.11] text-zeqon-ink'
                  : 'text-zeqon-subtle hover:text-zeqon-ink'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {/* Timeline */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <div className="flex items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zeqon-ink">
                {isSearching
                  ? `Search Results (${visibleEntries.length})`
                  : track.title}
              </h3>
              <p className="text-[11px] text-zeqon-muted">
                {isSearching
                  ? `Matching “${query.trim()}” across all ${YOGA_TRACKS.length} yoga paths`
                  : track.subtitle}
              </p>
            </div>
            {!isSearching && (
              <span className="text-[10.5px] font-semibold text-zeqon-accent tabular-nums flex-shrink-0">
                {trackMastered}/{track.nodes.length} mastered
              </span>
            )}
          </div>

          {visibleEntries.length === 0 ? (
            <div className="neu-inset rounded-2xl p-6 text-center text-xs text-zeqon-muted">
              No matching poses found.{' '}
              <button
                type="button"
                onClick={() => {
                  setTierFilter('all');
                  setQuery('');
                }}
                className="font-semibold text-zeqon-accent underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="relative pl-5 space-y-2.5">
              <div className="absolute left-[7px] top-3 bottom-3 w-px bg-black/[0.1] dark:bg-white/[0.12]" />
              {visibleEntries.map(({ node, trackLabel }, idx) => {
                const best = getNodeBest(node);
                const mastered = Boolean(best && best.value >= node.targetValue);
                return (
                  <div
                    key={`${trackLabel}-${node.name}`}
                    className={`relative neu-card rounded-2xl px-3.5 py-3 flex items-start justify-between gap-3 ${
                      mastered ? 'border border-zeqon-accent/30' : ''
                    }`}
                  >
                    <span
                      className={`absolute -left-[19px] top-5 w-3 h-3 rounded-full border-2 ${
                        mastered
                          ? 'bg-zeqon-accent border-zeqon-base'
                          : best
                            ? 'bg-amber-400 border-zeqon-base'
                            : 'bg-zeqon-base border-black/20 dark:border-white/25'
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-zeqon-subtle tabular-nums">
                          {idx + 1}
                        </span>
                        <p className="text-xs sm:text-[13px] font-semibold text-zeqon-ink">
                          {node.name}
                        </p>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider ${TIER_BADGE[node.tier]}`}
                        >
                          {node.tier}
                        </span>
                        {node.unilateral && (
                          <span className="text-[9px] text-zeqon-subtle font-medium">
                            L/R
                          </span>
                        )}
                        {best && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold tabular-nums ${
                              mastered
                                ? 'bg-zeqon-accent/20 text-zeqon-accent'
                                : 'bg-amber-500/15 text-amber-400'
                            }`}
                          >
                            {mastered ? '✓ ' : ''}Best {best.value} {best.unit}
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-zeqon-subtle">
                        {node.sanskrit ? (
                          <span className="italic mr-1.5">{node.sanskrit} ·</span>
                        ) : null}
                        Goal:{' '}
                        <span className="text-zeqon-muted font-medium">
                          {node.target}
                        </span>
                        {isSearching && (
                          <span className="ml-1.5">· {trackLabel}</span>
                        )}
                      </p>
                      {node.cue && (
                        <p className="text-[10.5px] text-zeqon-subtle/90 leading-snug">
                          {node.cue}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => onInspectPose(node.query)}
                        className="min-h-[30px] px-2.5 rounded-lg neu-btn text-[10.5px] font-semibold text-zeqon-ink"
                      >
                        Guide
                      </button>
                      {onLogPose && (
                        <button
                          type="button"
                          onClick={() => onLogPose(node.name, node.unit)}
                          className="min-h-[30px] px-2.5 rounded-lg neu-inset text-[10.5px] font-semibold text-zeqon-accent"
                        >
                          + Log
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
