import React from 'react';
import { FIXED_HABIT_XP } from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { LifePillar, PillarMeta } from '../../types/zeqon';

interface HabitQuickAddBarProps {
  newTitle: string;
  newCue: string;
  newPillar: LifePillar;
  pillarList: PillarMeta[];
  onTitleChange: (val: string) => void;
  onCueChange: (val: string) => void;
  onPillarChange: (val: LifePillar) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const HabitQuickAddBar: React.FC<HabitQuickAddBarProps> = ({
  newTitle,
  newCue,
  newPillar,
  pillarList,
  onTitleChange,
  onCueChange,
  onPillarChange,
  onSubmit,
}) => (
  <form
    onSubmit={onSubmit}
    className="border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.015] dark:bg-white/[0.015] px-4 py-3 flex flex-wrap items-center gap-2.5"
  >
    <span className="text-zeqon-accent flex-shrink-0" aria-hidden="true">
      <GlossIcon name="plus" size={14} />
    </span>
    <input
      id="quick-habit-title"
      name="habitTitle"
      type="text"
      value={newTitle}
      onChange={(e) => onTitleChange(e.target.value)}
      placeholder="Add new habit row and press Enter..."
      className="flex-1 min-w-[200px] neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
    />
    <input
      id="quick-habit-cue"
      name="habitCue"
      type="text"
      value={newCue}
      onChange={(e) => onCueChange(e.target.value)}
      placeholder="Time / Cue (optional)"
      className="w-36 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
    />
    <select
      id="quick-habit-pillar"
      name="habitPillar"
      aria-label="Habit pillar"
      value={newPillar}
      onChange={(e) => onPillarChange(e.target.value as LifePillar)}
      className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink outline-none"
    >
      {pillarList.map((p) => (
        <option key={p.id} value={p.id}>
          {p.label}
        </option>
      ))}
    </select>
    <span
      title="Fixed standardized XP per check"
      className="neu-inset rounded-xl px-3 py-1.5 text-[11px] font-semibold text-zeqon-muted tabular-nums flex-shrink-0"
    >
      +{FIXED_HABIT_XP} XP fixed
    </span>
    <button
      type="submit"
      className="neu-action px-3.5 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0"
    >
      Add Row
    </button>
  </form>
);
