import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { WorkoutSession } from '../../types/zeqon';

interface SkillNode {
  name: string;
  query: string;
  target: string;
  unit: 'reps' | 'sec';
}

interface SkillTrack {
  id: string;
  title: string;
  subtitle: string;
  nodes: SkillNode[];
}

const SKILL_TRACKS: SkillTrack[] = [
  {
    id: 'pull',
    title: 'Pull-up Mastery',
    subtitle: 'Vertical pulling strength progression',
    nodes: [
      { name: 'Dead Hang', query: 'dead hang', target: '45s hold', unit: 'sec' },
      { name: 'Scapular Pull-up', query: 'scapular pull', target: '3×10 reps', unit: 'reps' },
      { name: 'Australian Pull-up', query: 'inverted row', target: '3×12 reps', unit: 'reps' },
      { name: 'Negative Pull-up', query: 'negative pull', target: '3×5 slow', unit: 'reps' },
      { name: 'Pull-up', query: 'pull-up', target: '3×8 reps', unit: 'reps' },
      { name: 'Archer Pull-up', query: 'archer pull', target: '3×4 / side', unit: 'reps' },
      { name: 'Muscle-up', query: 'muscle-up', target: '1+ clean rep', unit: 'reps' },
    ],
  },
  {
    id: 'push',
    title: 'Push & Dip Track',
    subtitle: 'Pressing control from floor to overhead',
    nodes: [
      { name: 'Incline Push-up', query: 'incline push', target: '3×15 reps', unit: 'reps' },
      { name: 'Push-up', query: 'push-up', target: '3×15 reps', unit: 'reps' },
      { name: 'Diamond Push-up', query: 'diamond push', target: '3×10 reps', unit: 'reps' },
      { name: 'Dip', query: 'dip', target: '3×10 reps', unit: 'reps' },
      { name: 'Archer Push-up', query: 'archer push', target: '3×6 / side', unit: 'reps' },
      { name: 'Pike Push-up', query: 'pike push', target: '3×8 reps', unit: 'reps' },
      { name: 'Handstand Push-up', query: 'handstand push', target: '1+ strict rep', unit: 'reps' },
    ],
  },
  {
    id: 'core',
    title: 'Core & Compression',
    subtitle: 'Anti-extension & strict midline stability',
    nodes: [
      { name: 'Dead Bug', query: 'dead bug', target: '3×12 reps', unit: 'reps' },
      { name: 'Hollow Body Hold', query: 'hollow body', target: '3×30s hold', unit: 'sec' },
      { name: 'Plank', query: 'plank', target: '60s hold', unit: 'sec' },
      { name: 'Tuck L-Sit', query: 'tuck l-sit', target: '3×15s hold', unit: 'sec' },
      { name: 'L-Sit Hold', query: 'l-sit', target: '20s hold', unit: 'sec' },
      { name: 'Hanging Leg Raise', query: 'hanging leg raise', target: '3×10 reps', unit: 'reps' },
      { name: 'Dragon Flag', query: 'dragon flag', target: '3×5 reps', unit: 'reps' },
    ],
  },
  {
    id: 'static',
    title: 'Handstand & Levers',
    subtitle: 'Balance and isometric gymnastics holds',
    nodes: [
      { name: 'Wall Plank', query: 'wall plank', target: '30s hold', unit: 'sec' },
      { name: 'Crow Pose', query: 'crow pose', target: '20s hold', unit: 'sec' },
      { name: 'Handstand Hold', query: 'handstand', target: '30s hold', unit: 'sec' },
      { name: 'Tuck Front Lever', query: 'front lever', target: '15s hold', unit: 'sec' },
      { name: 'Front Lever', query: 'front lever', target: '10s hold', unit: 'sec' },
      { name: 'Tuck Planche', query: 'planche', target: '15s hold', unit: 'sec' },
    ],
  },
];

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export const SkillTreesDrawer: React.FC<{
  open: boolean;
  workouts: WorkoutSession[];
  onClose: () => void;
  onInspectSkill: (query: string) => void;
  onLogSkill?: (name: string, unit: 'reps' | 'sec') => void;
}> = ({ open, workouts, onClose, onInspectSkill, onLogSkill }) => {
  const [trackId, setTrackId] = useState<string>('pull');

  const bestByName = useMemo(() => {
    const map = new Map<string, { value: number; unit: string; weightKg?: number }>();
    for (const wo of workouts) {
      for (const ex of wo.exercises) {
        const key = normalizeName(ex.name);
        let peak = ex.amount;
        let maxW = 0;
        if (ex.setEntries && ex.setEntries.length > 0) {
          const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
          const pool = done.length > 0 ? done : ex.setEntries;
          for (const s of pool) {
            if (s.value > peak) peak = s.value;
            if (s.weightKg && s.weightKg > maxW) maxW = s.weightKg;
          }
        }
        const prev = map.get(key);
        if (!prev || peak > prev.value) {
          map.set(key, {
            value: peak,
            unit: ex.unit,
            weightKg: maxW > 0 ? maxW : undefined,
          });
        }
      }
    }
    return map;
  }, [workouts]);

  if (!open) return null;

  const track = SKILL_TRACKS.find((t) => t.id === trackId) ?? SKILL_TRACKS[0];

  const getNodeBest = (node: SkillNode) => {
    const exact = bestByName.get(normalizeName(node.name));
    if (exact) return exact;
    const nKey = normalizeName(node.name);
    for (const [loggedKey, val] of bestByName.entries()) {
      if (loggedKey === nKey) return val;
    }
    return null;
  };

  const unlockedCount = track.nodes.filter((n) => Boolean(getNodeBest(n))).length;

  return createPortal(
    <div className="fixed inset-0 h-[100dvh] z-[115] flex justify-end">
      <div
        className="fixed inset-0 bg-black/50 animate-fade-in"
        onClick={onClose}
      />
      <div className="relative z-10 w-full md:max-w-xl h-full bg-zeqon-base border-l border-black/[0.08] dark:border-white/[0.08] flex flex-col animate-enter">
        {/* Header */}
        <div
          className="px-4 sm:px-5 pb-3 border-b border-black/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-3 flex-shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Calisthenics Progressions
            </p>
            <h2 className="text-base font-semibold text-zeqon-ink">
              Skill Trees
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl neu-btn flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink"
            aria-label="Close skill trees"
          >
            <GlossIcon name="close" size={15} />
          </button>
        </div>

        {/* Track selector tabs */}
        <div className="px-4 sm:px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.06] flex gap-1.5 overflow-x-auto flex-shrink-0">
          {SKILL_TRACKS.map((t) => {
            const active = t.id === track.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTrackId(t.id)}
                className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'neu-card text-zeqon-ink border border-black/[0.08] dark:border-white/[0.12]'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                {t.title.split(' ')[0]}
              </button>
            );
          })}
        </div>

        {/* Progression timeline */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          <div className="flex items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zeqon-ink">
                {track.title}
              </h3>
              <p className="text-[11px] text-zeqon-muted">{track.subtitle}</p>
            </div>
            <span className="text-[11px] font-semibold text-zeqon-accent tabular-nums">
              {unlockedCount}/{track.nodes.length} logged
            </span>
          </div>

          <div className="relative pl-5 space-y-2.5">
            <div className="absolute left-[7px] top-3 bottom-3 w-px bg-black/[0.1] dark:bg-white/[0.12]" />
            {track.nodes.map((node, idx) => {
              const best = getNodeBest(node);
              return (
                <div
                  key={node.name}
                  className="relative neu-card rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3"
                >
                  <span
                    className={`absolute -left-[19px] top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 ${
                      best
                        ? 'bg-zeqon-accent border-zeqon-base'
                        : 'bg-zeqon-base border-black/20 dark:border-white/25'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold text-zeqon-subtle tabular-nums">
                        {idx + 1}
                      </span>
                      <p className="text-xs sm:text-[13px] font-semibold text-zeqon-ink truncate">
                        {node.name}
                      </p>
                      {best && (
                        <span className="px-1.5 py-0.5 rounded bg-zeqon-accent/15 text-zeqon-accent text-[9.5px] font-semibold tabular-nums flex-shrink-0">
                          Best {best.value}
                          {best.unit === 'reps' ? ' reps' : best.unit}
                          {best.weightKg ? ` +${best.weightKg}kg` : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-zeqon-subtle mt-0.5">
                      Goal: {node.target}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => onInspectSkill(node.query)}
                      className="min-h-[32px] px-2.5 rounded-lg neu-btn text-[10.5px] font-semibold text-zeqon-ink"
                    >
                      Guide
                    </button>
                    {onLogSkill && (
                      <button
                        type="button"
                        onClick={() => onLogSkill(node.name, node.unit)}
                        className="min-h-[32px] px-2.5 rounded-lg neu-inset text-[10.5px] font-semibold text-zeqon-accent"
                      >
                        + Log
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
