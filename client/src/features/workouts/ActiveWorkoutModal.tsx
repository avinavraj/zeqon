import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getFixedWorkoutXp } from '../../../../shared/constants';
import { toDateKey } from '../../../../shared/dateUtils';
import { computeE1Rm } from '../../../../shared/xpEngine';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type {
  ExerciseEntry,
  ExerciseSetEntry,
  LifePillar,
  PillarMeta,
  WorkoutSession,
  WorkoutTemplate,
} from '../../types/zeqon';
import {
  clearDraftStorage,
  cycleRpe,
  cycleSupersetGroup,
  cycleTag,
  DRAFT_STORAGE_KEY,
  formatClock,
  SUPERSET_BORDER_COLOR,
  type LiveExercise,
  type SavedDraft,
} from './activeWorkoutHelpers';
import { ExerciseLibraryDrawer } from './ExerciseLibraryDrawer';
import {
  getExercisePref,
  REST_PREF_OPTIONS,
  setExercisePref,
  type ExercisePref,
} from './exercisePrefs';
import { RestTimerBar } from './RestTimerBar';
import {
  suggestDefaultUnit,
  type RepDbExercise,
} from './repdbService';
import { useWakeLock } from './useWakeLock';
import { WorkoutSummaryShareModal } from './WorkoutSummaryShareModal';
import { getLastExercisePerformance } from './workoutUtils';

export const ActiveWorkoutModal: React.FC<{
  open: boolean;
  initialTemplate?: WorkoutTemplate | null;
  seedExercise?: { name: string; unit: 'reps' | 'sec' | 'min'; category?: WorkoutSession['category'] } | null;
  allWorkouts: WorkoutSession[];
  pillarList: PillarMeta[];
  defaultPillar: LifePillar;
  practice?: 'both' | 'calisthenics' | 'yoga';
  weekStreak?: number;
  onClose: () => void;
  onComplete: (
    session: Omit<WorkoutSession, 'id' | 'xpEarned'>,
    saveAsTemplate: boolean
  ) => void;
}> = ({
  open,
  initialTemplate,
  seedExercise,
  allWorkouts,
  pillarList,
  defaultPillar,
  practice = 'both',
  weekStreak = 0,
  onClose,
  onComplete,
}) => {
  const defaultCat: WorkoutSession['category'] =
    practice === 'yoga' ? 'yoga' : 'calisthenics';
  const defaultSessionTitle =
    defaultCat === 'yoga' ? 'Yoga Session' : 'Calisthenics Session';
  const [phase, setPhase] = useState<'active' | 'summary'>('active');
  const [title, setTitle] = useState(defaultSessionTitle);
  const [category, setCategory] =
    useState<WorkoutSession['category']>(defaultCat);
  const [pillar, setPillar] = useState<LifePillar>(defaultPillar);
  const [intensity, setIntensity] =
    useState<WorkoutSession['intensity']>('high');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<LiveExercise[]>([]);
  const [startedAt, setStartedAt] = useState<number>(() => Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restSignal, setRestSignal] = useState(0);
  const [restOverrideSec, setRestOverrideSec] = useState<number | null>(null);
  const [prefsVersion, setPrefsVersion] = useState(0);
  const [editingCueKey, setEditingCueKey] = useState<string | null>(null);
  const [cueDraft, setCueDraft] = useState('');
  const [autoRest, setAutoRest] = useState(true);
  const [showRpe, setShowRpe] = useState(false);
  const [supersetHint, setSupersetHint] = useState<string | null>(null);
  const [sharePreviewOpen, setSharePreviewOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState('');
  const [libraryMode, setLibraryMode] = useState<'pick' | 'browse'>('pick');
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [holdTimerKey, setHoldTimerKey] = useState<string | null>(null);
  const [holdTimerStartedAt, setHoldTimerStartedAt] = useState<number>(0);
  const [holdElapsedSec, setHoldElapsedSec] = useState<number>(0);
  const wakeLock = useWakeLock(open && phase === 'active');

  useEffect(() => {
    if (!open && holdTimerKey) {
      setHoldTimerKey(null);
      setHoldElapsedSec(0);
    }
  }, [open, holdTimerKey]);

  useEffect(() => {
    if (!holdTimerKey) return;
    const tick = () => {
      setHoldElapsedSec(
        Math.max(0, Math.floor((Date.now() - holdTimerStartedAt) / 1000))
      );
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [holdTimerKey, holdTimerStartedAt]);

  const prevOpenRef = useRef(false);
  const discardTimerRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const allWorkoutsRef = useRef(allWorkouts);
  allWorkoutsRef.current = allWorkouts;
  useDialogA11y(open, onClose, dialogRef);

  useEffect(() => {
    return () => {
      if (discardTimerRef.current !== null) {
        window.clearTimeout(discardTimerRef.current);
      }
    };
  }, []);

  const stopAndLogHold = (exKey: string) => {
    if (holdTimerKey !== exKey) return;
    const seconds = Math.max(1, Math.floor((Date.now() - holdTimerStartedAt) / 1000));
    setHoldTimerKey(null);
    setHoldElapsedSec(0);
    setRestSignal((n) => n + 1);
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.key !== exKey) return ex;
        const firstOpen = ex.sets.findIndex((s) => !s.completed);
        const targetIdx = firstOpen >= 0 ? firstOpen : ex.sets.length - 1;
        return {
          ...ex,
          sets: ex.sets.map((s, si) =>
            si === targetIdx ? { ...s, value: seconds, completed: true } : s
          ),
        };
      })
    );
  };

  useEffect(() => {
    if (phase !== 'active' && holdTimerKey !== null) {
      setHoldTimerKey(null);
      setHoldElapsedSec(0);
    }
  }, [phase, holdTimerKey]);

  const bestScoreMap = useMemo(() => {
    const map = new Map<string, { score: number; weighted: boolean }>();
    for (const wo of allWorkouts) {
      for (const ex of wo.exercises) {
        const key = `${ex.name.trim().toLowerCase()}::${ex.unit}`;
        const prev = map.get(key);
        let score = ex.amount;
        let weighted = false;
        if (ex.setEntries && ex.setEntries.length > 0) {
          const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
          const pool = done.length > 0 ? done : ex.setEntries;
          for (const s of pool) {
            if (s.weightKg && s.weightKg > 0 && ex.unit === 'reps') {
              const e1rm = computeE1Rm(s.weightKg, s.value);
              if (!weighted || e1rm > score) {
                score = e1rm;
                weighted = true;
              }
            } else if (!weighted && s.value > score) {
              score = s.value;
            }
          }
        }
        if (!prev || (weighted && !prev.weighted) || (weighted === prev.weighted && score > prev.score)) {
          map.set(key, { score, weighted });
        }
      }
    }
    return map;
  }, [allWorkouts]);

  // Hydrate from template or resume crash-safe local draft ONLY on false -> true transition
  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      hydratedRef.current = false;
      if (discardTimerRef.current !== null) {
        window.clearTimeout(discardTimerRef.current);
        discardTimerRef.current = null;
      }
      return;
    }
    if (prevOpenRef.current) return;
    prevOpenRef.current = true;
    setPhase('active');
    setRestSignal(0);
    setSupersetHint(null);
    setSharePreviewOpen(false);
    setSaveAsTemplate(false);
    setConfirmDiscard(false);

    if (initialTemplate) {
      const now = Date.now();
      setStartedAt(now);
      setElapsedSec(0);
      setNotes(initialTemplate.notes ?? '');
      setTitle(initialTemplate.name);
      setCategory(initialTemplate.category);
      setPillar(initialTemplate.pillar || defaultPillar);
      setIntensity(initialTemplate.intensity);
      const anyRpe = initialTemplate.exercises.some((ex) =>
        ex.setEntries?.some((s) => typeof s.rpe === 'number')
      );
      setShowRpe(anyRpe);
      setExercises(
        initialTemplate.exercises.map((ex, idx) => ({
          key: `live-${now}-${idx}`,
          name: ex.name,
          unit: ex.unit,
          supersetGroup: ex.supersetGroup,
          sets:
            ex.setEntries && ex.setEntries.length > 0
              ? ex.setEntries.map((s) => ({
                  value: s.value,
                  weightKg: s.weightKg,
                  tag: s.tag ?? 'normal',
                  rpe: s.rpe,
                  completed: false,
                }))
              : Array.from({ length: Math.max(1, ex.sets || 3) }, () => ({
                  value: ex.amount || 8,
                  completed: false,
                  tag: 'normal' as const,
                })),
        }))
      );
      hydratedRef.current = true;
      return;
    }

    if (seedExercise) {
      const now = Date.now();
      const seedCat = seedExercise.category ?? defaultCat;
      const last = getLastExercisePerformance(
        seedExercise.name,
        seedExercise.unit,
        allWorkoutsRef.current
      );
      const defaultVal =
        last?.peakValue || (seedExercise.unit === 'sec' ? 30 : seedExercise.unit === 'min' ? 5 : 8);
      setStartedAt(now);
      setElapsedSec(0);
      setNotes('');
      setTitle(`${seedExercise.name} Session`);
      setCategory(seedCat);
      setPillar(defaultPillar);
      setIntensity(seedCat === 'yoga' ? 'moderate' : 'high');
      setShowRpe(false);
      setExercises([
        {
          key: `live-${now}-0`,
          name: seedExercise.name,
          unit: seedExercise.unit,
          sets: [
            { value: defaultVal, weightKg: last?.weightKg, completed: false, tag: 'normal' },
            { value: defaultVal, weightKg: last?.weightKg, completed: false, tag: 'normal' },
            { value: defaultVal, weightKg: last?.weightKg, completed: false, tag: 'normal' },
          ],
        },
      ]);
      hydratedRef.current = true;
      return;
    }

    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<SavedDraft>;
        const validUnits = new Set<ExerciseEntry['unit']>(['reps', 'sec', 'min', 'kg']);
        const validGroups = new Set(['A', 'B', 'C', 'D']);
        const validTags = new Set<ExerciseSetEntry['tag']>(['warmup', 'normal', 'failure']);
        const validExercises = Array.isArray(draft?.exercises)
          ? draft.exercises
              .filter(
                (ex): ex is LiveExercise =>
                  Boolean(ex) &&
                  typeof ex.key === 'string' &&
                  typeof ex.name === 'string' &&
                  validUnits.has(ex.unit) &&
                  Array.isArray(ex.sets)
              )
              .map((ex) => ({
                key: ex.key,
                name: ex.name,
                unit: ex.unit,
                supersetGroup:
                  typeof ex.supersetGroup === 'string' && validGroups.has(ex.supersetGroup)
                    ? ex.supersetGroup
                    : undefined,
                sets: ex.sets
                  .filter(
                    (s) =>
                      Boolean(s) &&
                      typeof s.value === 'number' &&
                      Number.isFinite(s.value) &&
                      typeof s.completed === 'boolean'
                  )
                  .map((s) => ({
                    value: s.value,
                    weightKg:
                      typeof s.weightKg === 'number' && Number.isFinite(s.weightKg) && s.weightKg > 0
                        ? s.weightKg
                        : undefined,
                    completed: s.completed,
                    tag: typeof s.tag === 'string' && validTags.has(s.tag) ? s.tag : 'normal',
                    rpe:
                      typeof s.rpe === 'number' && Number.isFinite(s.rpe) && s.rpe >= 6 && s.rpe <= 10
                        ? s.rpe
                        : undefined,
                  })),
              }))
              .filter((ex) => ex.sets.length > 0)
          : [];
        const now = Date.now();
        if (
          draft &&
          typeof draft.startedAt === 'number' &&
          Number.isFinite(draft.startedAt) &&
          draft.startedAt <= now + 60_000 &&
          now - draft.startedAt < 12 * 60 * 60 * 1000 &&
          validExercises.length > 0
        ) {
          const draftCat = draft.category === 'yoga' ? 'yoga' : 'calisthenics';
          const fallbackTitle = draftCat === 'yoga' ? 'Yoga Session' : 'Calisthenics Session';
          setStartedAt(draft.startedAt);
          setElapsedSec(Math.max(0, Math.floor((now - draft.startedAt) / 1000)));
          setTitle(typeof draft.title === 'string' && draft.title ? draft.title : fallbackTitle);
          setCategory(draftCat);
          setPillar(typeof draft.pillar === 'string' && draft.pillar ? draft.pillar : defaultPillar);
          setIntensity(draft.intensity === 'moderate' || draft.intensity === 'high' || draft.intensity === 'max' ? draft.intensity : 'high');
          setNotes(typeof draft.notes === 'string' ? draft.notes : '');
          setShowRpe(
            validExercises.some((ex) =>
              ex.sets.some((s) => typeof s.rpe === 'number')
            )
          );
          setExercises(validExercises);
          hydratedRef.current = true;
          return;
        }
      }
    } catch {
      // ignore corrupted draft
    }

    setStartedAt(Date.now());
    setElapsedSec(0);
    setNotes('');
    setTitle(defaultSessionTitle);
    setCategory(defaultCat);
    setPillar(defaultPillar);
    setIntensity('high');
    setExercises([]);
    setShowRpe(false);
    hydratedRef.current = true;
  }, [open, initialTemplate, seedExercise, defaultPillar, defaultCat, defaultSessionTitle]);

  // Persist active draft so switching mobile apps never loses sets; clear if user removes all movements
  useEffect(() => {
    if (!open || !hydratedRef.current) return;
    if (exercises.length === 0) {
      clearDraftStorage();
      return;
    }
    try {
      const draft: SavedDraft = {
        startedAt,
        title,
        category,
        pillar,
        intensity,
        notes,
        exercises,
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [open, startedAt, title, category, pillar, intensity, notes, exercises]);

  // Wall-clock accurate timer (resumes accurately after phone screen locks!)
  useEffect(() => {
    if (!open || phase !== 'active') return;
    const tick = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open, phase, startedAt]);

  const metrics = useMemo(() => {
    let completedSets = 0;
    let totalReps = 0;
    let totalHoldSec = 0;
    let tonnageKg = 0;
    for (const ex of exercises) {
      for (const s of ex.sets) {
        if (!s.completed) continue;
        completedSets += 1;
        if (ex.unit === 'reps') {
          totalReps += s.value;
          if (s.weightKg && s.weightKg > 0) tonnageKg += s.value * s.weightKg;
        } else if (ex.unit === 'sec') {
          totalHoldSec += s.value;
        } else if (ex.unit === 'min') {
          totalHoldSec += s.value * 60;
        } else if (ex.unit === 'kg' && s.value > 0) {
          tonnageKg += s.value;
        }
      }
    }
    return {
      completedSets,
      totalReps,
      totalHoldSec,
      tonnageKg: Math.round(tonnageKg),
    };
  }, [exercises]);

  if (!open) return null;

  const handleAddFromLibrary = (ex: RepDbExercise) => {
    const unit = suggestDefaultUnit(ex);
    const last = getLastExercisePerformance(ex.name_en, unit, allWorkouts);
    const defaultVal = last?.peakValue || (unit === 'sec' ? 30 : 8);
    setExercises((prev) => [
      ...prev,
      {
        key: `live-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: ex.name_en,
        unit,
        sets: [
          { value: defaultVal, weightKg: last?.weightKg, completed: false, tag: 'normal' },
          { value: defaultVal, weightKg: last?.weightKg, completed: false, tag: 'normal' },
          { value: defaultVal, weightKg: last?.weightKg, completed: false, tag: 'normal' },
        ],
      },
    ]);
    setLibraryOpen(false);
  };

  const updateSet = (
    exIdx: number,
    setIdx: number,
    patch: Partial<ExerciseSetEntry>
  ) => {
    if (patch.completed === false) {
      setSupersetHint(null);
    } else if (patch.completed === true) {
      const currentEx = exercises[exIdx];
      const group = currentEx?.supersetGroup;
      const nextUnfinished = group
        ? exercises
            .slice(exIdx + 1)
            .find((e) => e.supersetGroup === group && e.sets.some((s) => !s.completed))
        : undefined;
      if (nextUnfinished && group) {
        setSupersetHint(`SS ${group} → ${nextUnfinished.name}`);
      } else {
        setSupersetHint(null);
        const pref = currentEx ? getExercisePref(currentEx.name) : {};
        setRestOverrideSec(pref.restSec ?? null);
        setRestSignal((n) => n + 1);
      }
    }
    setExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, si) => (si === setIdx ? { ...s, ...patch } : s)),
            }
      )
    );
  };

  const cycleRestPref = (exName: string) => {
    const current = getExercisePref(exName).restSec;
    const idx = current
      ? REST_PREF_OPTIONS.indexOf(
          current as (typeof REST_PREF_OPTIONS)[number]
        )
      : -1;
    const next: ExercisePref['restSec'] =
      idx === REST_PREF_OPTIONS.length - 1
        ? undefined
        : REST_PREF_OPTIONS[idx + 1];
    setExercisePref(exName, { restSec: next });
    setPrefsVersion((v) => v + 1);
  };

  const applyPrevToOpenSets = (
    exIdx: number,
    targetValue: number,
    weightKg?: number
  ) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.completed
              ? s
              : {
                  ...s,
                  value: Math.max(1, targetValue),
                  weightKg:
                    typeof weightKg === 'number' && weightKg > 0
                      ? weightKg
                      : s.weightKg,
                }
          ),
        };
      })
    );
  };

  const addSet = (exIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx || ex.sets.length >= 30) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              value: last?.value ?? (ex.unit === 'sec' ? 30 : 8),
              weightKg: last?.weightKg,
              completed: false,
              tag: 'normal',
            },
          ],
        };
      })
    );
  };

  const removeSet = (exIdx: number, setIdx: number) => {
    setExercises((prev) =>
      prev
        .map((ex, i) =>
          i !== exIdx
            ? ex
            : { ...ex, sets: ex.sets.filter((_, si) => si !== setIdx) }
        )
        .filter((ex) => ex.sets.length > 0)
    );
  };

  const handleDiscard = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (exercises.length > 0 && !confirmDiscard) {
      setConfirmDiscard(true);
      if (discardTimerRef.current !== null) {
        window.clearTimeout(discardTimerRef.current);
      }
      discardTimerRef.current = window.setTimeout(() => {
        setConfirmDiscard(false);
        discardTimerRef.current = null;
      }, 3500);
      return;
    }
    if (discardTimerRef.current !== null) {
      window.clearTimeout(discardTimerRef.current);
      discardTimerRef.current = null;
    }
    clearDraftStorage();
    onClose();
  };

  const buildDraftWorkout = (): {
    cleanExercises: ExerciseEntry[];
    durationMin: number;
    draftSession: WorkoutSession;
    livePrIds: string[];
  } => {
    const livePrIds: string[] = [];
    const workoutHasCheckedSets = exercises.some((ex) =>
      ex.sets.some((s) => s.completed && s.value > 0)
    );
    const activeExercises = exercises
      .slice(0, 40)
      .filter((ex) => {
        if (ex.sets.length === 0) return false;
        if (!workoutHasCheckedSets) return true;
        return ex.sets.some((s) => s.completed && s.value > 0);
      });
    const cleanExercises: ExerciseEntry[] = activeExercises
      .map((ex, idx) => {
        const exId = `ex-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
        const cleanName = ex.name.trim().slice(0, 80) || 'Movement';
        const doneSets = ex.sets.filter((s) => s.completed && s.value > 0);
        const pool = (doneSets.length > 0 ? doneSets : ex.sets).slice(0, 30);
        const peak = Math.max(1, Math.min(2000, Math.round(Math.max(0, ...pool.map((s) => s.value || 0)))));
        const prevBest = bestScoreMap.get(
          `${cleanName.toLowerCase()}::${ex.unit}`
        );
        if (
          prevBest &&
          doneSets.some((s) => {
            const isWeighted = Boolean(s.weightKg && s.weightKg > 0 && ex.unit === 'reps');
            const score = isWeighted
              ? computeE1Rm(s.weightKg!, s.value)
              : s.value;
            if (isWeighted) {
              return !prevBest.weighted || score > prevBest.score;
            }
            return !prevBest.weighted && score > prevBest.score;
          })
        ) {
          livePrIds.push(exId);
        }
        return {
          id: exId,
          name: cleanName,
          sets: Math.max(1, Math.min(100, pool.length)),
          amount: peak,
          unit: ex.unit,
          supersetGroup: ex.supersetGroup,
          setEntries: pool.map((s) => ({
            value: Math.max(0, Math.min(2000, Math.round(Number(s.value) || 0))),
            weightKg:
              typeof s.weightKg === 'number' && s.weightKg > 0
                ? Math.min(500, s.weightKg)
                : undefined,
            completed: Boolean(s.completed),
            tag: s.tag && s.tag !== 'normal' ? s.tag : undefined,
            rpe:
              typeof s.rpe === 'number' && s.rpe >= 6 && s.rpe <= 10
                ? s.rpe
                : undefined,
          })),
        };
      });

    const durationMin = Math.max(1, Math.min(600, Math.round(elapsedSec / 60) || 1));
    const safeTitle = (
      title.trim() || (category === 'yoga' ? 'Yoga Session' : 'Calisthenics Session')
    ).slice(0, 100);
    const safeNotes = notes.trim().slice(0, 400) || undefined;
    const workoutDateISO = toDateKey(new Date(startedAt));
    return {
      cleanExercises,
      durationMin,
      livePrIds,
      draftSession: {
        id: 'preview',
        title: safeTitle,
        category,
        pillar,
        dateISO: workoutDateISO,
        durationMin,
        intensity,
        xpEarned: getFixedWorkoutXp(intensity),
        exercises: cleanExercises,
        notes: safeNotes,
      },
    };
  };

  const handleSaveWorkout = () => {
    const { cleanExercises, durationMin, draftSession } = buildDraftWorkout();
    clearDraftStorage();
    onComplete(
      {
        title: draftSession.title,
        category,
        pillar,
        dateISO: draftSession.dateISO,
        durationMin,
        intensity,
        exercises: cleanExercises,
        notes: draftSession.notes,
      },
      saveAsTemplate
    );
    onClose();
  };

  return createPortal(
    <>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={category === 'yoga' ? 'Live yoga session' : 'Live workout session'}
        className="fixed inset-0 h-[100dvh] z-[110] bg-zeqon-base flex flex-col animate-fade-in"
      >
        {/* Top Live Bar (notch safe) */}
        <div
          className="px-4 sm:px-6 pb-3 border-b border-black/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-2 flex-shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleDiscard}
              className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium flex-shrink-0 transition-colors ${
                confirmDiscard
                  ? 'bg-red-500/15 text-red-400 font-semibold'
                  : 'text-zeqon-muted hover:text-zeqon-warm'
              }`}
            >
              {confirmDiscard ? 'Confirm?' : 'Discard'}
            </button>
            <div className="h-4 w-px bg-black/10 dark:bg-white/10" />
            <span className="text-sm font-semibold tabular-nums text-zeqon-ink">
              {formatClock(elapsedSec)}
            </span>
            {wakeLock.supported && phase === 'active' && (
              <button
                type="button"
                onClick={wakeLock.toggle}
                title="Keep screen awake while training"
                className={`hidden sm:inline-flex px-2 py-0.5 rounded-md text-[9.5px] font-semibold transition-colors ${
                  wakeLock.locked
                    ? 'bg-zeqon-accent/15 text-zeqon-accent'
                    : 'text-zeqon-subtle hover:text-zeqon-ink'
                }`}
              >
                {wakeLock.locked ? 'Screen On' : 'Wake Off'}
              </button>
            )}
          </div>

          <div className="hidden md:flex items-center gap-5 text-[11px] text-zeqon-muted tabular-nums">
            <span>{metrics.completedSets} sets</span>
            <span>{metrics.totalReps} reps</span>
            {metrics.tonnageKg > 0 && <span>{metrics.tonnageKg} kg</span>}
          </div>

          {phase === 'active' ? (
            <button
              type="button"
              onClick={() => setPhase('summary')}
              className="neu-action min-h-[38px] px-4 rounded-xl text-xs font-semibold flex-shrink-0"
            >
              Finish
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setPhase('active')}
              className="neu-btn min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-zeqon-ink flex-shrink-0"
            >
              Back
            </button>
          )}
        </div>

        {/* Mobile Live Stat Strip */}
        {phase === 'active' && (
          <div className="md:hidden grid grid-cols-3 border-b border-black/[0.05] dark:border-white/[0.05] text-center py-2 text-[11px] tabular-nums flex-shrink-0">
            <div>
              <span className="font-semibold text-zeqon-ink">
                {metrics.completedSets}
              </span>{' '}
              <span className="text-zeqon-subtle">sets</span>
            </div>
            <div>
              <span className="font-semibold text-zeqon-ink">
                {metrics.totalReps}
              </span>{' '}
              <span className="text-zeqon-subtle">reps</span>
            </div>
            <div>
              <span className="font-semibold text-zeqon-ink">
                {metrics.tonnageKg > 0
                  ? `${metrics.tonnageKg}kg`
                  : `${Math.round(metrics.totalHoldSec)}s`}
              </span>{' '}
              <span className="text-zeqon-subtle">
                {metrics.tonnageKg > 0 ? 'load' : 'holds'}
              </span>
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 sm:px-6 py-4 max-w-3xl w-full mx-auto space-y-4">
          {phase === 'active' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <input
                  id="live-workout-title"
                  name="liveWorkoutTitle"
                  type="text"
                  aria-label="Workout title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Workout title..."
                  className="flex-1 min-w-[180px] bg-transparent text-lg sm:text-2xl font-semibold tracking-tight text-zeqon-ink outline-none"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowRpe((v) => !v)}
                    title="Show optional RPE (6–10) effort rating per set"
                    className={`min-h-[34px] px-2.5 rounded-xl text-[10.5px] font-semibold transition-colors ${
                      showRpe
                        ? 'bg-zeqon-accent/15 text-zeqon-accent'
                        : 'neu-inset text-zeqon-subtle hover:text-zeqon-ink'
                    }`}
                  >
                    RPE
                  </button>
                  {practice === 'both' && (
                    <div className="neu-inset rounded-xl p-0.5 flex gap-0.5">
                      {(['calisthenics', 'yoga'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold capitalize ${
                            category === cat
                              ? 'neu-card text-zeqon-ink'
                              : 'text-zeqon-muted'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <RestTimerBar
                autoStartSignal={restSignal}
                autoStartEnabled={autoRest}
                onToggleAutoStart={() => setAutoRest((v) => !v)}
                supersetHint={supersetHint}
                autoStartDurationSec={restOverrideSec}
              />

              {exercises.length === 0 ? (
                <div className="neu-card rounded-2xl p-7 text-center space-y-2.5">
                  <p className="text-sm font-medium text-zeqon-ink">
                    Ready when you are.
                  </p>
                  <p className="text-xs text-zeqon-muted max-w-sm mx-auto">
                    Tap “Add Exercise” below to browse 700+ exercises with clean start &amp; peak form guides.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5 pb-4">
                  {exercises.map((ex, exIdx) => {
                    const last = getLastExercisePerformance(
                      ex.name,
                      ex.unit,
                      allWorkouts
                    );
                    const pref =
                      prefsVersion >= 0 ? getExercisePref(ex.name) : {};
                    let workingIdx = 0;

                    return (
                      <div
                        key={ex.key}
                        className="neu-card rounded-2xl p-3.5 sm:p-4 space-y-2.5"
                        style={
                          ex.supersetGroup
                            ? {
                                borderLeft: `3px solid ${
                                  SUPERSET_BORDER_COLOR[ex.supersetGroup] ??
                                  SUPERSET_BORDER_COLOR.A
                                }`,
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setLibraryQuery(ex.name);
                              setLibraryMode('browse');
                              setLibraryOpen(true);
                            }}
                            className="text-left group min-w-0 flex-1"
                          >
                            <h3 className="text-sm sm:text-[15px] font-semibold text-zeqon-ink group-hover:text-zeqon-accent transition-colors truncate">
                              {ex.name}
                            </h3>
                            <p className="text-[10.5px] text-zeqon-subtle mt-0.5 tabular-nums">
                              {last ? `Prev: ${last.summary} · ` : ''}
                              Tap for form guide
                            </p>
                          </button>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => cycleRestPref(ex.name)}
                              title="Default rest timer for this movement"
                              className={`min-h-[34px] px-2 rounded-lg text-[10.5px] font-semibold tabular-nums transition-colors ${
                                pref.restSec
                                  ? 'bg-zeqon-accent/15 text-zeqon-accent'
                                  : 'neu-inset text-zeqon-subtle hover:text-zeqon-ink'
                              }`}
                            >
                              {pref.restSec ? `${pref.restSec}s` : 'Rest'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          supersetGroup: cycleSupersetGroup(
                                            item.supersetGroup
                                          ),
                                        }
                                      : item
                                  )
                                )
                              }
                              title="Group exercises into a superset (A, B, C, D)"
                              className={`min-h-[34px] px-2 rounded-lg text-[10.5px] font-semibold transition-colors ${
                                ex.supersetGroup
                                  ? 'bg-zeqon-accent/15 text-zeqon-accent'
                                  : 'neu-inset text-zeqon-subtle hover:text-zeqon-ink'
                              }`}
                            >
                              {ex.supersetGroup ? `SS ${ex.supersetGroup}` : 'SS'}
                            </button>
                            <select
                              id={`live-ex-unit-${exIdx}`}
                              name={`liveExUnit-${exIdx}`}
                              aria-label="Exercise unit"
                              value={ex.unit}
                              onChange={(e) => {
                                const nextUnit = e.target
                                  .value as ExerciseEntry['unit'];
                                setExercises((prev) =>
                                  prev.map((item, i) =>
                                    i === exIdx
                                      ? { ...item, unit: nextUnit }
                                      : item
                                  )
                                );
                              }}
                              className="neu-inset rounded-lg px-2 py-1.5 text-[11px] font-medium text-zeqon-muted outline-none min-h-[34px]"
                            >
                              <option value="reps">reps</option>
                              <option value="sec">sec</option>
                              <option value="min">min</option>
                              <option value="kg">kg</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setExercises((prev) =>
                                  prev.filter((_, i) => i !== exIdx)
                                )
                              }
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-zeqon-subtle hover:text-zeqon-warm"
                              aria-label={`Remove ${ex.name}`}
                            >
                              <GlossIcon name="trash" size={15} />
                            </button>
                          </div>
                        </div>

                        {/* Pinned Cue & Progressive Overload Shortcuts */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {editingCueKey === ex.key ? (
                            <div className="flex-1 flex items-center gap-1.5 min-w-[200px]">
                              <input
                                id={`live-ex-cue-${exIdx}`}
                                name={`liveExCue-${exIdx}`}
                                type="text"
                                maxLength={120}
                                value={cueDraft}
                                onChange={(e) => setCueDraft(e.target.value)}
                                placeholder="Pinned cue (e.g. Ring notch 4, tuck chin)"
                                className="flex-1 min-h-[32px] neu-inset rounded-lg px-2.5 text-[11px] text-zeqon-ink outline-none"
                                autoFocus
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setExercisePref(ex.name, { cue: cueDraft });
                                  setPrefsVersion((v) => v + 1);
                                  setEditingCueKey(null);
                                }}
                                className="min-h-[32px] px-2.5 rounded-lg bg-zeqon-accent/20 text-zeqon-accent text-[10.5px] font-semibold"
                              >
                                Save
                              </button>
                              {pref.cue && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExercisePref(ex.name, { cue: '' });
                                    setCueDraft('');
                                    setPrefsVersion((v) => v + 1);
                                    setEditingCueKey(null);
                                  }}
                                  className="min-h-[32px] px-2 rounded-lg text-[10.5px] font-semibold text-zeqon-warm hover:underline"
                                >
                                  Clear
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingCueKey(null)}
                                className="min-h-[32px] px-2 rounded-lg text-[10.5px] text-zeqon-subtle"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setCueDraft(pref.cue ?? '');
                                setEditingCueKey(ex.key);
                              }}
                              className="text-left text-[10.5px] text-zeqon-subtle hover:text-zeqon-ink truncate max-w-full"
                            >
                              {pref.cue ? (
                                <span>
                                  <span className="font-semibold text-zeqon-muted">
                                    Cue:
                                  </span>{' '}
                                  {pref.cue}
                                </span>
                              ) : (
                                '+ Pin cue'
                              )}
                            </button>
                          )}

                          {last && editingCueKey !== ex.key && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  applyPrevToOpenSets(
                                    exIdx,
                                    last.peakValue,
                                    last.weightKg
                                  )
                                }
                                className="min-h-[26px] px-2 rounded-md neu-inset text-[10px] font-semibold text-zeqon-muted hover:text-zeqon-ink tabular-nums"
                              >
                                Match {last.peakValue}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  applyPrevToOpenSets(
                                    exIdx,
                                    last.peakValue +
                                      (ex.unit === 'sec' ? 5 : 1),
                                    last.weightKg
                                  )
                                }
                                className="min-h-[26px] px-2 rounded-md bg-zeqon-accent/15 text-[10px] font-semibold text-zeqon-accent tabular-nums"
                              >
                                +{ex.unit === 'sec' ? '5s' : '1'}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Live Hold Stopwatch for Static Calisthenics (sec) */}
                        {ex.unit === 'sec' && (
                          <div className="flex items-center justify-between gap-2 neu-inset rounded-xl px-3 py-2">
                            <span className="text-[11px] font-medium text-zeqon-muted tabular-nums">
                              {holdTimerKey === ex.key
                                ? `Hold: ${holdElapsedSec}s`
                                : 'Isometric Hold Stopwatch'}
                            </span>
                            {holdTimerKey === ex.key ? (
                              <button
                                type="button"
                                onClick={() => stopAndLogHold(ex.key)}
                                className="min-h-[30px] px-3 rounded-lg bg-[#f97316] text-[#111316] text-[11px] font-bold"
                              >
                                Stop &amp; Log
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setHoldTimerStartedAt(Date.now());
                                  setHoldElapsedSec(0);
                                  setHoldTimerKey(ex.key);
                                }}
                                className="min-h-[30px] px-3 rounded-lg neu-btn text-[11px] font-semibold text-zeqon-accent"
                              >
                                Start Hold
                              </button>
                            )}
                          </div>
                        )}

                        {/* Responsive Hevy Set Table Header */}
                        <div
                          className={`grid ${
                            showRpe
                              ? 'grid-cols-[38px_1fr_1fr_36px_42px_26px] sm:grid-cols-[44px_minmax(0,1fr)_80px_80px_48px_46px_30px]'
                              : 'grid-cols-[40px_1fr_1fr_44px_30px] sm:grid-cols-[44px_minmax(0,1fr)_84px_84px_48px_32px]'
                          } gap-1.5 sm:gap-2 px-1 text-[9.5px] font-semibold uppercase tracking-wider text-zeqon-subtle`}
                        >
                          <span>Set</span>
                          <span className="hidden sm:block">Prev</span>
                          <span className="text-center">{ex.unit}</span>
                          <span className="text-center">+kg</span>
                          {showRpe && <span className="text-center">RPE</span>}
                          <span className="text-center">Done</span>
                          <span />
                        </div>

                        <div className="space-y-2">
                          {ex.sets.map((s, sIdx) => {
                            const tag = s.tag ?? 'normal';
                            if (tag === 'normal' || tag === 'failure') {
                              workingIdx += 1;
                            }
                            const setLabel =
                              tag === 'warmup'
                                ? 'W'
                                : tag === 'failure'
                                  ? 'F'
                                  : String(workingIdx);
                            const prevBest = bestScoreMap.get(
                              `${ex.name.trim().toLowerCase()}::${ex.unit}`
                            );
                            const isWeightedSet = Boolean(
                              s.weightKg && s.weightKg > 0 && ex.unit === 'reps'
                            );
                            const currentScore = isWeightedSet
                              ? computeE1Rm(s.weightKg!, s.value)
                              : s.value;
                            const isLivePr =
                              s.completed &&
                              s.value > 0 &&
                              Boolean(prevBest) &&
                              (isWeightedSet
                                ? !prevBest!.weighted || currentScore > prevBest!.score
                                : !prevBest!.weighted && currentScore > prevBest!.score);

                            return (
                              <div
                                key={sIdx}
                                className={`grid ${
                                  showRpe
                                    ? 'grid-cols-[38px_1fr_1fr_36px_42px_26px] sm:grid-cols-[44px_minmax(0,1fr)_80px_80px_48px_46px_30px]'
                                    : 'grid-cols-[40px_1fr_1fr_44px_30px] sm:grid-cols-[44px_minmax(0,1fr)_84px_84px_48px_32px]'
                                } gap-1.5 sm:gap-2 items-center px-1 py-1 rounded-xl transition-colors ${
                                  s.completed
                                    ? 'bg-zeqon-accent/[0.12]'
                                    : 'bg-black/[0.02] dark:bg-white/[0.02]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSet(exIdx, sIdx, {
                                      tag: cycleTag(tag),
                                    })
                                  }
                                  title="Tap to cycle Normal / Warm-up W / Failure F"
                                  className={`relative w-9 h-10 sm:h-9 rounded-xl text-xs font-bold tabular-nums flex items-center justify-center active:scale-95 ${
                                    tag === 'warmup'
                                      ? 'bg-amber-500/15 text-amber-500'
                                      : tag === 'failure'
                                        ? 'bg-red-500/15 text-red-400'
                                        : 'neu-inset text-zeqon-muted'
                                  }`}
                                >
                                  {setLabel}
                                  {isLivePr && (
                                    <span
                                      className="absolute -top-1 -right-1 px-1 rounded bg-[#f97316] text-[#111316] text-[8px] font-extrabold leading-tight"
                                      title="New Personal Record!"
                                    >
                                      PR
                                    </span>
                                  )}
                                </button>

                                <span className="hidden sm:block text-[11px] text-zeqon-subtle tabular-nums truncate">
                                  {last ? last.summary : '—'}
                                </span>

                                <input
                                  id={`live-set-val-${exIdx}-${sIdx}`}
                                  name={`liveSetVal-${exIdx}-${sIdx}`}
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  max={2000}
                                  onFocus={(e) => e.currentTarget.select()}
                                  aria-label={`Set ${sIdx + 1} ${ex.unit}`}
                                  value={s.value}
                                  onChange={(e) =>
                                    updateSet(exIdx, sIdx, {
                                      value: Number(e.target.value),
                                    })
                                  }
                                  className="w-full h-10 sm:h-9 neu-inset rounded-xl px-2 text-sm font-semibold text-center text-zeqon-ink outline-none tabular-nums"
                                />

                                <input
                                  id={`live-set-kg-${exIdx}-${sIdx}`}
                                  name={`liveSetKg-${exIdx}-${sIdx}`}
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  max={500}
                                  step="0.5"
                                  placeholder="BW"
                                  onFocus={(e) => e.currentTarget.select()}
                                  aria-label={`Set ${sIdx + 1} added kg`}
                                  value={s.weightKg ?? ''}
                                  onChange={(e) => {
                                    const raw = e.target.value.trim();
                                    updateSet(exIdx, sIdx, {
                                      weightKg:
                                        raw === '' ? undefined : Number(raw),
                                    });
                                  }}
                                  className="w-full h-10 sm:h-9 neu-inset rounded-xl px-2 text-sm text-center text-zeqon-muted placeholder:text-zeqon-subtle/60 outline-none tabular-nums"
                                />

                                {showRpe && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSet(exIdx, sIdx, {
                                        rpe: cycleRpe(s.rpe),
                                      })
                                    }
                                    title="Tap to cycle RPE 7 → 10"
                                    className={`w-full h-10 sm:h-9 rounded-xl text-xs font-semibold tabular-nums flex items-center justify-center active:scale-95 ${
                                      s.rpe
                                        ? s.rpe >= 9
                                          ? 'bg-amber-500/15 text-amber-500'
                                          : 'neu-inset text-zeqon-ink'
                                        : 'neu-inset text-zeqon-subtle'
                                    }`}
                                  >
                                    {s.rpe ?? '—'}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSet(exIdx, sIdx, {
                                      completed: !s.completed,
                                    })
                                  }
                                  aria-label={`Complete set ${sIdx + 1}`}
                                  className={`w-10 h-10 sm:h-9 mx-auto rounded-xl flex items-center justify-center active:scale-95 transition-colors ${
                                    s.completed
                                      ? 'bg-zeqon-accent text-[#0d1214]'
                                      : 'neu-btn text-transparent'
                                  }`}
                                >
                                  <GlossIcon
                                    name="check"
                                    size={15}
                                    strokeWidth={16}
                                  />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => removeSet(exIdx, sIdx)}
                                  aria-label={`Remove set ${sIdx + 1}`}
                                  className="w-7 h-10 sm:h-9 text-zeqon-subtle hover:text-zeqon-warm flex items-center justify-center"
                                >
                                  <GlossIcon name="close" size={13} />
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => addSet(exIdx)}
                          className="w-full min-h-[40px] rounded-xl neu-btn text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink"
                        >
                          + Add Set
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="neu-card rounded-2xl p-5 sm:p-6 space-y-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                  Session Summary
                </p>
                <h2 className="text-xl font-semibold text-zeqon-ink mt-0.5">
                  {title || 'Calisthenics Session'}
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="neu-inset rounded-xl p-3">
                  <p className="text-[9.5px] uppercase font-semibold text-zeqon-subtle">
                    Duration
                  </p>
                  <p className="text-lg font-semibold text-zeqon-ink tabular-nums mt-0.5">
                    {Math.max(1, Math.round(elapsedSec / 60) || 1)} min
                  </p>
                </div>
                <div className="neu-inset rounded-xl p-3">
                  <p className="text-[9.5px] uppercase font-semibold text-zeqon-subtle">
                    Completed Sets
                  </p>
                  <p className="text-lg font-semibold text-zeqon-ink tabular-nums mt-0.5">
                    {metrics.completedSets}
                  </p>
                </div>
                <div className="neu-inset rounded-xl p-3">
                  <p className="text-[9.5px] uppercase font-semibold text-zeqon-subtle">
                    Reps
                  </p>
                  <p className="text-lg font-semibold text-zeqon-ink tabular-nums mt-0.5">
                    {metrics.totalReps}
                  </p>
                </div>
                <div className="neu-inset rounded-xl p-3">
                  <p className="text-[9.5px] uppercase font-semibold text-zeqon-subtle">
                    XP Reward
                  </p>
                  <p className="text-lg font-semibold text-zeqon-accent tabular-nums mt-0.5">
                    +{getFixedWorkoutXp(intensity)} XP
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="live-summary-intensity"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
                  >
                    Intensity
                  </label>
                  <select
                    id="live-summary-intensity"
                    name="liveIntensity"
                    value={intensity}
                    onChange={(e) =>
                      setIntensity(e.target.value as WorkoutSession['intensity'])
                    }
                    className="w-full min-h-[42px] neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
                  >
                    <option value="moderate">Moderate (+60 XP)</option>
                    <option value="high">High (+85 XP)</option>
                    <option value="max">Max Effort (+110 XP)</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="live-summary-pillar"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
                  >
                    Pillar
                  </label>
                  <select
                    id="live-summary-pillar"
                    name="livePillar"
                    value={pillar}
                    onChange={(e) => setPillar(e.target.value)}
                    className="w-full min-h-[42px] neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
                  >
                    {pillarList.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <textarea
                id="live-summary-notes"
                name="liveNotes"
                rows={2}
                aria-label="Workout session notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="How did it feel? Form notes for next session..."
                className="w-full neu-inset rounded-xl px-3.5 py-2.5 text-xs text-zeqon-ink outline-none resize-none"
              />

              <label className="flex items-center gap-2.5 text-xs text-zeqon-muted cursor-pointer min-h-[36px]">
                <input
                  id="live-save-template"
                  name="saveAsTemplate"
                  type="checkbox"
                  checked={saveAsTemplate}
                  onChange={(e) => setSaveAsTemplate(e.target.checked)}
                  className="accent-teal-400 w-4 h-4"
                />
                Save this session as a reusable routine template
              </label>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleSaveWorkout}
                  className="flex-1 min-h-[46px] rounded-2xl text-xs font-semibold neu-action"
                >
                  Save Workout &amp; Claim +{getFixedWorkoutXp(intensity)} XP
                </button>
                <button
                  type="button"
                  onClick={() => setSharePreviewOpen(true)}
                  className="min-h-[46px] px-5 rounded-2xl text-xs font-semibold neu-btn text-zeqon-ink"
                >
                  Share Card
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Thumb-Reach Bottom Action Bar (Active Mode) */}
        {phase === 'active' && (
          <div
            className="px-4 pt-2.5 border-t border-black/[0.07] dark:border-white/[0.07] bg-zeqon-base/95 backdrop-blur-md flex-shrink-0"
            style={{
              paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            }}
          >
            <div className="max-w-3xl mx-auto flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setLibraryQuery('');
                  setLibraryMode('pick');
                  setLibraryOpen(true);
                }}
                className="flex-1 min-h-[44px] rounded-xl neu-action text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <GlossIcon name="plus" size={14} />
                Add Exercise
              </button>
              <button
                type="button"
                onClick={() => {
                  setLibraryQuery('');
                  setLibraryMode('browse');
                  setLibraryOpen(true);
                }}
                className="min-h-[44px] px-4 rounded-xl neu-btn text-xs font-semibold text-zeqon-ink"
              >
                Library
              </button>
            </div>
          </div>
        )}
      </div>

      <ExerciseLibraryDrawer
        open={libraryOpen}
        initialQuery={libraryQuery}
        initialScope={practice === 'yoga' ? 'yoga' : 'calisthenics'}
        practice={practice}
        mode={libraryMode}
        onClose={() => setLibraryOpen(false)}
        onSelectExercise={
          libraryMode === 'pick' ? handleAddFromLibrary : undefined
        }
      />

      {sharePreviewOpen &&
        (() => {
          const { draftSession, livePrIds } = buildDraftWorkout();
          return (
            <WorkoutSummaryShareModal
              workout={draftSession}
              prExerciseIds={livePrIds}
              weekStreak={weekStreak}
              onClose={() => setSharePreviewOpen(false)}
            />
          );
        })()}
    </>,
    document.body
  );
};
