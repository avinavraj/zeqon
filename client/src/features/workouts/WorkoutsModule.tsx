import React, { useMemo, useState } from 'react';
import {
  formatMonthKeyLabel,
  getMonthBounds,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import {
  getFixedWorkoutXp,
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import {
  ExerciseEntry,
  ExerciseSetEntry,
  WorkoutSession,
} from '../../types/zeqon';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader, PillarBadge } from '../../components/ui/Primitives';
import { EXERCISE_CATALOG, type QuickPickMovement } from './exerciseCatalog';
import { RestTimerBar } from './RestTimerBar';

type DraftExercise = Omit<ExerciseEntry, 'id'>;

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

export const WorkoutsModule: React.FC = () => {
  const {
    state,
    pillars,
    pillarList,
    personalBests,
    workoutPrExerciseIds,
  } = useZeqonData();
  const { addWorkout, deleteWorkout } = useZeqonActions();

  const currentMonthKey = useMemo(() => toMonthKey(), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | WorkoutSession['category']
  >('all');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<WorkoutSession['category']>(
    state.settings.primaryPractice === 'yoga' ? 'yoga' : 'calisthenics'
  );
  const [durationMin, setDurationMin] = useState(40);
  const [intensity, setIntensity] =
    useState<WorkoutSession['intensity']>('high');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<DraftExercise[]>([
    { name: '', sets: 3, amount: 12, unit: 'reps' },
  ]);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  const filteredCatalog = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((m) => {
      if (m.category !== category) return false;
      return !q || m.name.toLowerCase().includes(q);
    });
  }, [category, pickerQuery]);

  const addExerciseRow = () => {
    setExercises((prev) => [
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
    setExercises((prev) => {
      const hasOnlyBlank =
        prev.length === 1 && !prev[0].name.trim();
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
    setExercises((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex))
    );
  };

  const togglePerSetMode = (idx: number) => {
    setExercises((prev) =>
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
    setExercises((prev) =>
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
    setExercises((prev) =>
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
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx || !ex.setEntries) return ex;
        const next = ex.setEntries.filter((_, si) => si !== setIdx);
        return { ...ex, setEntries: next.length > 0 ? next : undefined };
      })
    );
  };

  const removeExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const validExercises: ExerciseEntry[] = exercises
      .filter((ex) => ex.name.trim())
      .map((ex, idx) => {
        if (ex.setEntries && ex.setEntries.length > 0) {
          const cleanSets = ex.setEntries.map((s) => ({
            value: Math.max(0, Math.min(2000, Math.round(Number(s.value) || 0))),
            weightKg:
              typeof s.weightKg === 'number' && s.weightKg > 0
                ? Math.min(500, s.weightKg)
                : undefined,
            completed: Boolean(s.completed),
          }));
          const completedSets = cleanSets.filter(
            (s) => s.completed && s.value > 0
          );
          const summaryPool =
            completedSets.length > 0 ? completedSets : cleanSets;
          const peakAmount = Math.max(
            1,
            ...summaryPool.map((s) => s.value || 0)
          );
          return {
            id: `ex-${Date.now()}-${idx}`,
            name: ex.name.trim(),
            sets: Math.max(1, completedSets.length || cleanSets.length),
            amount: peakAmount,
            unit: ex.unit,
            setEntries: cleanSets,
          };
        }

        return {
          ...ex,
          name: ex.name.trim(),
          sets: Math.max(1, Number(ex.sets) || 1),
          amount: Math.max(1, Number(ex.amount) || 1),
          id: `ex-${Date.now()}-${idx}`,
        };
      });

    const preferred = category === 'yoga' ? 'mental' : 'physical';
    const todayKey = toDateKey();
    const bounds = getMonthBounds(selectedMonth);
    const defaultDateISO =
      selectedMonth === currentMonthKey
        ? todayKey
        : bounds.end < todayKey
          ? bounds.end
          : todayKey;
    addWorkout({
      title: title.trim(),
      category,
      pillar: pillars[preferred] ? preferred : pillarList[0]?.id ?? preferred,
      dateISO: defaultDateISO,
      durationMin: Number(durationMin) || 35,
      intensity,
      exercises: validExercises,
      notes: notes.trim() || undefined,
    });
    setTitle('');
    setNotes('');
    setExercises([
      {
        name: '',
        sets: 3,
        amount: category === 'yoga' ? 60 : 10,
        unit: category === 'yoga' ? 'sec' : 'reps',
      },
    ]);
  };

  const monthWorkouts = useMemo(
    () => state.workouts.filter((w) => w.dateISO.startsWith(selectedMonth)),
    [state.workouts, selectedMonth]
  );

  const visibleWorkouts = useMemo(
    () =>
      categoryFilter === 'all'
        ? monthWorkouts
        : monthWorkouts.filter((w) => w.category === categoryFilter),
    [monthWorkouts, categoryFilter]
  );

  const caliCount = monthWorkouts.filter(
    (w) => w.category === 'calisthenics'
  ).length;
  const yogaCount = monthWorkouts.filter((w) => w.category === 'yoga').length;
  const totalMins = monthWorkouts.reduce((s, w) => s + w.durationMin, 0);

  return (
    <div>
      <ModuleHeader
        eyebrow="Body & Flow"
        title="Workout Logger"
        subtitle={`Focused cleanly on Calisthenics & Yoga. Viewing ${formatMonthKeyLabel(selectedMonth)}.`}
        actions={
          <MonthNavigator
            monthKey={selectedMonth}
            onChange={setSelectedMonth}
          />
        }
      />

      {/* Top Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mb-4">
        <div className="neu-card rounded-2xl p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Calisthenics Sessions
          </p>
          <p className="font-bold tracking-tight text-2xl text-zeqon-ink mt-0.5 tabular-nums">
            {caliCount}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Yoga & Mobility
          </p>
          <p className="font-bold tracking-tight text-2xl text-zeqon-ink mt-0.5 tabular-nums">
            {yogaCount}
          </p>
        </div>
        <div className="neu-card rounded-2xl p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Total Practice Time
          </p>
          <p className="font-bold tracking-tight text-2xl text-zeqon-ink mt-0.5 tabular-nums">
            {totalMins} min
          </p>
        </div>
      </div>

      {/* Calisthenics & Yoga Personal Bests */}
      {personalBests.length > 0 && (
        <div className="neu-card rounded-2xl p-3.5 sm:p-4 mb-4">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Personal Bests (PRs)
            </span>
            <span className="text-[10.5px] text-zeqon-muted tabular-nums">
              {personalBests.length} tracked movements
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {personalBests.slice(0, 6).map((pr) => (
              <div
                key={pr.key}
                className="neu-inset rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs"
              >
                <span className="font-medium text-zeqon-ink">{pr.name}</span>
                {pr.estimated1Rm !== undefined ? (
                  <span className="font-bold text-zeqon-accent tabular-nums">
                    +{pr.bestWeightKg}kg • e1RM {pr.estimated1Rm}kg
                  </span>
                ) : (
                  <span className="font-bold text-zeqon-accent tabular-nums">
                    {pr.bestAmount} {pr.unit}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Session Logger Form */}
        <form
          onSubmit={handleLog}
          className="xl:col-span-5 liquid-glass rounded-2xl p-4 sm:p-5 space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold tracking-tight text-lg text-zeqon-ink">
              Log Session
            </h2>
            <span
              title="Fixed XP tiers: Moderate +60, High +85, Max Effort +110"
              className="text-[11px] font-semibold text-zeqon-warm flex items-center gap-1 tabular-nums"
            >
              <GlossIcon name="chat-bolt" size={14} /> Fixed +
              {getFixedWorkoutXp(intensity)} XP
            </span>
          </div>

          {/* Discipline Switch */}
          <div className="neu-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
            {(['calisthenics', 'yoga'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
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

          {/* Compact On-Demand Rest Timer */}
          <RestTimerBar />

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
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === 'yoga'
                  ? 'e.g., Evening Yin & Breath Reset'
                  : 'e.g., Rings Pull & Handstand Practice'
              }
              className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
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
                min={5}
                max={240}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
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
                  setIntensity(e.target.value as WorkoutSession['intensity'])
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
                  type="text"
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
              return (
                <div
                  key={idx}
                  className="neu-inset rounded-2xl p-2 space-y-2"
                >
                  <div className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder={
                        category === 'yoga' ? 'Pose / Flow' : 'Pull-ups / L-sit'
                      }
                      value={ex.name}
                      onChange={(e) =>
                        updateExercise(idx, 'name', e.target.value)
                      }
                      className={`${hasSets ? 'col-span-8' : 'col-span-5'} bg-transparent text-xs font-medium text-zeqon-ink outline-none px-2`}
                    />
                    {!hasSets && (
                      <>
                        <input
                          type="number"
                          min={1}
                          title="Sets / Rounds"
                          value={ex.sets}
                          onChange={(e) =>
                            updateExercise(idx, 'sets', Number(e.target.value))
                          }
                          className="col-span-2 bg-transparent text-xs text-center text-zeqon-ink outline-none tabular-nums"
                        />
                        <input
                          type="number"
                          min={1}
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
                      value={ex.unit}
                      onChange={(e) =>
                        updateExercise(
                          idx,
                          'unit',
                          e.target.value as ExerciseEntry['unit']
                        )
                      }
                      className={`${hasSets ? 'col-span-3' : 'col-span-2'} bg-transparent text-[11px] font-semibold text-zeqon-muted outline-none`}
                    >
                      <option value="reps">reps</option>
                      <option value="sec">sec</option>
                      <option value="min">min</option>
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
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Form cues, breath cadence, or balance notes..."
            className="w-full neu-inset rounded-2xl px-4 py-2 text-xs text-zeqon-ink outline-none"
          />

          <button
            type="submit"
            className="w-full py-3 rounded-2xl text-xs font-bold neu-action"
          >
            Lock Session & Claim XP
          </button>
        </form>

        {/* Session Logbook */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold tracking-tight text-lg text-zeqon-ink">
              Logbook
            </h3>
            <div className="neu-inset rounded-xl p-1 flex gap-1">
              {(['all', 'calisthenics', 'yoga'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setCategoryFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                    categoryFilter === tab
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {visibleWorkouts.length === 0 && (
            <div className="neu-card rounded-2xl p-8 text-center space-y-1.5">
              <p className="font-semibold tracking-tight text-lg text-zeqon-ink">
                No sessions logged yet
              </p>
              <p className="text-xs text-zeqon-muted">
                Log your first Calisthenics or Yoga session using the panel on
                the left.
              </p>
            </div>
          )}

          {visibleWorkouts.map((wo) => (
            <div
              key={wo.id}
              className="neu-card neu-card-hover rounded-2xl p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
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

                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 rounded-full neu-inset text-xs font-semibold text-zeqon-ink tabular-nums">
                    +{wo.xpEarned} XP
                  </span>
                  <button
                    onClick={() => deleteWorkout(wo.id)}
                    className="p-1.5 text-zeqon-subtle hover:text-zeqon-warm"
                    title="Delete workout"
                  >
                    <GlossIcon name="trash" size={15} />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-zeqon-muted mb-3 tabular-nums">
                <span className="flex items-center gap-1.5">
                  <GlossIcon
                    name="stopwatch"
                    size={14}
                    className="text-zeqon-muted"
                  />
                  {wo.durationMin} mins
                </span>
                <span className="flex items-center gap-1.5">
                  <GlossIcon
                    name="activity"
                    size={14}
                    className="text-zeqon-muted"
                  />
                  {wo.exercises.length}{' '}
                  {wo.category === 'yoga' ? 'flows' : 'movements'}
                </span>
                <span className="flex items-center gap-1.5">
                  <GlossIcon
                    name="sparkles"
                    size={14}
                    className="text-zeqon-muted"
                  />
                  {wo.intensity} effort
                </span>
              </div>

              {wo.exercises.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {wo.exercises.map((ex) => {
                    const isPr = workoutPrExerciseIds.includes(ex.id);
                    const hasPerSet = Boolean(
                      ex.setEntries && ex.setEntries.length > 0
                    );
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
                                style={{
                                  backgroundColor: 'rgba(249, 152, 32, 0.16)',
                                }}
                              >
                                PR
                              </span>
                            )}
                          </div>
                          <span className="text-zeqon-muted font-medium flex-shrink-0 tabular-nums">
                            {ex.sets}×{ex.amount} {ex.unit}
                          </span>
                        </div>
                        {hasPerSet && ex.setEntries && (() => {
                          const anyCompleted = ex.setEntries.some((item) => item.completed);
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
                <p className="text-xs text-zeqon-muted italic mt-3">
                  “{wo.notes}”
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
