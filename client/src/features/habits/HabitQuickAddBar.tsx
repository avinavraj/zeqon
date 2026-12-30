import React, { useState } from 'react';
import { FIXED_HABIT_XP } from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type {
  Goal,
  Habit,
  HabitType,
  LifePillar,
  PillarMeta,
  RoutinePhase,
} from '../../types/zeqon';

interface HabitQuickAddBarProps {
  newTitle: string;
  newCue: string;
  newPillar: LifePillar;
  newType: HabitType;
  newFloor: string;
  newPhase: RoutinePhase;
  newAnchorId: string;
  newGoalId: string;
  newWorkoutCat: '' | 'calisthenics' | 'yoga';
  pillarList: PillarMeta[];
  anchorOptions: Habit[];
  goalOptions: Goal[];
  onTitleChange: (val: string) => void;
  onCueChange: (val: string) => void;
  onPillarChange: (val: LifePillar) => void;
  onTypeChange: (val: HabitType) => void;
  onFloorChange: (val: string) => void;
  onPhaseChange: (val: RoutinePhase) => void;
  onAnchorChange: (val: string) => void;
  onGoalChange: (val: string) => void;
  onWorkoutCatChange: (val: '' | 'calisthenics' | 'yoga') => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const HabitQuickAddBar: React.FC<HabitQuickAddBarProps> = ({
  newTitle,
  newCue,
  newPillar,
  newType,
  newFloor,
  newPhase,
  newAnchorId,
  newGoalId,
  newWorkoutCat,
  pillarList,
  anchorOptions,
  goalOptions,
  onTitleChange,
  onCueChange,
  onPillarChange,
  onTypeChange,
  onFloorChange,
  onPhaseChange,
  onAnchorChange,
  onGoalChange,
  onWorkoutCatChange,
  onSubmit,
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);

  return (
    <form
      onSubmit={onSubmit}
      className="border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.015] dark:bg-white/[0.015] px-4 py-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-zeqon-accent flex-shrink-0" aria-hidden="true">
          <GlossIcon name="plus" size={14} />
        </span>
        <div className="neu-inset rounded-xl p-0.5 flex gap-0.5 flex-shrink-0">
          {(['build', 'break'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTypeChange(t)}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold capitalize ${
                newType === t
                  ? t === 'break'
                    ? 'neu-card text-zeqon-warm'
                    : 'neu-card text-zeqon-accent'
                  : 'text-zeqon-subtle'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <input
          id="quick-habit-title"
          name="habitTitle"
          type="text"
          value={newTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder={
            newType === 'break'
              ? 'Loop to break (e.g., No scrolling after 10 PM)...'
              : 'Add new habit row and press Enter...'
          }
          className="flex-1 min-w-[180px] neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
        />
        <input
          id="quick-habit-cue"
          name="habitCue"
          type="text"
          value={newCue}
          onChange={(e) => onCueChange(e.target.value)}
          placeholder="Time / Cue"
          className="w-28 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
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
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className={`neu-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex-shrink-0 ${
            showAdvanced ? 'text-zeqon-accent' : 'text-zeqon-muted'
          }`}
        >
          {showAdvanced ? 'Less' : 'More'}
        </button>
        <span
          title="Fixed standardized XP per check"
          className="neu-inset rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-zeqon-muted tabular-nums flex-shrink-0 hidden sm:inline"
        >
          +{FIXED_HABIT_XP} XP
        </span>
        <button
          type="submit"
          className="neu-action px-3.5 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0"
        >
          Add Row
        </button>
      </div>

      {showAdvanced && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1">
          <input
            id="habit-quick-floor"
            name="habitQuickFloor"
            type="text"
            aria-label="Minimum viable floor rep"
            value={newFloor}
            onChange={(e) => onFloorChange(e.target.value)}
            placeholder="Floor rep (e.g., Read 2 pages)"
            className="neu-inset rounded-xl px-3 py-1.5 text-[11px] text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
          />
          <select
            id="habit-quick-phase"
            name="habitQuickPhase"
            value={newPhase}
            onChange={(e) => onPhaseChange(e.target.value as RoutinePhase)}
            aria-label="Routine phase"
            className="neu-inset rounded-xl px-2.5 py-1.5 text-[11px] text-zeqon-ink outline-none"
          >
            <option value="anytime">Phase: Anytime</option>
            <option value="morning">Phase: Morning</option>
            <option value="work">Phase: Deep Work</option>
            <option value="evening">Phase: Evening</option>
          </select>
          <select
            id="habit-quick-anchor"
            name="habitQuickAnchor"
            value={newAnchorId}
            onChange={(e) => onAnchorChange(e.target.value)}
            aria-label="Anchor habit"
            className="neu-inset rounded-xl px-2.5 py-1.5 text-[11px] text-zeqon-ink outline-none"
          >
            <option value="">After habit: None</option>
            {anchorOptions.map((h) => (
              <option key={h.id} value={h.id}>
                After: {h.title}
              </option>
            ))}
          </select>
          <select
            id="habit-quick-goal"
            name="habitQuickGoal"
            value={newGoalId}
            onChange={(e) => onGoalChange(e.target.value)}
            aria-label="Link goal"
            className="neu-inset rounded-xl px-2.5 py-1.5 text-[11px] text-zeqon-ink outline-none"
          >
            <option value="">Link Goal: None</option>
            {goalOptions.map((g) => (
              <option key={g.id} value={g.id}>
                Goal: {g.title}
              </option>
            ))}
          </select>
          <select
            id="habit-quick-workout-cat"
            name="habitQuickWorkoutCat"
            value={newWorkoutCat}
            onChange={(e) =>
              onWorkoutCatChange(e.target.value as '' | 'calisthenics' | 'yoga')
            }
            aria-label="Auto-check from workout"
            className="neu-inset rounded-xl px-2.5 py-1.5 text-[11px] text-zeqon-ink outline-none"
          >
            <option value="">Auto-check workout: Off</option>
            <option value="calisthenics">On Calisthenics log</option>
            <option value="yoga">On Yoga log</option>
          </select>
        </div>
      )}
    </form>
  );
};
