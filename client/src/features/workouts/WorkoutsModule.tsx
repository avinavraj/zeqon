import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatMonthKeyLabel,
  getMonthBounds,
  toDateKey,
} from '../../../../shared/dateUtils';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { useClock } from '../../hooks/useClock';
import { entitiesApi } from '../../lib/api';
import {
  ExerciseEntry,
  LifePillar,
  WorkoutSession,
  WorkoutTemplate,
} from '../../types/zeqon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader } from '../../components/ui/Primitives';
import { DRAFT_STORAGE_KEY } from './activeWorkoutHelpers';
import { ActiveWorkoutModal } from './ActiveWorkoutModal';
import { ExerciseLibraryDrawer } from './ExerciseLibraryDrawer';
import { suggestDefaultUnit, type RepDbExercise } from './repdbService';
import { SkillTreesDrawer } from './SkillTreesDrawer';
import { WorkoutFormCard, type DraftExercise } from './WorkoutFormCard';
import { WorkoutLogCard } from './WorkoutLogCard';
import { WorkoutProgressPanel } from './WorkoutProgressPanel';
import { WorkoutStreakCalendar } from './WorkoutStreakCalendar';
import { WorkoutSummaryShareModal } from './WorkoutSummaryShareModal';
import { WeeklyMuscleBalance } from './WeeklyMuscleBalance';
import { WeeklyPlanCard } from './WeeklyPlanCard';
import { YogaFlowModal } from './YogaFlowModal';
import { YogaTreesDrawer } from './YogaTreesDrawer';
import { buildWorkoutStreakCalendar } from './workoutUtils';
import { subscribeQuickAction } from '../../lib/quickActions';

function sanitizeExercises(exercises: DraftExercise[]): ExerciseEntry[] {
  return exercises
    .filter((ex) => ex.name.trim())
    .slice(0, 40)
    .map((ex, idx) => {
      const cleanName = ex.name.trim().slice(0, 80);
      if (ex.setEntries && ex.setEntries.length > 0) {
        const cleanSets = ex.setEntries.slice(0, 30).map((s) => ({
          value: Math.max(0, Math.min(2000, Math.round(Number(s.value) || 0))),
          weightKg:
            typeof s.weightKg === 'number' && Number.isFinite(s.weightKg) && s.weightKg > 0
              ? Math.min(500, s.weightKg)
              : undefined,
          completed: Boolean(s.completed),
          tag: s.tag && s.tag !== 'normal' ? s.tag : undefined,
          rpe:
            typeof s.rpe === 'number' && s.rpe >= 6 && s.rpe <= 10
              ? s.rpe
              : undefined,
        }));
        const completedSets = cleanSets.filter(
          (s) => s.completed && s.value > 0
        );
        const summaryPool = completedSets.length > 0 ? completedSets : cleanSets;
        const peakAmount = Math.max(
          1,
          Math.min(2000, Math.round(Math.max(0, ...summaryPool.map((s) => s.value || 0))))
        );
        return {
          id: `ex-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          name: cleanName,
          sets: Math.max(1, Math.min(100, completedSets.length || cleanSets.length)),
          amount: peakAmount,
          unit: ex.unit,
          setEntries: cleanSets,
          supersetGroup: ex.supersetGroup,
        };
      }

      return {
        ...ex,
        name: cleanName,
        sets: Math.max(1, Math.min(100, Math.round(Number(ex.sets) || 1))),
        amount: Math.max(1, Math.min(2000, Math.round(Number(ex.amount) || 1))),
        id: `ex-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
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
  const { addWorkout, updateWorkout, deleteWorkout, notify, getSessionEpoch } =
    useZeqonActions();

  const { currentMonthKey } = useClock();
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const prevMonthKeyRef = useRef(currentMonthKey);
  useEffect(() => {
    if (prevMonthKeyRef.current !== currentMonthKey) {
      const prev = prevMonthKeyRef.current;
      prevMonthKeyRef.current = currentMonthKey;
      setSelectedMonth((curr) => (curr === prev ? currentMonthKey : curr));
    }
  }, [currentMonthKey]);
  const [selectedDateFilter, setSelectedDateFilter] = useState<string | null>(
    null
  );
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | WorkoutSession['category']
  >('all');

  const practiceMode = state.settings.primaryPractice ?? 'both';
  const defaultCategory: WorkoutSession['category'] =
    practiceMode === 'yoga' ? 'yoga' : 'calisthenics';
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
  const [activeWorkoutOpen, setActiveWorkoutOpen] = useState(false);
  const [activeWorkoutTemplate, setActiveWorkoutTemplate] =
    useState<WorkoutTemplate | null>(null);
  const [seedExercise, setSeedExercise] = useState<{
    name: string;
    unit: 'reps' | 'sec' | 'min';
    category?: WorkoutSession['category'];
  } | null>(null);
  const [browseLibraryOpen, setBrowseLibraryOpen] = useState(false);
  const [browseLibraryQuery, setBrowseLibraryQuery] = useState('');
  const [skillTreesOpen, setSkillTreesOpen] = useState(false);
  const [yogaTreesOpen, setYogaTreesOpen] = useState(false);
  const [yogaFlowOpen, setYogaFlowOpen] = useState(false);
  const [shareWorkout, setShareWorkout] = useState<WorkoutSession | null>(null);
  const [resumeDraftInfo, setResumeDraftInfo] = useState<{
    title: string;
    exerciseCount: number;
  } | null>(null);

  useEffect(() => {
    return subscribeQuickAction(
      (action) => {
        if (action.type === 'workout:live') {
          setActiveWorkoutTemplate(null);
          setSeedExercise(null);
          setActiveWorkoutOpen(true);
        } else if (action.type === 'workout:yoga-flow') {
          setYogaFlowOpen(true);
        } else if (action.type === 'workout:yoga-trees') {
          setYogaTreesOpen(true);
        } else if (action.type === 'workout:skill-trees') {
          setSkillTreesOpen(true);
        } else if (action.type === 'workout:library') {
          setBrowseLibraryQuery('');
          setBrowseLibraryOpen(true);
        }
      },
      { consumePending: 'workout' }
    );
  }, []);

  const linkedHabits = useMemo(() => {
    return state.habits.filter(
      (h) =>
        Boolean(h.linkedWorkoutCategory) &&
        (h.monthKey || currentMonthKey) === currentMonthKey
    );
  }, [state.habits, currentMonthKey]);

  const activePhysicalGoals = useMemo(
    () =>
      state.goals
        .filter(
          (g) =>
            g.status !== 'completed' &&
            (g.pillar === 'physical' || g.pillar === resolveDefaultPillar('calisthenics'))
        )
        .slice(0, 2),
    [state.goals, resolveDefaultPillar]
  );

  const weekStreak = useMemo(
    () => buildWorkoutStreakCalendar(selectedMonth, state.workouts).weekStreak,
    [selectedMonth, state.workouts]
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) {
        setResumeDraftInfo(null);
        return;
      }
      const draft = JSON.parse(raw) as {
        startedAt?: number;
        title?: string;
        exercises?: unknown[];
      };
      const now = Date.now();
      if (
        draft &&
        typeof draft.startedAt === 'number' &&
        Number.isFinite(draft.startedAt) &&
        draft.startedAt <= now + 60_000 &&
        now - draft.startedAt < 12 * 60 * 60 * 1000 &&
        Array.isArray(draft.exercises) &&
        draft.exercises.length > 0
      ) {
        setResumeDraftInfo({
          title: draft.title || 'Calisthenics Session',
          exerciseCount: draft.exercises.length,
        });
      } else {
        setResumeDraftInfo(null);
      }
    } catch {
      setResumeDraftInfo(null);
    }
  }, [activeWorkoutOpen]);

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
      const mk = dateKey.slice(0, 7);
      if (mk && mk !== selectedMonth) {
        setSelectedMonth(mk);
      }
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
      durationMin: Math.max(1, Math.min(240, Math.round(Number(durationMin) || 35))),
      intensity,
      exercises: valid,
      notes: notes.trim() || undefined,
    };
    setTemplates((prev) => [tpl, ...prev]);
    if (authMode !== 'authenticated') {
      notify(`Saved template "${tpl.name}" locally`);
      return;
    }
    const epoch = getSessionEpoch();
    try {
      await entitiesApi.createWorkoutTemplate(tpl);
      if (getSessionEpoch() !== epoch) return;
      notify(`Saved template "${tpl.name}"`);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      notify(err instanceof Error ? err.message : 'Failed to save template.');
    }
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
    if (authMode !== 'authenticated') {
      notify(`Saved template "${tpl.name}" locally`);
      return;
    }
    const epoch = getSessionEpoch();
    try {
      await entitiesApi.createWorkoutTemplate(tpl);
      if (getSessionEpoch() !== epoch) return;
      notify(`Saved template "${tpl.name}"`);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      notify(err instanceof Error ? err.message : 'Failed to save template.');
    }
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
    const prevSnapshot = templates;
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (authMode !== 'authenticated') return;
    const epoch = getSessionEpoch();
    try {
      await entitiesApi.deleteWorkoutTemplate(id);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setTemplates(prevSnapshot);
      notify(err instanceof Error ? err.message : 'Failed to delete template.');
    }
  };

  const handleCompleteLiveWorkout = (
    session: Omit<WorkoutSession, 'id' | 'xpEarned'>,
    alsoSaveTemplate: boolean
  ) => {
    addWorkout(session);
    if (alsoSaveTemplate && session.exercises.length > 0) {
      const tpl: WorkoutTemplate = {
        id: `wtpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: session.title.slice(0, 80),
        category: session.category,
        pillar: session.pillar,
        durationMin: session.durationMin,
        intensity: session.intensity,
        exercises: session.exercises,
        notes: session.notes,
      };
      setTemplates((prev) => [tpl, ...prev]);
      if (authMode === 'authenticated') {
        const epoch = getSessionEpoch();
        void entitiesApi.createWorkoutTemplate(tpl).catch((err) => {
          if (getSessionEpoch() !== epoch) return;
          setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
          notify(err instanceof Error ? err.message : 'Failed to save template.');
        });
      }
    }
    setActiveWorkoutTemplate(null);
  };

  const handleAddFromBrowseLibrary = (ex: RepDbExercise) => {
    const unit = suggestDefaultUnit(ex);
    const row: DraftExercise = {
      name: ex.name_en,
      sets: 3,
      amount: unit === 'sec' ? 30 : 8,
      unit,
    };
    setExercises((prev) =>
      prev.length === 1 && !prev[0].name.trim() ? [row] : [...prev, row]
    );
    setBrowseLibraryOpen(false);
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
      durationMin: Math.max(1, Math.min(240, Math.round(Number(durationMin) || 35))),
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

  useEffect(() => {
    if (practiceMode === 'calisthenics' || practiceMode === 'yoga') {
      setCategory(practiceMode);
      setPillar(resolveDefaultPillar(practiceMode));
      setCategoryFilter('all');
    }
  }, [practiceMode, resolveDefaultPillar]);

  const monthWorkouts = useMemo(
    () =>
      state.workouts.filter(
        (w) =>
          w.dateISO.startsWith(selectedMonth) &&
          (practiceMode === 'both' || w.category === practiceMode)
      ),
    [state.workouts, selectedMonth, practiceMode]
  );

  const visibleWorkouts = useMemo(() => {
    return monthWorkouts.filter((w) => {
      const catOk =
        practiceMode !== 'both'
          ? w.category === practiceMode
          : categoryFilter === 'all' || w.category === categoryFilter;
      const dateOk = !selectedDateFilter || w.dateISO === selectedDateFilter;
      return catOk && dateOk;
    });
  }, [monthWorkouts, categoryFilter, selectedDateFilter, practiceMode]);

  const caliCount = monthWorkouts.filter(
    (w) => w.category === 'calisthenics'
  ).length;
  const yogaCount = monthWorkouts.filter((w) => w.category === 'yoga').length;
  const scopedMonthWorkouts = useMemo(
    () =>
      practiceMode === 'both'
        ? monthWorkouts
        : monthWorkouts.filter((w) => w.category === practiceMode),
    [monthWorkouts, practiceMode]
  );
  const totalMins = scopedMonthWorkouts.reduce((s, w) => s + w.durationMin, 0);
  const avgMins =
    scopedMonthWorkouts.length > 0
      ? Math.round(totalMins / scopedMonthWorkouts.length)
      : 0;

  return (
    <div className="space-y-4">
      <ModuleHeader
        eyebrow={practiceMode === 'yoga' ? 'Yoga & Breath' : practiceMode === 'calisthenics' ? 'Body & Strength' : 'Body & Flow'}
        title={practiceMode === 'yoga' ? 'Yoga Logger' : 'Workout Logger'}
        subtitle={
          practiceMode === 'yoga'
            ? `Yoga & mobility practice. Viewing ${formatMonthKeyLabel(selectedMonth)}.`
            : practiceMode === 'calisthenics'
              ? `Calisthenics training & progression. Viewing ${formatMonthKeyLabel(selectedMonth)}.`
              : `Focused cleanly on Calisthenics & Yoga. Viewing ${formatMonthKeyLabel(selectedMonth)}.`
        }
        actions={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              {practiceMode !== 'yoga' && (
                <button
                  type="button"
                  onClick={() => setSkillTreesOpen(true)}
                  className="neu-btn min-h-[40px] px-3 rounded-xl text-xs font-semibold text-zeqon-ink"
                >
                  Skill Trees
                </button>
              )}
              {practiceMode !== 'calisthenics' && (
                <>
                  <button
                    type="button"
                    onClick={() => setYogaTreesOpen(true)}
                    className="neu-btn min-h-[40px] px-3 rounded-xl text-xs font-semibold text-zeqon-ink"
                  >
                    Asana Trees
                  </button>
                  <button
                    type="button"
                    onClick={() => setYogaFlowOpen(true)}
                    className="neu-btn min-h-[40px] px-3 rounded-xl text-xs font-semibold text-zeqon-ink"
                  >
                    Yoga Flow
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setBrowseLibraryQuery('');
                  setBrowseLibraryOpen(true);
                }}
                className="neu-btn min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-zeqon-ink"
              >
                Library
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveWorkoutTemplate(null);
                  setSeedExercise(null);
                  setActiveWorkoutOpen(true);
                }}
                className="neu-action min-h-[40px] px-4 rounded-xl text-xs font-semibold"
              >
                Start Live
              </button>
            </div>
            <div className="flex justify-end">
              <MonthNavigator
                monthKey={selectedMonth}
                onChange={(next) => {
                  setSelectedMonth(next);
                  setSelectedDateFilter(null);
                }}
              />
            </div>
          </div>
        }
      />

      {/* Flexible Weekly Plan / Split Scheduler */}
      <WeeklyPlanCard
        templates={templates}
        practice={practiceMode}
        onStartLive={(tpl) => {
          setActiveWorkoutTemplate(tpl ?? null);
          setSeedExercise(null);
          setActiveWorkoutOpen(true);
        }}
        onStartYogaFlow={() => setYogaFlowOpen(true)}
        onLogCardio={(label) => {
          setEditingId(null);
          setCategory(defaultCategory);
          setTitle(label);
          setDurationMin(30);
          setIntensity('moderate');
          setDateISO(toDateKey());
          setExercises([{ name: label, sets: 1, amount: 30, unit: 'min' }]);
          setNotes('Cardio / active recovery session');
          window.scrollTo({ top: 380, behavior: 'smooth' });
        }}
      />

      {/* Resume Unfinished Live Workout Banner */}
      {resumeDraftInfo && (
        <div className="neu-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-zeqon-accent/30">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-accent">
              Unfinished Session
            </p>
            <p className="text-xs font-semibold text-zeqon-ink truncate">
              {resumeDraftInfo.title} · {resumeDraftInfo.exerciseCount}{' '}
              {resumeDraftInfo.exerciseCount === 1 ? 'exercise' : 'exercises'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveWorkoutTemplate(null);
              setActiveWorkoutOpen(true);
            }}
            className="neu-action min-h-[36px] px-4 rounded-xl text-xs font-semibold"
          >
            Resume
          </button>
        </div>
      )}

      {/* Out-of-the-Box Asymmetric Bento Showcase (tablet-friendly md split) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        <div className="md:col-span-5">
          <WorkoutStreakCalendar
            monthKey={selectedMonth}
            workouts={state.workouts}
            selectedDate={selectedDateFilter}
            onSelectDate={handleSelectCalendarDate}
            practice={practiceMode}
          />
        </div>

        <div className="md:col-span-7 flex flex-col gap-3.5">
          <div className={`grid grid-cols-2 ${practiceMode === 'both' ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-3`}>
            {practiceMode === 'both' ? (
              <>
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
              </>
            ) : (
              <div className="neu-card rounded-2xl p-3.5 flex flex-col justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                  {practiceMode === 'yoga' ? 'Yoga Sessions' : 'Sessions'}
                </p>
                <p className="font-semibold tracking-tight text-2xl text-zeqon-ink mt-1 tabular-nums">
                  {scopedMonthWorkouts.length}
                </p>
              </div>
            )}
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

      {/* Weekly Muscle Balance Strip (last 7 days via RepDB metadata) */}
      <WeeklyMuscleBalance workouts={state.workouts} />

      {/* Connected Habits & Active Goals Strip */}
      {(linkedHabits.length > 0 || activePhysicalGoals.length > 0) && (
        <div className="neu-card rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mr-1">
            Connected
          </span>
          {linkedHabits.map((h) => (
            <span
              key={h.id}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1.5 font-medium ${
                h.completedToday
                  ? 'bg-zeqon-accent/15 text-zeqon-accent'
                  : 'neu-inset text-zeqon-muted'
              }`}
            >
              <span>{h.completedToday ? '✓' : '○'}</span>
              <span>{h.title}</span>
              <span className="text-[9.5px] opacity-70 capitalize">
                ({h.linkedWorkoutCategory})
              </span>
            </span>
          ))}
          {activePhysicalGoals.map((g) => {
            const done = g.milestones.filter((m) => m.done).length;
            const total = g.milestones.length;
            return (
              <span
                key={g.id}
                className="px-2.5 py-1 rounded-lg neu-inset text-zeqon-ink font-medium"
              >
                Goal: {g.title}
                {total > 0 ? (
                  <span className="text-zeqon-subtle tabular-nums ml-1">
                    {done}/{total}
                  </span>
                ) : null}
              </span>
            );
          })}
        </div>
      )}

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
            practice={practiceMode}
            onTitleChange={setTitle}
            onCategoryChange={handleCategoryChange}
            onPillarChange={setPillar}
            onDateChange={setDateISO}
            onDurationChange={setDurationMin}
            onIntensityChange={setIntensity}
            onNotesChange={setNotes}
            onExercisesChange={setExercises}
            onLoadTemplate={handleLoadTemplate}
            onStartLiveTemplate={(tpl) => {
              setActiveWorkoutTemplate(tpl);
              setActiveWorkoutOpen(true);
            }}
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
            {practiceMode === 'both' && (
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
            )}
          </div>

          {visibleWorkouts.length === 0 && (
            <div className="neu-card rounded-2xl p-8 text-center space-y-1.5">
              <p className="font-semibold tracking-tight text-lg text-zeqon-ink">
                No sessions logged{selectedDateFilter ? ` on ${selectedDateFilter}` : ' yet'}
              </p>
              <p className="text-xs text-zeqon-muted">
                {selectedDateFilter
                  ? 'Use the form on the left (already set to this date) to backfill it.'
                  : practiceMode === 'yoga'
                    ? 'Log your first Yoga session or start a Guided Flow.'
                    : practiceMode === 'calisthenics'
                      ? 'Log your first Calisthenics session using the panel on the left.'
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
              onShare={(w) => setShareWorkout(w)}
              onDelete={deleteWorkout}
            />
          ))}
        </div>
      </div>

      <ActiveWorkoutModal
        open={activeWorkoutOpen}
        initialTemplate={activeWorkoutTemplate}
        seedExercise={seedExercise}
        allWorkouts={state.workouts}
        pillarList={pillarList}
        defaultPillar={resolveDefaultPillar(defaultCategory)}
        practice={practiceMode}
        weekStreak={weekStreak}
        onClose={() => {
          setActiveWorkoutOpen(false);
          setActiveWorkoutTemplate(null);
          setSeedExercise(null);
        }}
        onComplete={handleCompleteLiveWorkout}
      />

      <SkillTreesDrawer
        open={skillTreesOpen}
        workouts={state.workouts}
        onClose={() => setSkillTreesOpen(false)}
        onInspectSkill={(q) => {
          setSkillTreesOpen(false);
          setBrowseLibraryQuery(q);
          setBrowseLibraryOpen(true);
        }}
        onLogSkill={(name, unit) => {
          setSkillTreesOpen(false);
          setActiveWorkoutTemplate(null);
          setSeedExercise({ name, unit, category: 'calisthenics' });
          setActiveWorkoutOpen(true);
        }}
      />

      <YogaTreesDrawer
        open={yogaTreesOpen}
        workouts={state.workouts}
        onClose={() => setYogaTreesOpen(false)}
        onInspectPose={(q) => {
          setYogaTreesOpen(false);
          setBrowseLibraryQuery(q);
          setBrowseLibraryOpen(true);
        }}
        onLogPose={(name, unit) => {
          setYogaTreesOpen(false);
          setActiveWorkoutTemplate(null);
          setSeedExercise({ name, unit, category: 'yoga' });
          setActiveWorkoutOpen(true);
        }}
      />

      <YogaFlowModal
        open={yogaFlowOpen}
        defaultPillar={resolveDefaultPillar('yoga')}
        weekStreak={weekStreak}
        onClose={() => setYogaFlowOpen(false)}
        onInspectPose={(q) => {
          setBrowseLibraryQuery(q);
          setBrowseLibraryOpen(true);
        }}
        onComplete={(session) => addWorkout(session)}
      />

      <ExerciseLibraryDrawer
        open={browseLibraryOpen}
        initialQuery={browseLibraryQuery}
        initialScope={practiceMode === 'yoga' || yogaFlowOpen ? 'yoga' : 'calisthenics'}
        practice={practiceMode}
        mode={yogaFlowOpen ? 'browse' : 'pick'}
        onClose={() => setBrowseLibraryOpen(false)}
        onSelectExercise={handleAddFromBrowseLibrary}
      />

      <WorkoutSummaryShareModal
        workout={shareWorkout}
        prExerciseIds={workoutPrExerciseIds}
        weekStreak={weekStreak}
        onClose={() => setShareWorkout(null)}
      />
    </div>
  );
};
