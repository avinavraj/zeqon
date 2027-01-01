import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  formatSlugLabel,
  getExerciseFrames,
  isCalisthenicsExercise,
  loadRepDbExercises,
  type RepDbExercise,
} from './repdbService';

export const RepDbFramePlayer: React.FC<{
  exercise: RepDbExercise;
  className?: string;
}> = ({ exercise, className = '' }) => {
  const frames = useMemo(() => getExerciseFrames(exercise), [exercise]);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setFrameIdx(0);
    setPlaying(true);
    setImgError(false);
  }, [exercise.id]);

  // Preload alternate frame to eliminate blank flash on mobile networks
  useEffect(() => {
    if (frames.length < 2) return;
    const pre = new Image();
    pre.src = frames[1];
  }, [frames]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, 1150);
    return () => window.clearInterval(id);
  }, [playing, frames.length]);

  if (frames.length === 0 || imgError) {
    return (
      <div
        className={`rounded-2xl bg-[#f5f6f7] dark:bg-[#1a1d21] border border-black/[0.06] dark:border-white/[0.06] flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <GlossIcon name="activity" size={28} className="text-zeqon-subtle mb-2" />
        <p className="text-xs font-medium text-zeqon-muted">{exercise.name_en}</p>
        <p className="text-[10.5px] text-zeqon-subtle mt-0.5">
          No preview image available offline
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl bg-white overflow-hidden border border-black/[0.08] ${className}`}
    >
      <img
        src={frames[frameIdx] ?? frames[0]}
        alt={`${exercise.name_en} — step ${frameIdx + 1}`}
        onError={() => setImgError(true)}
        className="w-full h-full object-contain select-none"
      />

      {frames.length > 1 && (
        <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-black/65 backdrop-blur-sm rounded-lg p-0.5">
            {frames.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx(idx);
                }}
                className={`min-h-[28px] px-2.5 rounded-md text-[10.5px] font-semibold transition-colors ${
                  frameIdx === idx
                    ? 'bg-white text-[#111316]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                {idx === 0 ? 'Start' : 'Peak'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="min-h-[28px] bg-black/65 backdrop-blur-sm text-white px-2.5 rounded-lg text-[10.5px] font-semibold"
          >
            {playing ? 'Pause' : 'Play'}
          </button>
        </div>
      )}
    </div>
  );
};

export const ExerciseLibraryDrawer: React.FC<{
  open: boolean;
  initialQuery?: string;
  initialScope?: 'calisthenics' | 'all';
  practice?: 'both' | 'calisthenics' | 'yoga';
  onClose: () => void;
  onSelectExercise?: (ex: RepDbExercise) => void;
  mode?: 'pick' | 'browse';
}> = ({
  open,
  initialQuery = '',
  initialScope = 'calisthenics',
  practice = 'both',
  onClose,
  onSelectExercise,
  mode = 'pick',
}) => {
  const [exercises, setExercises] = useState<RepDbExercise[]>([]);
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<'cdn' | 'cache' | 'fallback'>('cache');
  const [scope, setScope] = useState<'calisthenics' | 'all'>(initialScope);
  const [query, setQuery] = useState(initialQuery);
  const [muscleFilter, setMuscleFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [selected, setSelected] = useState<RepDbExercise | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setScope(initialScope);
    setMuscleFilter('all');
    setDifficultyFilter('all');
    setSelected(null);
    if (!initialQuery) {
      setMobileDetailOpen(false);
    }
  }, [open, initialQuery, initialScope]);

  useEffect(() => {
    if (!open || loadedRef.current) return;
    let cancelled = false;
    setLoading(true);
    loadRepDbExercises()
      .then((res) => {
        if (cancelled) return;
        if (res.source !== 'fallback') {
          loadedRef.current = true;
        }
        setExercises(res.exercises);
        setSource(res.source);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const bodyParts = useMemo(() => {
    const set = new Set<string>();
    for (const ex of exercises) {
      if (scope === 'calisthenics' && !isCalisthenicsExercise(ex)) continue;
      if (ex.body_part) set.add(ex.body_part);
    }
    return Array.from(set).sort();
  }, [exercises, scope]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (scope === 'calisthenics' && !isCalisthenicsExercise(ex)) return false;
      if (muscleFilter !== 'all' && ex.body_part !== muscleFilter) return false;
      if (
        difficultyFilter !== 'all' &&
        (ex.difficulty ?? '').toLowerCase() !== difficultyFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        ex.name_en.toLowerCase().includes(q) ||
        (ex.primary_muscles ?? []).some((m) => m.toLowerCase().includes(q)) ||
        (ex.equipment ?? '').toLowerCase().includes(q)
      );
    });
  }, [exercises, scope, muscleFilter, difficultyFilter, query]);

  useEffect(() => {
    if (!open) return;
    if (query.trim() && filtered.length > 0) {
      const stillVisible =
        selected && filtered.some((ex) => ex.id === selected.id);
      if (!stillVisible) {
        setSelected(filtered[0]);
        if (mode === 'browse' && initialQuery) setMobileDetailOpen(true);
      }
    }
  }, [open, query, filtered, selected, mode]);

  const relatedVariations = useMemo(() => {
    if (!selected) return [];
    const vg = selected.variation_group;
    if (vg) {
      return exercises
        .filter((e) => e.id !== selected.id && e.variation_group === vg)
        .slice(0, 8);
    }
    const primary = selected.primary_muscles?.[0];
    if (!primary) return [];
    return exercises
      .filter(
        (e) =>
          e.id !== selected.id &&
          (scope !== 'calisthenics' || isCalisthenicsExercise(e)) &&
          (e.primary_muscles ?? []).includes(primary) &&
          e.force_type === selected.force_type
      )
      .slice(0, 6);
  }, [selected, exercises, scope]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(open, onClose, dialogRef);

  if (!open) return null;

  const selectItem = (ex: RepDbExercise) => {
    setSelected(ex);
    setMobileDetailOpen(true);
  };

  const handleAddCustom = () => {
    const clean = query.trim();
    if (!clean || !onSelectExercise) return;
    onSelectExercise({
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name_en: clean,
      is_bodyweight: true,
      category: 'strength',
      force_type: /hold|plank|hang|sit|handstand|lever/i.test(clean)
        ? 'static'
        : 'push',
    });
  };

  return createPortal(
    <div className="fixed inset-0 h-[100dvh] z-[120] flex justify-end">
      <div
        className="fixed inset-0 bg-black/50 animate-fade-in"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Exercise library"
        className="relative z-10 w-full md:max-w-3xl lg:max-w-4xl h-full bg-zeqon-base border-l border-black/[0.08] dark:border-white/[0.08] flex flex-col animate-enter"
      >
        {/* Header (safe-area aware) */}
        <div
          className="px-4 sm:px-5 pb-3 border-b border-black/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-3 flex-shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {mobileDetailOpen && selected && (
              <button
                type="button"
                onClick={() => setMobileDetailOpen(false)}
                className="md:hidden min-h-[36px] px-2.5 rounded-xl neu-btn text-xs font-semibold text-zeqon-ink flex-shrink-0"
              >
                ← List
              </button>
            )}
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle truncate">
                {practice === 'yoga' ? 'Pose & Mobility Library' : 'Exercise Library'}
                {exercises.length > 0 ? ` · ${filtered.length} shown` : ''}
              </p>
              <h2 className="text-base font-semibold text-zeqon-ink truncate">
                {mobileDetailOpen && selected
                  ? selected.name_en
                  : mode === 'pick'
                    ? practice === 'yoga'
                      ? 'Add Pose'
                      : 'Add Exercise'
                    : 'Browse Tutorials'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl neu-btn flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink flex-shrink-0"
            aria-label="Close library"
          >
            <GlossIcon name="close" size={15} />
          </button>
        </div>

        {/* Search & Filters (hidden on mobile when inspecting detail) */}
        <div
          className={`${
            mobileDetailOpen ? 'hidden md:block' : 'block'
          } px-4 sm:px-5 py-3 border-b border-black/[0.06] dark:border-white/[0.06] space-y-2.5 flex-shrink-0`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[180px] min-h-[40px] neu-inset rounded-xl px-3 flex items-center gap-2">
              <GlossIcon name="search" size={14} className="text-zeqon-subtle flex-shrink-0" />
              <input
                id="library-search"
                name="librarySearch"
                type="text"
                aria-label="Search exercises"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search exercises..."
                className="flex-1 bg-transparent text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-zeqon-subtle hover:text-zeqon-ink p-1"
                  aria-label="Clear search"
                >
                  <GlossIcon name="close" size={12} />
                </button>
              )}
            </div>
            {practice !== 'yoga' && (
              <div className="neu-inset rounded-xl p-0.5 flex gap-0.5">
                {(['calisthenics', 'all'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setScope(opt);
                      setMuscleFilter('all');
                    }}
                    className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold capitalize ${
                      scope === opt
                        ? 'neu-card text-zeqon-ink'
                        : 'text-zeqon-muted'
                    }`}
                  >
                    {opt === 'calisthenics'
                      ? 'Calisthenics'
                      : `All (${exercises.length || '700+'})`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <select
              id="library-muscle-filter"
              name="muscleFilter"
              aria-label="Filter by body part"
              value={muscleFilter}
              onChange={(e) => setMuscleFilter(e.target.value)}
              className="min-h-[38px] neu-inset rounded-xl px-2.5 text-[11px] font-medium text-zeqon-ink outline-none"
            >
              <option value="all">All Body Parts</option>
              {bodyParts.map((bp) => (
                <option key={bp} value={bp}>
                  {formatSlugLabel(bp)}
                </option>
              ))}
            </select>
            <select
              id="library-difficulty-filter"
              name="difficultyFilter"
              aria-label="Filter by difficulty"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              className="min-h-[38px] neu-inset rounded-xl px-2.5 text-[11px] font-medium text-zeqon-ink outline-none"
            >
              <option value="all">All Levels</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            {source === 'fallback' && (
              <span className="col-span-2 text-[10.5px] text-zeqon-warm">
                Offline — showing built-in calisthenics catalog
              </span>
            )}
          </div>
        </div>

        {/* Body: List-first on mobile, Split Pane on tablet/desktop */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          <div
            className={`${
              mobileDetailOpen ? 'hidden md:block' : 'block'
            } md:col-span-5 md:border-r border-black/[0.06] dark:border-white/[0.06] overflow-y-auto overscroll-contain p-2.5 space-y-1`}
          >
            {loading ? (
              <div className="py-12 flex flex-col items-center gap-3">
                <div className="zeqon-boot-bar" />
                <p className="text-xs text-zeqon-muted">
                  Loading 700+ exercises from CDN...
                </p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-10 text-center space-y-3 px-4">
                <p className="text-xs text-zeqon-muted">
                  No matching exercises for “{query}”.
                </p>
                {onSelectExercise && mode === 'pick' && query.trim() && (
                  <button
                    type="button"
                    onClick={handleAddCustom}
                    className="neu-action min-h-[38px] px-4 rounded-xl text-xs font-semibold"
                  >
                    + Use “{query.trim()}”
                  </button>
                )}
              </div>
            ) : (
              filtered.slice(0, 120).map((ex) => {
                const isActive = selected?.id === ex.id;
                return (
                  <div
                    key={ex.id}
                    className={`w-full min-h-[52px] px-3 py-2 rounded-xl transition-colors flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-black/[0.07] dark:bg-white/[0.09] text-zeqon-ink'
                        : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04] text-zeqon-muted'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectItem(ex)}
                      className="flex-1 min-w-0 text-left py-0.5"
                    >
                      <p className="text-[13px] font-medium text-zeqon-ink truncate">
                        {ex.name_en}
                      </p>
                      <p className="text-[10.5px] text-zeqon-subtle truncate">
                        {ex.primary_muscles
                          ?.slice(0, 2)
                          .map(formatSlugLabel)
                          .join(', ') ||
                          formatSlugLabel(ex.body_part) ||
                          'Bodyweight'}
                        {ex.equipment ? ` · ${formatSlugLabel(ex.equipment)}` : ''}
                      </p>
                    </button>
                    {onSelectExercise && mode === 'pick' && (
                      <button
                        type="button"
                        onClick={() => onSelectExercise(ex)}
                        aria-label={`Add ${ex.name_en}`}
                        className="min-h-[32px] px-2.5 rounded-lg neu-btn text-[11px] font-semibold text-zeqon-accent flex items-center flex-shrink-0"
                      >
                        + Add
                      </button>
                    )}
                  </div>
                );
              })
            )}
            {filtered.length > 120 && (
              <p className="text-[10px] text-center text-zeqon-subtle py-2">
                Showing first 120 of {filtered.length} — refine search to narrow down.
              </p>
            )}
          </div>

          <div
            className={`${
              mobileDetailOpen ? 'block' : 'hidden md:block'
            } md:col-span-7 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4`}
          >
            {!selected ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <GlossIcon name="activity" size={28} className="text-zeqon-subtle mb-2" />
                <p className="text-sm font-medium text-zeqon-ink">
                  Select an exercise
                </p>
                <p className="text-xs text-zeqon-muted mt-0.5 max-w-xs">
                  Preview start &amp; peak form illustrations, target muscles, and step-by-step coaching cues.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-zeqon-ink leading-tight">
                      {selected.name_en}
                    </h3>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {selected.difficulty && (
                        <span className="px-2 py-0.5 rounded-md neu-inset text-[10px] font-medium capitalize text-zeqon-muted">
                          {selected.difficulty}
                        </span>
                      )}
                      {selected.equipment && (
                        <span className="px-2 py-0.5 rounded-md neu-inset text-[10px] font-medium text-zeqon-muted">
                          {formatSlugLabel(selected.equipment)}
                        </span>
                      )}
                      {selected.force_type && (
                        <span className="px-2 py-0.5 rounded-md neu-inset text-[10px] font-medium capitalize text-zeqon-muted">
                          {selected.force_type}
                        </span>
                      )}
                      {selected.is_bodyweight && (
                        <span className="px-2 py-0.5 rounded-md bg-zeqon-accent/15 text-zeqon-accent text-[10px] font-semibold">
                          Bodyweight
                        </span>
                      )}
                    </div>
                  </div>
                  {onSelectExercise && (
                    <button
                      type="button"
                      onClick={() => onSelectExercise(selected)}
                      className="neu-action min-h-[40px] px-4 rounded-xl text-xs font-semibold flex-shrink-0"
                    >
                      + Add to Workout
                    </button>
                  )}
                </div>

                <RepDbFramePlayer
                  exercise={selected}
                  className="w-full aspect-[4/3] max-h-[300px]"
                />

                {selected.description_en && (
                  <p className="text-xs text-zeqon-muted leading-relaxed">
                    {selected.description_en}
                  </p>
                )}

                {((selected.primary_muscles?.length ?? 0) > 0 ||
                  (selected.secondary_muscles?.length ?? 0) > 0) && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                      Muscles Worked
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(selected.primary_muscles ?? []).map((m) => (
                        <span
                          key={m}
                          className="px-2 py-0.5 rounded-md bg-black/[0.06] dark:bg-white/[0.09] text-zeqon-ink text-[10.5px] font-medium"
                        >
                          {formatSlugLabel(m)}
                        </span>
                      ))}
                      {(selected.secondary_muscles ?? []).map((m) => (
                        <span
                          key={m}
                          className="px-2 py-0.5 rounded-md neu-inset text-zeqon-muted text-[10.5px]"
                        >
                          {formatSlugLabel(m)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(selected.instructions_en?.length ?? 0) > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                      How To Perform
                    </p>
                    <ol className="space-y-1.5 list-decimal list-inside text-xs text-zeqon-ink/90 leading-relaxed">
                      {selected.instructions_en!.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {(selected.tips_en?.length ?? 0) > 0 && (
                  <div className="neu-inset rounded-xl p-3 space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                      Form Cues
                    </p>
                    <ul className="space-y-1 text-xs text-zeqon-muted list-disc list-inside">
                      {selected.tips_en!.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {relatedVariations.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                      {selected.variation_group ? 'Variations & Progressions' : 'Similar Movements'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {relatedVariations.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setSelected(rel)}
                          className="min-h-[32px] px-2.5 rounded-lg neu-btn text-[11px] font-medium text-zeqon-ink hover:text-zeqon-accent"
                        >
                          {rel.name_en}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Required RepDB attribution (safe-area aware) */}
        <div
          className="px-4 sm:px-5 pt-2 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 text-[10px] text-zeqon-subtle flex-shrink-0"
          style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
        >
          <span>Watermark-free 512×512</span>
          <a
            href="https://repdb.co"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-zeqon-ink underline decoration-dotted underline-offset-2"
          >
            Exercise data by RepDB (repdb.co)
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
};
