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
  onDelete: (id: string) => void;
}> = ({
  workout: wo,
  prExerciseIds,
  onEdit,
  onRepeat,
  onSaveTemplate,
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
          className="neu-btn px-2 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-accent"
          title="Load this routine into the logger for today"
        >
          Repeat
        </button>
        <button
          type="button"
          onClick={() => onEdit(wo)}
          className="p-1.5 text-zeqon-subtle hover:text-zeqon-ink"
          title="Edit workout"
          aria-label={`Edit ${wo.title}`}
        >
          <GlossIcon name="sliders" size={14} />
        </button>
        <button
          type="button"
          onClick={() => onSaveTemplate(wo)}
          className="p-1.5 text-zeqon-subtle hover:text-zeqon-accent"
          title="Save as reusable template"
          aria-label={`Save ${wo.title} as template`}
        >
          <GlossIcon name="plus" size={14} />
        </button>
        <button
          type="button"
          onClick={() => onDelete(wo.id)}
          className="p-1.5 text-zeqon-subtle hover:text-zeqon-warm"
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
                          {s.value}
                          {ex.unit === 'reps' ? '' : ex.unit}
                          {s.weightKg && s.weightKg > 0
                            ? ` @+${s.weightKg}kg`
                            : ''}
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
