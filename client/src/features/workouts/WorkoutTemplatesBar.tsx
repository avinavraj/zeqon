import React from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { WorkoutTemplate } from '../../types/zeqon';

export const WorkoutTemplatesBar: React.FC<{
  templates: WorkoutTemplate[];
  onLoad: (tpl: WorkoutTemplate) => void;
  onStartLive?: (tpl: WorkoutTemplate) => void;
  onDelete: (id: string) => void;
  onSaveCurrent: () => void;
  canSaveCurrent: boolean;
}> = ({ templates, onLoad, onStartLive, onDelete, onSaveCurrent, canSaveCurrent }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
        Saved Routines
      </span>
      <button
        type="button"
        disabled={!canSaveCurrent}
        onClick={onSaveCurrent}
        className="text-[10.5px] font-semibold text-zeqon-accent disabled:opacity-40 hover:underline"
      >
        + Save as Template
      </button>
    </div>

    {templates.length > 0 ? (
      <div className="flex flex-wrap gap-1.5">
        {templates.map((tpl) => (
          <div
            key={tpl.id}
            className="neu-inset rounded-xl pl-2.5 pr-1 py-1 inline-flex items-center gap-1.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => onLoad(tpl)}
              className="font-semibold text-zeqon-ink hover:text-zeqon-accent transition-colors"
              title={`Load ${tpl.name} (${tpl.exercises.length} movements)`}
            >
              {tpl.name}
            </button>
            {onStartLive && (
              <button
                type="button"
                onClick={() => onStartLive(tpl)}
                className="px-1.5 py-0.5 rounded-md bg-zeqon-accent/15 text-zeqon-accent text-[9.5px] font-bold hover:bg-zeqon-accent/25"
                title={`Start live workout with ${tpl.name}`}
              >
                Start
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(tpl.id)}
              aria-label={`Delete template ${tpl.name}`}
              className="p-0.5 text-zeqon-subtle hover:text-zeqon-warm"
            >
              <GlossIcon name="close" size={11} />
            </button>
          </div>
        ))}
      </div>
    ) : (
      <p className="text-[10.5px] text-zeqon-subtle">
        Add movements below and tap “Save as Template” for 1-tap loading next time.
      </p>
    )}
  </div>
);
