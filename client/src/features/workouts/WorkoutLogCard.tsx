import React from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { PillarBadge } from '../../components/ui/Primitives';
import type { WorkoutSession } from '../../types/zeqon';

export const WorkoutLogCard: React.FC<{
  workout: WorkoutSession;
  prExerciseIds: string[];
  onEdit: (wo: WorkoutSession) => void;
  onRepeat: (wo: WorkoutSession) => void;
  onSaveTemplate: (wo: WorkoutSession) => void;
  onShare?: (wo: WorkoutSession) => void;
  onDelete: (id: string) => void;
}> = ({
  workout: wo,
  prExerciseIds,
  onEdit,
  onRepeat,
  onSaveTemplate,
  onShare,
  onDelete,
}) => (
  <div className="neu-card neu-card-hover rounded-2xl p-4">
    <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="text-[11px] font-semibold text-zeqon-subtle tabular-nums">
            {wo.dateISO}
          </span>
          <PillarBadge pillar={wo.pillar} compact />
          <span className="px-2 py-0.5 rounded-full neu-inset text-[10px] font-semibold uppercase text-zeqon-muted">
            {wo.category}
          </span>
          <span className="px-2 py-0.5 rounded-full neu-inset text-[10px] font-semibold uppercase text-zeqon-muted">
            {wo.intensity}
          </span>
        </div>
        <h3 className="font-semibold tracking-tight text-lg text-zeqon-ink">
          {wo.title}
        </h3>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="px-3 py-1 rounded-full neu-inset text-xs font-semibold text-zeqon-ink tabular-nums mr-1">
          +{wo.xpEarned} XP
        </span>
        <button
          type="button"
          onClick={() => onRepeat(wo)}
          className="neu-btn min-h-[36px] px-3 rounded-lg text-[11px] font-semibold text-zeqon-accent"
          title="Load this routine into the logger for today"
        >
          Repeat
        </button>
        <button
          type="button"
          onClick={() => onEdit(wo)}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zeqon-subtle hover:text-zeqon-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
          title="Edit workout"
          aria-label={`Edit ${wo.title}`}
        >
          <GlossIcon name="sliders" size={14} />
        </button>
        <button
          type="button"
          onClick={() => onSaveTemplate(wo)}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zeqon-subtle hover:text-zeqon-accent hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
          title="Save as reusable template"
          aria-label={`Save ${wo.title} as template`}
        >
          <GlossIcon name="plus" size={14} />
        </button>
        {onShare && (
          <button
            type="button"
            onClick={() => onShare(wo)}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zeqon-subtle hover:text-zeqon-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
            title="Export summary card"
            aria-label={`Share ${wo.title}`}
          >
            <svg
              width={14}
              height={14}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.9}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12" />
              <path d="M7 8l5-5 5 5" />
              <path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" />
            </svg>
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(wo.id)}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zeqon-subtle hover:text-zeqon-warm hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
          title="Delete workout"
          aria-label={`Delete ${wo.title}`}
        >
          <GlossIcon name="trash" size={15} />
        </button>
      </div>
    </div>

    <div className="flex flex-wrap gap-4 text-xs text-zeqon-muted mb-3 tabular-nums">
      <span className="flex items-center gap-1.5">
        <GlossIcon name="stopwatch" size={14} className="text-zeqon-muted" />
        {wo.durationMin} mins
      </span>
      <span className="flex items-center gap-1.5">
        <GlossIcon name="activity" size={14} className="text-zeqon-muted" />
        {wo.exercises.length} {wo.category === 'yoga' ? 'flows' : 'movements'}
      </span>
      <span className="flex items-center gap-1.5">
        <GlossIcon name="sparkles" size={14} className="text-zeqon-muted" />
        {wo.intensity} effort
      </span>
    </div>

    {wo.exercises.length > 0 && (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {wo.exercises.map((ex) => {
          const isPr = prExerciseIds.includes(ex.id);
          const hasPerSet = Boolean(ex.setEntries && ex.setEntries.length > 0);
          return (
            <div
              key={ex.id}
              className="neu-inset rounded-xl px-3 py-2 text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-semibold text-zeqon-ink truncate">
                    {ex.name}
                  </span>
                  {ex.supersetGroup && (
                    <span className="px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.07] text-[9px] font-semibold text-zeqon-muted flex-shrink-0">
                      SS {ex.supersetGroup}
                    </span>
                  )}
                  {isPr && (
                    <span
                      className="px-1.5 py-0.5 rounded text-zeqon-warm text-[9px] font-bold uppercase flex-shrink-0"
                      style={{ backgroundColor: 'rgba(249, 152, 32, 0.16)' }}
                    >
                      PR
                    </span>
                  )}
                </div>
                <span className="text-zeqon-muted font-medium flex-shrink-0 tabular-nums">
                  {ex.sets}×{ex.amount} {ex.unit}
                </span>
              </div>
              {hasPerSet &&
                ex.setEntries &&
                (() => {
                  const anyCompleted = ex.setEntries.some(
                    (item) => item.completed
                  );
                  return (
                    <div className="flex flex-wrap gap-1">
                      {ex.setEntries.map((s, si) => (
                          <span
                            key={si}
                            className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                              s.completed
                                ? 'bg-zeqon-accent/[0.12] text-zeqon-ink'
                                : anyCompleted
                                  ? 'opacity-45 text-zeqon-subtle line-through'
                                  : 'bg-black/[0.04] dark:bg-white/[0.05] text-zeqon-muted'
                            }`}
                          >
                            {s.tag === 'warmup'
                              ? 'W '
                              : s.tag === 'failure'
                                ? 'F '
                                : ''}
                            {s.value}
                            {ex.unit === 'reps' ? '' : ex.unit}
                            {s.weightKg && s.weightKg > 0
                              ? ` @+${s.weightKg}kg`
                              : ''}
                            {typeof s.rpe === 'number' ? ` · RPE ${s.rpe}` : ''}
                          </span>
                      ))}
                    </div>
                  );
                })()}
            </div>
          );
        })}
      </div>
    )}

    {wo.notes && (
      <p className="text-xs text-zeqon-muted italic mt-3">“{wo.notes}”</p>
    )}
  </div>
);
