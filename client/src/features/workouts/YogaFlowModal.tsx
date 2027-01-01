import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getFixedWorkoutXp } from '../../../../shared/constants';
import { toDateKey } from '../../../../shared/dateUtils';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { LifePillar, WorkoutSession } from '../../types/zeqon';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useWakeLock } from './useWakeLock';
import { WorkoutSummaryShareModal } from './WorkoutSummaryShareModal';
import {
  BREATH_PATTERNS,
  FLOW_PRESETS,
  getYogaAudioCtx,
  makePoses,
  playSoftBell,
  readCustomFlows,
  saveCustomFlows,
  startAmbientSound,
  type AmbientMode,
  type BreathPatternId,
  type FlowPose,
  type FlowPreset,
} from './yogaFlowPresets';

export const YogaFlowModal: React.FC<{
  open: boolean;
  defaultPillar: LifePillar;
  weekStreak?: number;
  onClose: () => void;
  onInspectPose: (query: string) => void;
  onComplete: (session: Omit<WorkoutSession, 'id' | 'xpEarned'>) => void;
}> = ({
  open,
  defaultPillar,
  weekStreak = 0,
  onClose,
  onInspectPose,
  onComplete,
}) => {
  const [phase, setPhase] = useState<'setup' | 'running' | 'done'>('setup');
  const [finishedEarlySec, setFinishedEarlySec] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [shareOpen, setShareOpen] = useState(false);
  useDialogA11y(open, onClose, dialogRef);
  const [customFlows, setCustomFlows] = useState<FlowPreset[]>(() =>
    readCustomFlows()
  );
  const [activePresetId, setActivePresetId] = useState<string>(FLOW_PRESETS[0].id);
  const [flowTitle, setFlowTitle] = useState(FLOW_PRESETS[0].title);
  const [poses, setPoses] = useState<FlowPose[]>(() => makePoses(FLOW_PRESETS[0]));
  const [newPoseName, setNewPoseName] = useState('');
  const [newPoseSec, setNewPoseSec] = useState(45);
  const [newPoseBilateral, setNewPoseBilateral] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(FLOW_PRESETS[0].poses[0].seconds);
  const [running, setRunning] = useState(false);
  const [breathPattern, setBreathPattern] = useState<BreathPatternId>('off');
  const [breathTick, setBreathTick] = useState(0);
  const [ambient, setAmbient] = useState<AmbientMode>('off');
  const [intention, setIntention] = useState('');
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const pausedMsRef = useRef<number>(0);
  const pausedAtRef = useRef<number | null>(null);
  const breathStartedRef = useRef<number>(Date.now());
  const endAtRef = useRef<number | null>(null);
  const halfBellFiredRef = useRef<number | null>(null);
  const ambientSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const wakeLock = useWakeLock(open && phase === 'running');

  useEffect(() => {
    if (!open) return;
    setPhase('setup');
    setRunning(false);
    setCurrentIdx(0);
    setShareOpen(false);
    endAtRef.current = null;
    halfBellFiredRef.current = null;
  }, [open]);

  // Ambient sound lifecycle
  useEffect(() => {
    const stop = () => {
      try {
        ambientSourceRef.current?.stop();
        ambientSourceRef.current?.disconnect();
      } catch {
        // ignore
      }
      ambientSourceRef.current = null;
    };
    if (!open || phase !== 'running' || !running || ambient === 'off') {
      stop();
      return;
    }
    try {
      const ctx = getYogaAudioCtx();
      if (ctx) {
        ctx.resume().catch(() => {});
        stop();
        ambientSourceRef.current = startAmbientSound(ctx, ambient);
      }
    } catch {
      stop();
    }
    return stop;
  }, [open, phase, running, ambient]);

  // Calm breathing pacer ticker (wall-clock anchored so backgrounding never drifts)
  useEffect(() => {
    if (!open || phase !== 'running' || !running || breathPattern === 'off') {
      return;
    }
    const tick = () => {
      const elapsed = Math.max(
        0,
        Math.floor((Date.now() - breathStartedRef.current) / 1000)
      );
      setBreathTick(elapsed);
    };
    tick();
    const id = window.setInterval(tick, 350);
    const onVis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [open, phase, running, breathPattern]);

  const totalSec = useMemo(
    () => poses.reduce((sum, p) => sum + p.seconds, 0),
    [poses]
  );

  const advancePose = useCallback(
    (delta: number) => {
      const nextIdx = currentIdx + delta;
      halfBellFiredRef.current = null;
      if (nextIdx < 0) {
        setCurrentIdx(0);
        const sec = poses[0]?.seconds ?? 30;
        setRemainingSec(sec);
        endAtRef.current = running ? Date.now() + sec * 1000 : null;
        return;
      }
      if (nextIdx >= poses.length) {
        endAtRef.current = null;
        setRunning(false);
        setPhase('done');
        playSoftBell('final');
        return;
      }
      playSoftBell('step');
      setCurrentIdx(nextIdx);
      const sec = poses[nextIdx].seconds;
      setRemainingSec(sec);
      endAtRef.current = running ? Date.now() + sec * 1000 : null;
    },
    [currentIdx, poses, running]
  );

  useEffect(() => {
    if (!open || phase !== 'running' || !running) return;
    if (endAtRef.current === null) {
      endAtRef.current = Date.now() + remainingSec * 1000;
    }
    const tick = () => {
      if (endAtRef.current === null) return;
      const left = Math.ceil((endAtRef.current - Date.now()) / 1000);
      const curPose = poses[currentIdx];
      if (
        curPose?.bilateral &&
        curPose.seconds >= 20 &&
        left <= Math.floor(curPose.seconds / 2) &&
        left > 0 &&
        halfBellFiredRef.current !== currentIdx
      ) {
        halfBellFiredRef.current = currentIdx;
        playSoftBell('half');
      }
      if (left <= 0) {
        advancePose(1);
      } else {
        setRemainingSec(left);
      }
    };
    tick();
    const id = window.setInterval(tick, 300);
    const onVis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [open, phase, running, advancePose, poses, currentIdx]);

  if (!open) return null;

  const activePose = poses[currentIdx] ?? poses[0];
  const nextPose = poses[currentIdx + 1];
  const progressPct = activePose
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((activePose.seconds - remainingSec) / activePose.seconds) * 100
          )
        )
      )
    : 0;
  const isSecondSide = Boolean(
    activePose?.bilateral && remainingSec <= Math.floor(activePose.seconds / 2)
  );

  let breathCue: { label: string; left: number } | null = null;
  if (breathPattern !== 'off') {
    const pattern = BREATH_PATTERNS[breathPattern];
    const cycleLen = pattern.phases.reduce((sum, p) => sum + p.sec, 0);
    let pos = breathTick % cycleLen;
    for (const ph of pattern.phases) {
      if (pos < ph.sec) {
        breathCue = { label: ph.label, left: ph.sec - pos };
        break;
      }
      pos -= ph.sec;
    }
  }

  const allFlows = [...customFlows, ...FLOW_PRESETS];

  const buildSessionObject = (): Omit<WorkoutSession, 'id' | 'xpEarned'> => {
    const activeSeconds =
      finishedEarlySec !== null
        ? finishedEarlySec
        : phase === 'done'
          ? totalSec
          : Math.max(60, Math.round((Date.now() - startedAt) / 1000));
    const loggedPoses =
      finishedEarlySec !== null ? poses.slice(0, currentIdx + 1) : poses;
    const actualIntensity: WorkoutSession['intensity'] =
      activeSeconds >= 1200 ? 'high' : 'moderate';
    return {
      title: (flowTitle.trim() || 'Guided Yoga Flow').slice(0, 100),
      category: 'yoga',
      pillar: defaultPillar,
      dateISO: toDateKey(new Date(startedAt)),
      durationMin: Math.max(1, Math.min(600, Math.round(activeSeconds / 60))),
      intensity: actualIntensity,
      exercises: loggedPoses.slice(0, 40).map((p, idx) => ({
        id: `flow-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        name: p.name.trim().slice(0, 80) || 'Pose',
        sets: 1,
        amount: Math.max(1, Math.min(2000, Math.round(p.seconds))),
        unit: 'sec',
        setEntries: [{ value: Math.max(1, Math.min(2000, Math.round(p.seconds))), completed: true }],
      })),
      notes: intention.trim().slice(0, 400) || undefined,
    };
  };

  const handleLoadPreset = (preset: FlowPreset) => {
    setActivePresetId(preset.id);
    setFlowTitle(preset.title);
    setPoses(makePoses(preset));
  };

  const handleSaveCustomFlow = () => {
    const cleanTitle = flowTitle.trim();
    if (!cleanTitle || poses.length === 0) return;
    const saved: FlowPreset = {
      id: `yflow-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle.slice(0, 48),
      subtitle: 'Custom sequence',
      custom: true,
      poses: poses.map((p) => ({
        name: p.name,
        seconds: p.seconds,
        cue: p.cue ?? '',
        bilateral: p.bilateral,
      })),
    };
    const next = [saved, ...customFlows].slice(0, 10);
    setCustomFlows(next);
    saveCustomFlows(next);
  };

  const handleDeleteCustomFlow = (id: string) => {
    const next = customFlows.filter((f) => f.id !== id);
    setCustomFlows(next);
    saveCustomFlows(next);
  };

  const handleAddPose = () => {
    const name = newPoseName.trim();
    if (!name) return;
    setPoses((prev) => [
      ...prev,
      {
        id: `pose-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: name.slice(0, 80),
        seconds: Math.max(10, Math.min(600, Math.round(newPoseSec) || 45)),
        bilateral: newPoseBilateral,
      },
    ]);
    setNewPoseName('');
    setNewPoseBilateral(false);
  };

  const handleStartFlow = () => {
    if (poses.length === 0) return;
    setFinishedEarlySec(null);
    const now = Date.now();
    setStartedAt(now);
    pausedMsRef.current = 0;
    pausedAtRef.current = null;
    breathStartedRef.current = now;
    setCurrentIdx(0);
    setBreathTick(0);
    setRemainingSec(poses[0].seconds);
    halfBellFiredRef.current = null;
    endAtRef.current = now + poses[0].seconds * 1000;
    setPhase('running');
    setRunning(true);
    playSoftBell('step');
  };

  const handleSaveSession = () => {
    onComplete(buildSessionObject());
    onClose();
  };

  const actualDurationSec =
    finishedEarlySec !== null ? finishedEarlySec : totalSec;
  const actualDurationMin = Math.max(1, Math.round(actualDurationSec / 60));
  const loggedPoseCount =
    finishedEarlySec !== null
      ? Math.min(poses.length, currentIdx + 1)
      : poses.length;
  const summaryIntensity: WorkoutSession['intensity'] =
    actualDurationSec >= 1200 ? 'high' : 'moderate';
  const summaryXp = getFixedWorkoutXp(summaryIntensity);

  return createPortal(
    <>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Yoga flow studio"
        className="fixed inset-0 h-[100dvh] z-[115] bg-zeqon-base flex flex-col animate-fade-in"
      >
        {/* Header */}
        <div
          className="px-4 sm:px-6 pb-3 border-b border-black/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-2 flex-shrink-0"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-zeqon-muted hover:text-zeqon-ink"
            >
              Close
            </button>
            <div className="h-4 w-px bg-black/10 dark:bg-white/10" />
            <span className="text-xs font-semibold text-zeqon-ink truncate">
              Yoga Studio · {Math.round(totalSec / 60)}m
            </span>
            {wakeLock.supported && phase === 'running' && (
              <span
                className={`hidden sm:inline-flex px-2 py-0.5 rounded-md text-[9.5px] font-semibold ${
                  wakeLock.locked
                    ? 'bg-zeqon-accent/15 text-zeqon-accent'
                    : 'text-zeqon-subtle'
                }`}
              >
                {wakeLock.locked ? 'Screen On' : 'Wake Off'}
              </span>
            )}
          </div>

          {phase === 'running' && (
            <button
              type="button"
              onClick={() => {
                endAtRef.current = null;
                const extraPaused =
                  pausedAtRef.current !== null ? Date.now() - pausedAtRef.current : 0;
                pausedAtRef.current = null;
                const activeMs = Math.max(
                  1000,
                  Date.now() - startedAt - pausedMsRef.current - extraPaused
                );
                setFinishedEarlySec(Math.round(activeMs / 1000));
                setRunning(false);
                setPhase('done');
              }}
              className="neu-btn min-h-[36px] px-3 rounded-xl text-xs font-semibold text-zeqon-ink"
            >
              Finish Early
            </button>
          )}
        </div>

        {/* Body */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 max-w-2xl w-full mx-auto flex flex-col gap-4"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          {phase === 'setup' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {allFlows.map((preset) => (
                  <div
                    key={preset.id}
                    className={`relative rounded-2xl p-2.5 transition-colors ${
                      activePresetId === preset.id
                        ? 'neu-card border border-zeqon-accent/40'
                        : 'neu-inset hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadPreset(preset)}
                      className="text-left w-full"
                    >
                      <p className="text-[11px] font-semibold text-zeqon-ink truncate pr-4">
                        {preset.title}
                      </p>
                      <p className="text-[9.5px] text-zeqon-subtle mt-0.5 tabular-nums">
                        {preset.custom ? 'Custom · ' : ''}
                        {preset.poses.length} ·{' '}
                        {Math.round(
                          preset.poses.reduce((s, p) => s + p.seconds, 0) / 60
                        )}
                        m
                      </p>
                    </button>
                    {preset.custom && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomFlow(preset.id)}
                        aria-label={`Delete ${preset.title}`}
                        className="absolute top-1.5 right-1.5 text-zeqon-subtle hover:text-zeqon-warm text-xs px-1"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="yoga-flow-title"
                  name="yogaFlowTitle"
                  type="text"
                  aria-label="Flow title"
                  value={flowTitle}
                  onChange={(e) => setFlowTitle(e.target.value)}
                  className="flex-1 min-w-[180px] bg-transparent text-lg font-semibold text-zeqon-ink outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveCustomFlow}
                  className="min-h-[32px] px-3 rounded-xl neu-btn text-[10.5px] font-semibold text-zeqon-accent"
                >
                  Save Flow
                </button>
              </div>

              {/* Breath pacer & ambient sound */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-semibold text-zeqon-subtle">Breath</span>
                  <div className="flex gap-1">
                    {(['off', 'box', '478', 'coherent'] as const).map((bp) => (
                      <button
                        key={bp}
                        type="button"
                        onClick={() => setBreathPattern(bp)}
                        className={`px-2 py-0.5 rounded-lg font-semibold ${
                          breathPattern === bp
                            ? 'neu-card text-zeqon-accent'
                            : 'text-zeqon-subtle hover:text-zeqon-ink'
                        }`}
                      >
                        {bp === 'off'
                          ? 'Off'
                          : bp === 'box'
                            ? 'Box'
                            : bp === '478'
                              ? '4-7-8'
                              : '5-5'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-semibold text-zeqon-subtle">Ambient</span>
                  <div className="flex gap-1">
                    {(['off', 'rain', 'brown'] as const).map((am) => (
                      <button
                        key={am}
                        type="button"
                        onClick={() => setAmbient(am)}
                        className={`px-2 py-0.5 rounded-lg capitalize font-semibold ${
                          ambient === am
                            ? 'neu-card text-zeqon-accent'
                            : 'text-zeqon-subtle hover:text-zeqon-ink'
                        }`}
                      >
                        {am}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {poses.map((pose, idx) => (
                  <div
                    key={pose.id}
                    className="neu-card rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onInspectPose(pose.name)}
                        className="text-xs font-semibold text-zeqon-ink hover:text-zeqon-accent truncate block max-w-full text-left"
                      >
                        {idx + 1}. {pose.name}
                      </button>
                      {pose.cue && (
                        <p className="text-[10.5px] text-zeqon-subtle truncate">
                          {pose.cue}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPoses((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, bilateral: !p.bilateral } : p
                            )
                          )
                        }
                        title="Halfway chime for switching Left → Right side"
                        className={`px-1.5 py-1 rounded-md text-[9.5px] font-semibold ${
                          pose.bilateral
                            ? 'bg-zeqon-accent/15 text-zeqon-accent'
                            : 'text-zeqon-subtle hover:text-zeqon-ink'
                        }`}
                      >
                        L/R
                      </button>
                      <input
                        id={`yoga-pose-sec-${idx}`}
                        name={`yogaPoseSec-${idx}`}
                        type="number"
                        min={10}
                        max={600}
                        aria-label={`${pose.name} hold seconds`}
                        value={pose.seconds}
                        onChange={(e) => {
                          const sec = Math.max(
                            10,
                            Math.min(600, Number(e.target.value) || 30)
                          );
                          setPoses((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, seconds: sec } : p
                            )
                          );
                        }}
                        className="w-14 h-8 neu-inset rounded-lg text-xs font-semibold text-center text-zeqon-ink tabular-nums outline-none"
                      />
                      <span className="text-[10px] text-zeqon-subtle">s</span>
                      <button
                        type="button"
                        disabled={poses.length <= 1}
                        onClick={() =>
                          setPoses((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Remove ${pose.name}`}
                        className="w-7 h-7 flex items-center justify-center text-zeqon-subtle hover:text-zeqon-warm disabled:opacity-30"
                      >
                        <GlossIcon name="close" size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  id="yoga-add-pose-name"
                  name="yogaAddPoseName"
                  type="text"
                  aria-label="Add pose name"
                  value={newPoseName}
                  onChange={(e) => setNewPoseName(e.target.value)}
                  placeholder="Add pose (e.g. Warrior II)..."
                  className="flex-1 min-w-[160px] min-h-[40px] neu-inset rounded-xl px-3 text-xs text-zeqon-ink outline-none"
                />
                <input
                  id="yoga-add-pose-sec"
                  name="yogaAddPoseSec"
                  type="number"
                  min={10}
                  max={600}
                  aria-label="Hold seconds for new pose"
                  value={newPoseSec}
                  onChange={(e) => setNewPoseSec(Number(e.target.value))}
                  className="w-16 min-h-[40px] neu-inset rounded-xl px-2 text-xs text-center text-zeqon-ink tabular-nums outline-none"
                />
                <button
                  type="button"
                  onClick={() => setNewPoseBilateral((v) => !v)}
                  className={`min-h-[40px] px-2.5 rounded-xl text-[10.5px] font-semibold ${
                    newPoseBilateral
                      ? 'bg-zeqon-accent/15 text-zeqon-accent'
                      : 'neu-inset text-zeqon-subtle'
                  }`}
                >
                  L/R
                </button>
                <button
                  type="button"
                  onClick={handleAddPose}
                  className="min-h-[40px] px-3.5 rounded-xl neu-btn text-xs font-semibold text-zeqon-ink"
                >
                  + Add
                </button>
              </div>

              <button
                type="button"
                onClick={handleStartFlow}
                className="w-full min-h-[46px] rounded-2xl neu-action text-xs font-semibold mt-auto"
              >
                Start Guided Flow ({Math.round(totalSec / 60)} min)
              </button>
            </>
          )}

          {phase === 'running' && activePose && (
            <div className="flex-1 flex flex-col justify-between gap-6 py-4">
              <div className="text-center space-y-1">
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle tabular-nums">
                  Pose {currentIdx + 1} of {poses.length}
                  {activePose.bilateral && (
                    <span className="ml-2 text-zeqon-accent">
                      · {isSecondSide ? 'Side 2 (Switch)' : 'Side 1'}
                    </span>
                  )}
                </p>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zeqon-ink">
                  {activePose.name}
                </h2>
                {activePose.cue && (
                  <p className="text-xs sm:text-sm text-zeqon-muted max-w-md mx-auto">
                    {activePose.cue}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => onInspectPose(activePose.name)}
                  className="text-[11px] font-semibold text-zeqon-accent hover:underline mt-1"
                >
                  View Form Guide
                </button>
              </div>

              <div className="neu-card rounded-3xl p-8 text-center space-y-4">
                <div className="text-6xl sm:text-7xl font-semibold tracking-tight tabular-nums text-zeqon-ink">
                  {remainingSec}
                  <span className="text-xl font-normal text-zeqon-muted ml-1">
                    s
                  </span>
                </div>
                {breathCue && (
                  <p className="text-xs font-semibold text-zeqon-accent tabular-nums tracking-wide">
                    {breathCue.label} · {breathCue.left}s
                  </p>
                )}
                <div className="h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden max-w-xs mx-auto">
                  <div
                    className="h-full rounded-full bg-zeqon-accent transition-[width] duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                {nextPose && (
                  <p className="text-[11px] text-zeqon-subtle">
                    Next:{' '}
                    <span className="font-medium text-zeqon-muted">
                      {nextPose.name}
                    </span>{' '}
                    ({nextPose.seconds}s)
                  </p>
                )}
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => advancePose(-1)}
                  className="min-h-[44px] px-5 rounded-xl neu-btn text-xs font-semibold text-zeqon-ink"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (running) {
                      if (endAtRef.current !== null) {
                        setRemainingSec(
                          Math.max(
                            1,
                            Math.ceil((endAtRef.current - Date.now()) / 1000)
                          )
                        );
                      }
                      pausedAtRef.current = Date.now();
                      endAtRef.current = null;
                      setRunning(false);
                    } else {
                      if (pausedAtRef.current !== null) {
                        pausedMsRef.current += Math.max(0, Date.now() - pausedAtRef.current);
                        pausedAtRef.current = null;
                      }
                      breathStartedRef.current = Date.now() - breathTick * 1000;
                      endAtRef.current = Date.now() + remainingSec * 1000;
                      setRunning(true);
                    }
                  }}
                  className="min-h-[46px] px-8 rounded-2xl neu-action text-xs font-semibold"
                >
                  {running ? 'Pause' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={() => advancePose(1)}
                  className="min-h-[44px] px-5 rounded-xl neu-btn text-xs font-semibold text-zeqon-ink"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {phase === 'done' && (
            <div className="neu-card rounded-2xl p-6 text-center space-y-4 my-auto">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-accent">
                Practice Complete
              </p>
              <h2 className="text-xl font-semibold text-zeqon-ink">
                {flowTitle}
              </h2>
              <p className="text-xs text-zeqon-muted tabular-nums">
                {loggedPoseCount} {loggedPoseCount === 1 ? 'pose' : 'poses'} ·{' '}
                {actualDurationMin} min · +{summaryXp} XP
              </p>
              <textarea
                id="yoga-session-intention"
                name="yogaSessionIntention"
                rows={2}
                aria-label="Practice reflection note"
                value={intention}
                onChange={(e) => setIntention(e.target.value)}
                placeholder="How does your body and mind feel after this flow?"
                className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none resize-none"
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleSaveSession}
                  className="flex-1 min-h-[46px] rounded-2xl neu-action text-xs font-semibold"
                >
                  Save Yoga Session &amp; Claim +{summaryXp} XP
                </button>
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="min-h-[46px] px-5 rounded-2xl neu-btn text-xs font-semibold text-zeqon-ink"
                >
                  Share Card
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <WorkoutSummaryShareModal
        workout={
          shareOpen
            ? {
                ...buildSessionObject(),
                id: 'yoga-preview',
                xpEarned: summaryXp,
              }
            : null
        }
        prExerciseIds={[]}
        weekStreak={weekStreak}
        onClose={() => setShareOpen(false)}
      />
    </>,
    document.body
  );
};
