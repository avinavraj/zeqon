import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getFixedWorkoutXp } from '../../../../shared/constants';
import { toDateKey } from '../../../../shared/dateUtils';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { LifePillar, WorkoutSession } from '../../types/zeqon';
import { useWakeLock } from './useWakeLock';

interface FlowPose {
  id: string;
  name: string;
  seconds: number;
  cue?: string;
}

interface FlowPreset {
  id: string;
  title: string;
  subtitle: string;
  poses: Array<{ name: string; seconds: number; cue: string }>;
}

const FLOW_PRESETS: FlowPreset[] = [
  {
    id: 'morning-mobility',
    title: 'Morning Mobility',
    subtitle: 'Spine, hips & shoulders wake-up',
    poses: [
      { name: 'Cat-Cow Stretch', seconds: 45, cue: 'Sync inhale with arch, exhale with round' },
      { name: 'Downward Facing Dog', seconds: 45, cue: 'Lengthen spine, pedal heels slowly' },
      { name: 'World’s Greatest Stretch', seconds: 60, cue: '30s each side, open chest to ceiling' },
      { name: 'Deep Squat Hold', seconds: 45, cue: 'Chest tall, pry knees gently outward' },
      { name: 'Child’s Pose', seconds: 45, cue: 'Breathe wide into lower ribs' },
    ],
  },
  {
    id: 'post-workout',
    title: 'Post-Workout Decompress',
    subtitle: 'Down-regulate nervous system after training',
    poses: [
      { name: 'Dead Hang', seconds: 30, cue: 'Relax shoulders and decompress spine' },
      { name: 'Chest Doorway Stretch', seconds: 45, cue: 'Gentle tension, keep ribs down' },
      { name: 'Pigeon Pose', seconds: 90, cue: '45s each side, relax jaw and hips' },
      { name: 'Supine Spinal Twist', seconds: 60, cue: '30s each side, shoulders grounded' },
      { name: 'Savasana', seconds: 60, cue: 'Slow 4s inhale, 6s exhale' },
    ],
  },
  {
    id: 'hip-shoulder-reset',
    title: 'Hip & Shoulder Reset',
    subtitle: 'Counter desk posture & tight lats',
    poses: [
      { name: '90/90 Hold', seconds: 60, cue: '30s each side, tall pelvis' },
      { name: 'Puppy Pose', seconds: 45, cue: 'Melt sternum toward floor' },
      { name: 'Thread the Needle', seconds: 60, cue: '30s each side, slow rotation' },
      { name: 'Cobra Pose', seconds: 40, cue: 'Draw shoulders away from ears' },
      { name: 'Seated Forward Fold', seconds: 45, cue: 'Hinge at hips, soften neck' },
    ],
  },
];

let sharedYogaAudioCtx: AudioContext | null = null;

function playSoftBell(isFinal = false) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedYogaAudioCtx || sharedYogaAudioCtx.state === 'closed') {
      sharedYogaAudioCtx = new AudioCtx();
    }
    const ctx = sharedYogaAudioCtx;
    void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFinal ? 528 : 396, ctx.currentTime);
    if (isFinal) {
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.25);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (isFinal ? 0.9 : 0.45));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isFinal ? 0.95 : 0.5));
  } catch {
    // ignore blocked audio
  }
  try {
    navigator.vibrate?.(isFinal ? [150, 80, 150] : [90]);
  } catch {
    // ignore
  }
}

function makePoses(preset: FlowPreset): FlowPose[] {
  return preset.poses.map((p, idx) => ({
    id: `${preset.id}-${idx}-${Date.now()}`,
    name: p.name,
    seconds: p.seconds,
    cue: p.cue,
  }));
}

export const YogaFlowModal: React.FC<{
  open: boolean;
  defaultPillar: LifePillar;
  onClose: () => void;
  onInspectPose: (query: string) => void;
  onComplete: (session: Omit<WorkoutSession, 'id' | 'xpEarned'>) => void;
}> = ({ open, defaultPillar, onClose, onInspectPose, onComplete }) => {
  const [phase, setPhase] = useState<'setup' | 'running' | 'done'>('setup');
  const [flowTitle, setFlowTitle] = useState(FLOW_PRESETS[0].title);
  const [poses, setPoses] = useState<FlowPose[]>(() => makePoses(FLOW_PRESETS[0]));
  const [newPoseName, setNewPoseName] = useState('');
  const [newPoseSec, setNewPoseSec] = useState(45);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(FLOW_PRESETS[0].poses[0].seconds);
  const [running, setRunning] = useState(false);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const endAtRef = useRef<number | null>(null);
  const wakeLock = useWakeLock(open && phase === 'running');

  useEffect(() => {
    if (!open) return;
    setPhase('setup');
    setRunning(false);
    setCurrentIdx(0);
    endAtRef.current = null;
  }, [open]);

  const totalSec = useMemo(
    () => poses.reduce((sum, p) => sum + p.seconds, 0),
    [poses]
  );

  const advancePose = useCallback(
    (delta: number) => {
      const nextIdx = currentIdx + delta;
      if (nextIdx < 0) {
        setCurrentIdx(0);
        setRemainingSec(poses[0]?.seconds ?? 30);
        endAtRef.current = running ? Date.now() + (poses[0]?.seconds ?? 30) * 1000 : null;
        return;
      }
      if (nextIdx >= poses.length) {
        endAtRef.current = null;
        setRunning(false);
        setPhase('done');
        playSoftBell(true);
        return;
      }
      playSoftBell(false);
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
  }, [open, phase, running, advancePose]);

  if (!open) return null;

  const activePose = poses[currentIdx] ?? poses[0];
  const nextPose = poses[currentIdx + 1];
  const progressPct = activePose
    ? Math.max(
        0,
        Math.min(100, Math.round(((activePose.seconds - remainingSec) / activePose.seconds) * 100))
      )
    : 0;

  const handleLoadPreset = (preset: FlowPreset) => {
    setFlowTitle(preset.title);
    setPoses(makePoses(preset));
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
      },
    ]);
    setNewPoseName('');
  };

  const handleStartFlow = () => {
    if (poses.length === 0) return;
    setStartedAt(Date.now());
    setCurrentIdx(0);
    setRemainingSec(poses[0].seconds);
    endAtRef.current = Date.now() + poses[0].seconds * 1000;
    setPhase('running');
    setRunning(true);
    playSoftBell(false);
  };

  const handleSaveSession = () => {
    const elapsedMin = Math.max(
      1,
      Math.round(
        (phase === 'done' ? totalSec : Math.max(60, (Date.now() - startedAt) / 1000)) / 60
      )
    );
    onComplete({
      title: flowTitle.trim() || 'Guided Yoga Flow',
      category: 'yoga',
      pillar: defaultPillar,
      dateISO: toDateKey(),
      durationMin: elapsedMin,
      intensity: totalSec >= 1200 ? 'high' : 'moderate',
      exercises: poses.map((p, idx) => ({
        id: `flow-${Date.now()}-${idx}`,
        name: p.name,
        sets: 1,
        amount: p.seconds,
        unit: 'sec',
        setEntries: [{ value: p.seconds, completed: true }],
      })),
    });
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 h-[100dvh] z-[115] bg-zeqon-base flex flex-col animate-fade-in">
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
            Guided Flow · {Math.round(totalSec / 60)}m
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {FLOW_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleLoadPreset(preset)}
                  className={`text-left rounded-2xl p-3 transition-colors ${
                    flowTitle === preset.title
                      ? 'neu-card border border-zeqon-accent/40'
                      : 'neu-inset hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <p className="text-xs font-semibold text-zeqon-ink">
                    {preset.title}
                  </p>
                  <p className="text-[10.5px] text-zeqon-subtle mt-0.5">
                    {preset.poses.length} poses ·{' '}
                    {Math.round(
                      preset.poses.reduce((s, p) => s + p.seconds, 0) / 60
                    )}
                    m
                  </p>
                </button>
              ))}
            </div>

            <input
              id="yoga-flow-title"
              name="yogaFlowTitle"
              type="text"
              aria-label="Flow title"
              value={flowTitle}
              onChange={(e) => setFlowTitle(e.target.value)}
              className="w-full bg-transparent text-lg font-semibold text-zeqon-ink outline-none"
            />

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
                          prev.map((p, i) => (i === idx ? { ...p, seconds: sec } : p))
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

            <div className="flex items-center gap-2">
              <input
                id="yoga-add-pose-name"
                name="yogaAddPoseName"
                type="text"
                aria-label="Add pose name"
                value={newPoseName}
                onChange={(e) => setNewPoseName(e.target.value)}
                placeholder="Add pose (e.g. Warrior II)..."
                className="flex-1 min-h-[40px] neu-inset rounded-xl px-3 text-xs text-zeqon-ink outline-none"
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
                <span className="text-xl font-normal text-zeqon-muted ml-1">s</span>
              </div>
              <div className="h-2 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden max-w-xs mx-auto">
                <div
                  className="h-full rounded-full bg-zeqon-accent transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              {nextPose && (
                <p className="text-[11px] text-zeqon-subtle">
                  Next: <span className="font-medium text-zeqon-muted">{nextPose.name}</span> ({nextPose.seconds}s)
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
                        Math.max(1, Math.ceil((endAtRef.current - Date.now()) / 1000))
                      );
                    }
                    endAtRef.current = null;
                    setRunning(false);
                  } else {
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
              Flow Complete
            </p>
            <h2 className="text-xl font-semibold text-zeqon-ink">
              {flowTitle}
            </h2>
            <p className="text-xs text-zeqon-muted tabular-nums">
              {poses.length} poses · {Math.max(1, Math.round(totalSec / 60))} min · +{getFixedWorkoutXp('moderate')} XP
            </p>
            <button
              type="button"
              onClick={handleSaveSession}
              className="w-full min-h-[46px] rounded-2xl neu-action text-xs font-semibold"
            >
              Save Yoga Session &amp; Claim +{getFixedWorkoutXp('moderate')} XP
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
