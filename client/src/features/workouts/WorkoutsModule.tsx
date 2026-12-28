import React, { useMemo, useState } from 'react';
import {
  formatMonthKeyLabel,
  getMonthBounds,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import { getFixedWorkoutXp, useZeqon } from '../../app/providers/ZeqonContext';
import { ExerciseEntry, WorkoutSession } from '../../types/zeqon';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader, PillarBadge } from '../../components/ui/Primitives';

export const WorkoutsModule: React.FC = () => {
  const {
    state,
    pillars,
    pillarList,
    personalBests,
    workoutPrExerciseIds,
    addWorkout,
    deleteWorkout,
  } = useZeqon();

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
  const [exercises, setExercises] = useState<Array<Omit<ExerciseEntry, 'id'>>>([
    { name: '', sets: 3, amount: 12, unit: 'reps' },
  ]);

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

  const updateExercise = (
    idx: number,
    field: keyof Omit<ExerciseEntry, 'id'>,
    value: string | number
  ) => {
    setExercises((prev) =>
      prev.map((ex, i) => (i === idx ? { ...ex, [field]: value } : ex))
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
      .map((ex, idx) => ({
        ...ex,
        id: `ex-${Date.now()}-${idx}`,
      }));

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
                <span className="font-bold text-zeqon-accent tabular-nums">
                  {pr.bestAmount} {pr.unit}
                </span>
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
            <h2 className="font-semibold tracking-tight text-lg text-zeqon-ink">Log Session</h2>
            <span
              title="Fixed XP tiers: Moderate +60, High +85, Max Effort +110"
              className="text-[11px] font-semibold text-zeqon-warm flex items-center gap-1 tabular-nums"
            >
              <GlossIcon name="chat-bolt" size={14} /> Fixed +{getFixedWorkoutXp(intensity)} XP
            </span>
          </div>

          {/* Discipline Switch */}
          <div className="neu-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
            {(['calisthenics', 'yoga'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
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

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
              Session Title
            </label>
            <input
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
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                Duration (min)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                Intensity
              </label>
              <select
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
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                {category === 'yoga' ? 'Poses / Flows' : 'Movements / Holds'}
              </span>
              <button
                type="button"
                onClick={addExerciseRow}
                className="text-xs font-semibold text-zeqon-accent flex items-center gap-1"
              >
                <GlossIcon name="plus" size={14} /> Add Row
              </button>
            </div>

            {exercises.map((ex, idx) => (
              <div
                key={idx}
                className="neu-inset rounded-2xl p-2 grid grid-cols-12 gap-1.5 items-center"
              >
                <input
                  type="text"
                  placeholder={
                    category === 'yoga' ? 'Pose / Flow' : 'Pull-ups / L-sit'
                  }
                  value={ex.name}
                  onChange={(e) => updateExercise(idx, 'name', e.target.value)}
                  className="col-span-5 bg-transparent text-xs font-medium text-zeqon-ink outline-none px-2"
                />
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
                <select
                  value={ex.unit}
                  onChange={(e) =>
                    updateExercise(
                      idx,
                      'unit',
                      e.target.value as ExerciseEntry['unit']
                    )
                  }
                  className="col-span-2 bg-transparent text-[11px] font-semibold text-zeqon-muted outline-none"
                >
                  <option value="reps">reps</option>
                  <option value="sec">sec</option>
                  <option value="min">min</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeExercise(idx)}
                  className="col-span-1 text-zeqon-subtle hover:text-zeqon-warm flex justify-center"
                >
                  <GlossIcon name="trash" size={14} />
                </button>
              </div>
            ))}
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
            <h3 className="font-semibold tracking-tight text-lg text-zeqon-ink">Logbook</h3>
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
                  <GlossIcon name="stopwatch" size={14} className="text-zeqon-muted" />
                  {wo.durationMin} mins
                </span>
                <span className="flex items-center gap-1.5">
                  <GlossIcon name="activity" size={14} className="text-zeqon-muted" />
                  {wo.exercises.length}{' '}
                  {wo.category === 'yoga' ? 'flows' : 'movements'}
                </span>
                <span className="flex items-center gap-1.5">
                  <GlossIcon name="sparkles" size={14} className="text-zeqon-muted" />
                  {wo.intensity} effort
                </span>
              </div>

              {wo.exercises.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {wo.exercises.map((ex) => {
                    const isPr = workoutPrExerciseIds.includes(ex.id);
                    return (
                      <div
                        key={ex.id}
                        className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between text-xs gap-2"
                      >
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
