import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatMonthKeyLabel,
  getMonthBounds,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { entitiesApi } from '../../lib/api';
import {
  ExerciseEntry,
  LifePillar,
  WorkoutSession,
  WorkoutTemplate,
} from '../../types/zeqon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader } from '../../components/ui/Primitives';
import { WorkoutFormCard, type DraftExercise } from './WorkoutFormCard';
import { WorkoutLogCard } from './WorkoutLogCard';
import { WorkoutProgressPanel } from './WorkoutProgressPanel';
import { WorkoutStreakCalendar } from './WorkoutStreakCalendar';

function sanitizeExercises(exercises: DraftExercise[]): ExerciseEntry[] {
  return exercises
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
        const summaryPool = completedSets.length > 0 ? completedSets : cleanSets;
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
}

export const WorkoutsModule: React.FC = () => {
  const {
    state,
    authMode,
    pillars,
    pillarList,
    personalBests,
    workoutPrExerciseIds,
  } = useZeqonData();
  const { addWorkout, updateWorkout, deleteWorkout } = useZeqonActions();

  const currentMonthKey = useMemo(() => toMonthKey(), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [selectedDateFilter, setSelectedDateFilter] = useState<string | null>(
    null
  );
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | WorkoutSession['category']
  >('all');

  const defaultCategory: WorkoutSession['category'] =
    state.settings.primaryPractice === 'yoga' ? 'yoga' : 'calisthenics';
  const resolveDefaultPillar = useCallback(
    (cat: WorkoutSession['category']): LifePillar => {
      const preferred = cat === 'yoga' ? 'mental' : 'physical';
      return pillars[preferred] ? preferred : pillarList[0]?.id ?? preferred;
    },
    [pillars, pillarList]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<WorkoutSession['category']>(defaultCategory);
  const [pillar, setPillar] = useState<LifePillar>(() =>
    resolveDefaultPillar(defaultCategory)
  );
  const [dateISO, setDateISO] = useState<string>(() => toDateKey());
  const [durationMin, setDurationMin] = useState(40);
  const [intensity, setIntensity] =
    useState<WorkoutSession['intensity']>('high');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<DraftExercise[]>([
    { name: '', sets: 3, amount: 12, unit: 'reps' },
  ]);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);

  useEffect(() => {
    if (authMode !== 'authenticated') return;
    let active = true;
    entitiesApi
      .listWorkoutTemplates()
      .then((res) => {
        if (active) setTemplates(res.templates);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authMode]);

  const resetForm = (nextCat: WorkoutSession['category'] = category) => {
    const todayKey = toDateKey();
    const bounds = getMonthBounds(selectedMonth);
    setEditingId(null);
    setTitle('');
    setNotes('');
    setDateISO(
      selectedMonth === currentMonthKey
        ? todayKey
        : bounds.end < todayKey
          ? bounds.end
          : todayKey
    );
    setExercises([
      {
        name: '',
        sets: 3,
        amount: nextCat === 'yoga' ? 60 : 10,
        unit: nextCat === 'yoga' ? 'sec' : 'reps',
      },
    ]);
  };

  const handleCategoryChange = (cat: WorkoutSession['category']) => {
    setCategory(cat);
    setPillar(resolveDefaultPillar(cat));
  };

  const handleSelectCalendarDate = (dateKey: string) => {
    if (selectedDateFilter === dateKey) {
      setSelectedDateFilter(null);
    } else {
      setSelectedDateFilter(dateKey);
      setDateISO(dateKey);
    }
  };

  const handleLoadIntoForm = (wo: WorkoutSession, asEdit: boolean) => {
    setEditingId(asEdit ? wo.id : null);
    setTitle(wo.title);
    setCategory(wo.category);
    setPillar(wo.pillar);
    setDateISO(asEdit ? wo.dateISO : toDateKey());
    setDurationMin(wo.durationMin);
    setIntensity(wo.intensity);
    setNotes(wo.notes ?? '');
    setExercises(
      wo.exercises.length > 0
        ? wo.exercises.map(({ id: _id, ...rest }) => ({
            ...rest,
            setEntries: rest.setEntries?.map((s) => ({
              ...s,
              completed: asEdit ? s.completed : false,
            })),
          }))
        : [
            {
              name: '',
              sets: 3,
              amount: wo.category === 'yoga' ? 60 : 10,
              unit: wo.category === 'yoga' ? 'sec' : 'reps',
            },
          ]
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveTemplateFromDraft = async () => {
    const cleanName = title.trim();
    const valid = sanitizeExercises(exercises);
    if (!cleanName || valid.length === 0) return;
    const tpl: WorkoutTemplate = {
      id: `wtpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName.slice(0, 80),
      category,
      pillar,
      durationMin: Number(durationMin) || 35,
      intensity,
      exercises: valid,
      notes: notes.trim() || undefined,
    };
    setTemplates((prev) => [tpl, ...prev]);
    await entitiesApi.createWorkoutTemplate(tpl).catch(() => {});
  };

  const handleSaveTemplateFromSession = async (wo: WorkoutSession) => {
    const tpl: WorkoutTemplate = {
      id: `wtpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: wo.title.slice(0, 80),
      category: wo.category,
      pillar: wo.pillar,
      durationMin: wo.durationMin,
      intensity: wo.intensity,
      exercises: wo.exercises,
      notes: wo.notes,
    };
    setTemplates((prev) => [tpl, ...prev]);
    await entitiesApi.createWorkoutTemplate(tpl).catch(() => {});
  };

  const handleLoadTemplate = (tpl: WorkoutTemplate) => {
    setEditingId(null);
    setTitle(tpl.name);
    setCategory(tpl.category);
    setPillar(tpl.pillar);
    setDurationMin(tpl.durationMin);
    setIntensity(tpl.intensity);
    setNotes(tpl.notes ?? '');
    setExercises(
      tpl.exercises.length > 0
        ? tpl.exercises.map(({ id: _id, ...rest }) => ({
            ...rest,
            setEntries: rest.setEntries?.map((s) => ({ ...s, completed: false })),
          }))
        : [{ name: '', sets: 3, amount: 10, unit: 'reps' }]
    );
  };

  const handleDeleteTemplate = async (id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    await entitiesApi.deleteWorkoutTemplate(id).catch(() => {});
  };

  const handleLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const validExercises = sanitizeExercises(exercises);
    const payload = {
      title: title.trim(),
      category,
      pillar: pillars[pillar] ? pillar : resolveDefaultPillar(category),
      dateISO: /^\d{4}-\d{2}-\d{2}$/.test(dateISO) ? dateISO : toDateKey(),
      durationMin: Number(durationMin) || 35,
      intensity,
      exercises: validExercises,
      notes: notes.trim() || undefined,
    };

    if (editingId) {
      updateWorkout(editingId, payload);
    } else {
      addWorkout(payload);
    }
    resetForm(category);
  };

  const monthWorkouts = useMemo(
    () => state.workouts.filter((w) => w.dateISO.startsWith(selectedMonth)),
    [state.workouts, selectedMonth]
  );

  const visibleWorkouts = useMemo(() => {
    return monthWorkouts.filter((w) => {
      const catOk = categoryFilter === 'all' || w.category === categoryFilter;
      const dateOk = !selectedDateFilter || w.dateISO === selectedDateFilter;
      return catOk && dateOk;
    });
  }, [monthWorkouts, categoryFilter, selectedDateFilter]);

  const caliCount = monthWorkouts.filter(
    (w) => w.category === 'calisthenics'
  ).length;
  const yogaCount = monthWorkouts.filter((w) => w.category === 'yoga').length;
  const totalMins = monthWorkouts.reduce((s, w) => s + w.durationMin, 0);
  const avgMins =
    monthWorkouts.length > 0 ? Math.round(totalMins / monthWorkouts.length) : 0;

  return (
    <div className="space-y-4">
      <ModuleHeader
        eyebrow="Body & Flow"
        title="Workout Logger"
        subtitle={`Focused cleanly on Calisthenics & Yoga. Viewing ${formatMonthKeyLabel(selectedMonth)}.`}
        actions={
          <MonthNavigator
            monthKey={selectedMonth}
            onChange={(next) => {
              setSelectedMonth(next);
              setSelectedDateFilter(null);
            }}
          />
        }
      />

      {/* Out-of-the-Box Asymmetric Bento Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left Anchor Tile: Compact Strava-style Streak Calendar */}
        <div className="lg:col-span-5">
          <WorkoutStreakCalendar
            monthKey={selectedMonth}
            workouts={state.workouts}
            selectedDate={selectedDateFilter}
            onSelectDate={handleSelectCalendarDate}
          />
        </div>

        {/* Right Bento Cluster: 4 KPI Micro-Tiles + Progression Chart + Volume & PR Vault */}
        <div className="lg:col-span-7 flex flex-col gap-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="neu-card rounded-2xl p-3.5 flex flex-col justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Calisthenics
              </p>
              <p className="font-semibold tracking-tight text-2xl text-zeqon-ink mt-1 tabular-nums">
                {caliCount}
              </p>
            </div>
            <div className="neu-card rounded-2xl p-3.5 flex flex-col justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Yoga &amp; Flow
              </p>
              <p className="font-semibold tracking-tight text-2xl text-zeqon-ink mt-1 tabular-nums">
                {yogaCount}
              </p>
            </div>
            <div className="neu-card rounded-2xl p-3.5 flex flex-col justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Total Time
              </p>
              <p className="font-semibold tracking-tight text-2xl text-zeqon-ink mt-1 tabular-nums">
                {totalMins}
                <span className="text-xs font-medium ml-0.5 text-zeqon-muted">m</span>
              </p>
            </div>
            <div className="neu-card rounded-2xl p-3.5 flex flex-col justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Avg Session
              </p>
              <p className="font-semibold tracking-tight text-2xl text-zeqon-ink mt-1 tabular-nums">
                {avgMins}
                <span className="text-xs font-medium ml-0.5 text-zeqon-muted">
                  m
                </span>
              </p>
            </div>
          </div>

          <WorkoutProgressPanel
            monthWorkouts={monthWorkouts}
            allWorkouts={state.workouts}
            personalBests={personalBests}
          />
        </div>
      </div>

      {/* Bottom Action Bento: Sticky Logger + Logbook */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-5 xl:sticky xl:top-5">
          <WorkoutFormCard
            editingId={editingId}
            title={title}
            category={category}
            pillar={pillar}
            dateISO={dateISO}
            durationMin={durationMin}
            intensity={intensity}
            notes={notes}
            exercises={exercises}
            pillarList={pillarList}
            allWorkouts={state.workouts}
            templates={templates}
            onTitleChange={setTitle}
            onCategoryChange={handleCategoryChange}
            onPillarChange={setPillar}
            onDateChange={setDateISO}
            onDurationChange={setDurationMin}
            onIntensityChange={setIntensity}
            onNotesChange={setNotes}
            onExercisesChange={setExercises}
            onLoadTemplate={handleLoadTemplate}
            onDeleteTemplate={(id) => void handleDeleteTemplate(id)}
            onSaveTemplate={() => void handleSaveTemplateFromDraft()}
            onCancelEdit={() => resetForm(category)}
            onSubmit={handleLog}
          />
        </div>

        {/* Session Logbook */}
        <div className="xl:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold tracking-tight text-lg text-zeqon-ink">
              Logbook
            </h3>
            <div className="neu-inset rounded-xl p-1 flex gap-1">
              {(['all', 'calisthenics', 'yoga'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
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
                No sessions logged{selectedDateFilter ? ` on ${selectedDateFilter}` : ' yet'}
              </p>
              <p className="text-xs text-zeqon-muted">
                {selectedDateFilter
                  ? 'Use the form on the left (already set to this date) to backfill it.'
                  : 'Log your first Calisthenics or Yoga session using the panel on the left.'}
              </p>
            </div>
          )}

          {visibleWorkouts.map((wo) => (
            <WorkoutLogCard
              key={wo.id}
              workout={wo}
              prExerciseIds={workoutPrExerciseIds}
              onEdit={(w) => handleLoadIntoForm(w, true)}
              onRepeat={(w) => handleLoadIntoForm(w, false)}
              onSaveTemplate={(w) => void handleSaveTemplateFromSession(w)}
              onDelete={deleteWorkout}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
