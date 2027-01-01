import React, { useMemo, useState } from 'react';
import { getFixedWorkoutXp } from '../../../../shared/constants';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type {
  ExerciseEntry,
  ExerciseSetEntry,
  LifePillar,
  PillarMeta,
  WorkoutSession,
  WorkoutTemplate,
} from '../../types/zeqon';
import { EXERCISE_CATALOG, type QuickPickMovement } from './exerciseCatalog';
import { RestTimerBar } from './RestTimerBar';
import { WorkoutTemplatesBar } from './WorkoutTemplatesBar';
import { getLastExercisePerformance } from './workoutUtils';

export type DraftExercise = Omit<ExerciseEntry, 'id'>;

function buildDefaultSet(
  amount: number,
  weightKg?: number
): ExerciseSetEntry {
  return {
    value: Math.max(1, amount || 1),
    weightKg: weightKg && weightKg > 0 ? weightKg : undefined,
    completed: false,
  };
}

interface WorkoutFormCardProps {
  editingId: string | null;
  title: string;
  category: WorkoutSession['category'];
  pillar: LifePillar;
  dateISO: string;
  durationMin: number;
  intensity: WorkoutSession['intensity'];
  notes: string;
  exercises: DraftExercise[];
  pillarList: PillarMeta[];
  allWorkouts: WorkoutSession[];
  templates: WorkoutTemplate[];
  practice?: 'both' | 'calisthenics' | 'yoga';
  onTitleChange: (val: string) => void;
  onCategoryChange: (val: WorkoutSession['category']) => void;
  onPillarChange: (val: LifePillar) => void;
  onDateChange: (val: string) => void;
  onDurationChange: (val: number) => void;
  onIntensityChange: (val: WorkoutSession['intensity']) => void;
  onNotesChange: (val: string) => void;
  onExercisesChange: React.Dispatch<React.SetStateAction<DraftExercise[]>>;
  onLoadTemplate: (tpl: WorkoutTemplate) => void;
  onStartLiveTemplate?: (tpl: WorkoutTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onSaveTemplate: () => void;
  onCancelEdit: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const WorkoutFormCard: React.FC<WorkoutFormCardProps> = ({
  editingId,
  title,
  category,
  pillar,
  dateISO,
  durationMin,
  intensity,
  notes,
  exercises,
  pillarList,
  allWorkouts,
  templates,
  practice = 'both',
  onTitleChange,
  onCategoryChange,
  onPillarChange,
  onDateChange,
  onDurationChange,
  onIntensityChange,
  onNotesChange,
  onExercisesChange,
  onLoadTemplate,
  onStartLiveTemplate,
  onDeleteTemplate,
  onSaveTemplate,
  onCancelEdit,
  onSubmit,
}) => {
  const [showPicker, setShowPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [autoRest, setAutoRest] = useState(true);
  const [restSignal, setRestSignal] = useState(0);

  const filteredCatalog = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((m) => {
      if (m.category !== category) return false;
      return !q || m.name.toLowerCase().includes(q);
    });
  }, [category, pickerQuery]);

  const addExerciseRow = () => {
    onExercisesChange((prev) => [
      ...prev,
      {
        name: '',
        sets: 3,
        amount: category === 'yoga' ? 60 : 10,
        unit: category === 'yoga' ? 'sec' : 'reps',
      },
    ]);
  };

  const addFromCatalog = (item: QuickPickMovement) => {
    onExercisesChange((prev) => {
      const hasOnlyBlank = prev.length === 1 && !prev[0].name.trim();
      const row: DraftExercise = {
        name: item.name,
        sets: 3,
        amount: item.defaultValue,
        unit: item.unit,
      };
      return hasOnlyBlank ? [row] : [...prev, row];
    });
    setShowPicker(false);
    setPickerQuery('');
  };

  const updateExercise = (
    idx: number,
    field: keyof Omit<DraftExercise, 'setEntries'>,
    value: string | number
  ) => {
    onExercisesChange((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex))
    );
  };

  const togglePerSetMode = (idx: number) => {
    onExercisesChange((prev) =>
      prev.map((ex, i) => {
        if (i !== idx) return ex;
        if (ex.setEntries && ex.setEntries.length > 0) {
          const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
          const pool = done.length > 0 ? done : ex.setEntries;
          const peak = Math.max(1, ...pool.map((s) => s.value || 0));
          return {
            ...ex,
            sets: Math.max(1, pool.length),
            amount: peak,
            setEntries: undefined,
          };
        }
        const count = Math.min(10, Math.max(1, ex.sets || 3));
        return {
          ...ex,
          setEntries: Array.from({ length: count }, () =>
            buildDefaultSet(ex.amount)
          ),
        };
      })
    );
  };

  const addSetEntry = (exIdx: number) => {
    onExercisesChange((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const current = ex.setEntries ?? [];
        if (current.length >= 30) return ex;
        const last = current[current.length - 1];
        return {
          ...ex,
          setEntries: [
            ...current,
            buildDefaultSet(last?.value ?? ex.amount, last?.weightKg),
          ],
        };
      })
    );
  };

  const updateSetEntry = (
    exIdx: number,
    setIdx: number,
    patch: Partial<ExerciseSetEntry>
  ) => {
    if (patch.completed === true) {
      setRestSignal((n) => n + 1);
    }
    onExercisesChange((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx || !ex.setEntries) return ex;
        return {
          ...ex,
          setEntries: ex.setEntries.map((s, si) =>
            si === setIdx ? { ...s, ...patch } : s
          ),
        };
      })
    );
  };

  const removeSetEntry = (exIdx: number, setIdx: number) => {
    onExercisesChange((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx || !ex.setEntries) return ex;
        const next = ex.setEntries.filter((_, si) => si !== setIdx);
        return { ...ex, setEntries: next.length > 0 ? next : undefined };
      })
    );
  };

  const removeExercise = (idx: number) => {
    onExercisesChange((prev) => prev.filter((_, i) => i !== idx));
  };

  const canSaveTemplate =
    title.trim().length > 0 && exercises.some((e) => e.name.trim().length > 0);

  return (
    <form
      onSubmit={onSubmit}
      className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-semibold tracking-tight text-lg text-zeqon-ink truncate">
            {editingId ? 'Edit Session' : 'Log Session'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="text-[10.5px] font-semibold text-zeqon-warm hover:underline flex-shrink-0"
            >
              Cancel
            </button>
          )}
        </div>
        <span
          title="Fixed XP tiers: Moderate +60, High +85, Max Effort +110"
          className="text-[11px] font-semibold text-zeqon-warm flex items-center gap-1 tabular-nums flex-shrink-0"
        >
          <GlossIcon name="chat-bolt" size={14} /> Fixed +
          {getFixedWorkoutXp(intensity)} XP
        </span>
      </div>

      {/* Saved Templates */}
      <WorkoutTemplatesBar
        templates={templates}
        onLoad={onLoadTemplate}
        onStartLive={onStartLiveTemplate}
        onDelete={onDeleteTemplate}
        onSaveCurrent={onSaveTemplate}
        canSaveCurrent={canSaveTemplate}
      />

      {/* Discipline Switch (hidden when user chose a single practice in Settings) */}
      {practice === 'both' && (
        <div className="neu-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
          {(['calisthenics', 'yoga'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                onCategoryChange(cat);
                setPickerQuery('');
              }}
              className={`py-2 rounded-xl text-xs font-semibold capitalize transition-colors duration-75 ${
                category === cat
                  ? 'neu-card text-zeqon-accent'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Rest Timer with auto-start + chime */}
      <RestTimerBar
        autoStartSignal={restSignal}
        autoStartEnabled={autoRest}
        onToggleAutoStart={() => setAutoRest((v) => !v)}
      />

      <div>
        <label
          htmlFor="workout-title"
          className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
        >
          Session Title
        </label>
        <input
          id="workout-title"
          name="workoutTitle"
          type="text"
          required
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          placeholder={
            category === 'yoga'
              ? 'e.g., Evening Yin & Breath Reset'
              : 'e.g., Rings Pull & Handstand Practice'
          }
          className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="workout-date"
            className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Date
          </label>
          <input
            id="workout-date"
            type="date"
            value={dateISO}
            onChange={(e) => onDateChange(e.target.value)}
            className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="workout-pillar"
            className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Pillar
          </label>
          <select
            id="workout-pillar"
            value={pillar}
            onChange={(e) => onPillarChange(e.target.value)}
            className="w-full neu-inset rounded-xl px-2.5 py-2 text-xs text-zeqon-ink outline-none"
          >
            {pillarList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label
            htmlFor="workout-duration"
            className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Duration (min)
          </label>
          <input
            id="workout-duration"
            name="durationMin"
            type="number"
            min={1}
            max={240}
            value={durationMin}
            onChange={(e) => onDurationChange(Number(e.target.value))}
            className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
          />
        </div>
        <div>
          <label
            htmlFor="workout-intensity"
            className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Intensity
          </label>
          <select
            id="workout-intensity"
            name="intensity"
            value={intensity}
            onChange={(e) =>
              onIntensityChange(e.target.value as WorkoutSession['intensity'])
            }
            className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
          >
            <option value="moderate">Moderate</option>
            <option value="high">High</option>
            <option value="max">Max Effort</option>
          </select>
        </div>
      </div>

      {/* Movements / Poses Builder */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            {category === 'yoga' ? 'Poses / Flows' : 'Movements / Holds'}
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowPicker((v) => !v)}
              className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink flex items-center gap-1"
            >
              <GlossIcon name="search" size={13} /> Quick Pick
            </button>
            <button
              type="button"
              onClick={addExerciseRow}
              className="text-xs font-semibold text-zeqon-accent flex items-center gap-1"
            >
              <GlossIcon name="plus" size={14} /> Add Row
            </button>
          </div>
        </div>

        {showPicker && (
          <div className="neu-inset rounded-2xl p-2.5 space-y-2">
            <input
              id="workout-picker-search"
              name="pickerSearch"
              type="text"
              aria-label={`Search ${category} movements`}
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder={`Search ${category} movements...`}
              className="w-full bg-transparent px-2 py-1 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none border-b border-black/[0.06] dark:border-white/[0.06]"
              autoFocus
            />
            <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pt-0.5">
              {filteredCatalog.length === 0 ? (
                <span className="text-[11px] text-zeqon-subtle px-1 py-1">
                  No matching movements.
                </span>
              ) : (
                filteredCatalog.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => addFromCatalog(item)}
                    className="neu-btn px-2.5 py-1 rounded-lg text-[10.5px] font-medium text-zeqon-ink hover:text-zeqon-accent transition-colors"
                  >
                    {item.name}
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {exercises.map((ex, idx) => {
          const hasSets = Boolean(ex.setEntries && ex.setEntries.length > 0);
          const lastPerf = ex.name.trim()
            ? getLastExercisePerformance(ex.name, ex.unit, allWorkouts, editingId)
            : null;

          return (
            <div key={idx} className="neu-inset rounded-2xl p-2 space-y-1.5">
              <div className="grid grid-cols-12 gap-1.5 items-center">
                <input
                  id={`workout-ex-name-${idx}`}
                  name={`exerciseName-${idx}`}
                  type="text"
                  aria-label="Movement name"
                  placeholder={
                    category === 'yoga' ? 'Pose / Flow' : 'Pull-ups / L-sit'
                  }
                  value={ex.name}
                  onChange={(e) => updateExercise(idx, 'name', e.target.value)}
                  className={`${
                    hasSets ? 'col-span-8' : 'col-span-5'
                  } bg-transparent text-xs font-medium text-zeqon-ink outline-none px-2`}
                />
                {!hasSets && (
                  <>
                    <input
                      id={`workout-ex-sets-${idx}`}
                      name={`exerciseSets-${idx}`}
                      type="number"
                      min={1}
                      aria-label="Sets"
                      title="Sets / Rounds"
                      value={ex.sets}
                      onChange={(e) =>
                        updateExercise(idx, 'sets', Number(e.target.value))
                      }
                      className="col-span-2 bg-transparent text-xs text-center text-zeqon-ink outline-none tabular-nums"
                    />
                    <input
                      id={`workout-ex-amount-${idx}`}
                      name={`exerciseAmount-${idx}`}
                      type="number"
                      min={1}
                      aria-label="Reps or duration"
                      title="Reps or Duration"
                      value={ex.amount}
                      onChange={(e) =>
                        updateExercise(idx, 'amount', Number(e.target.value))
                      }
                      className="col-span-2 bg-transparent text-xs text-center text-zeqon-ink outline-none tabular-nums"
                    />
                  </>
                )}
                <select
                  id={`workout-ex-unit-${idx}`}
                  name={`exerciseUnit-${idx}`}
                  aria-label="Movement unit"
                  value={ex.unit}
                  onChange={(e) =>
                    updateExercise(
                      idx,
                      'unit',
                      e.target.value as ExerciseEntry['unit']
                    )
                  }
                  className={`${
                    hasSets ? 'col-span-3' : 'col-span-2'
                  } bg-transparent text-[11px] font-semibold text-zeqon-muted outline-none`}
                >
                  <option value="reps">reps</option>
                  <option value="sec">sec</option>
                  <option value="min">min</option>
                  <option value="kg">kg</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeExercise(idx)}
                  className="col-span-1 text-zeqon-subtle hover:text-zeqon-warm flex justify-center"
                  aria-label="Remove movement"
                >
                  <GlossIcon name="trash" size={14} />
                </button>
              </div>

              {lastPerf && (
                <p className="px-2 text-[10px] text-zeqon-subtle tabular-nums">
                  Last ({lastPerf.dateISO}):{' '}
                  <span className="font-semibold text-zeqon-accent">
                    {lastPerf.summary}
                  </span>
                </p>
              )}

              <div className="flex items-center justify-between px-2">
                <button
                  type="button"
                  onClick={() => togglePerSetMode(idx)}
                  className="text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-accent transition-colors"
                >
                  {hasSets ? 'Use summary row' : '+ Log individual sets'}
                </button>
                {hasSets && (
                  <button
                    type="button"
                    onClick={() => addSetEntry(idx)}
                    className="text-[10.5px] font-semibold text-zeqon-accent"
                  >
                    + Add Set
                  </button>
                )}
              </div>

              {hasSets && ex.setEntries && (
                <div className="space-y-1.5 px-1 pb-1">
                  <div className="grid grid-cols-12 gap-1 px-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    <span className="col-span-2">Set</span>
                    <span className="col-span-4">{ex.unit}</span>
                    <span className="col-span-3">+kg</span>
                    <span className="col-span-2 text-center">Done</span>
                    <span className="col-span-1" />
                  </div>
                  {ex.setEntries.map((setItem, sIdx) => (
                    <div
                      key={sIdx}
                      className={`grid grid-cols-12 gap-1 items-center rounded-xl px-1.5 py-1 ${
                        setItem.completed
                          ? 'bg-zeqon-accent/[0.09]'
                          : 'bg-black/[0.02] dark:bg-white/[0.02]'
                      }`}
                    >
                      <span className="col-span-2 text-[11px] font-semibold text-zeqon-subtle tabular-nums">
                        #{sIdx + 1}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={2000}
                        aria-label={`Set ${sIdx + 1} ${ex.unit}`}
                        value={setItem.value}
                        onChange={(e) =>
                          updateSetEntry(idx, sIdx, {
                            value: Number(e.target.value),
                          })
                        }
                        className="col-span-4 bg-transparent text-xs font-medium text-zeqon-ink outline-none tabular-nums"
                      />
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step="0.5"
                        placeholder="BW"
                        aria-label={`Set ${sIdx + 1} added kg`}
                        value={setItem.weightKg ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateSetEntry(idx, sIdx, {
                            weightKg: raw === '' ? undefined : Number(raw),
                          });
                        }}
                        className="col-span-3 bg-transparent text-xs text-zeqon-muted placeholder:text-zeqon-subtle/70 outline-none tabular-nums"
                      />
                      <div className="col-span-2 flex justify-center">
                        <button
                          type="button"
                          aria-label={`Mark set ${sIdx + 1} completed`}
                          onClick={() =>
                            updateSetEntry(idx, sIdx, {
                              completed: !setItem.completed,
                            })
                          }
                          className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                            setItem.completed
                              ? 'bg-zeqon-accent text-[#0d0e10]'
                              : 'neu-btn text-transparent'
                          }`}
                        >
                          <GlossIcon name="check" size={12} strokeWidth={16} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSetEntry(idx, sIdx)}
                        aria-label={`Remove set ${sIdx + 1}`}
                        className="col-span-1 text-zeqon-subtle hover:text-zeqon-warm flex justify-center"
                      >
                        <GlossIcon name="close" size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <input
        id="workout-notes"
        name="workoutNotes"
        type="text"
        aria-label="Workout notes"
        value={notes}
        onChange={(e) => onNotesChange(e.target.value)}
        placeholder="Form cues, breath cadence, or balance notes..."
        className="w-full neu-inset rounded-2xl px-4 py-2 text-xs text-zeqon-ink outline-none"
      />

      <button
        type="submit"
        className="w-full py-3 rounded-2xl text-xs font-bold neu-action"
      >
        {editingId ? 'Save Changes' : 'Lock Session & Claim XP'}
      </button>
    </form>
  );
};
