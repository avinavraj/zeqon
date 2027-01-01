import { CUSTOM_YOGA_FLOWS_KEY } from '../../lib/storageKeys';

export interface FlowPose {
  id: string;
  name: string;
  seconds: number;
  cue?: string;
  bilateral?: boolean;
}

export interface FlowPreset {
  id: string;
  title: string;
  subtitle: string;
  poses: Array<{ name: string; seconds: number; cue: string; bilateral?: boolean }>;
  custom?: boolean;
}

export type BreathPatternId = 'off' | 'box' | '478' | 'coherent';
export type AmbientMode = 'off' | 'rain' | 'brown';

const CUSTOM_FLOWS_KEY = CUSTOM_YOGA_FLOWS_KEY;

export const BREATH_PATTERNS: Record<
  Exclude<BreathPatternId, 'off'>,
  { label: string; phases: Array<{ label: string; sec: number }> }
> = {
  box: {
    label: 'Box 4-4-4-4',
    phases: [
      { label: 'Inhale', sec: 4 },
      { label: 'Hold', sec: 4 },
      { label: 'Exhale', sec: 4 },
      { label: 'Hold', sec: 4 },
    ],
  },
  '478': {
    label: 'Calm 4-7-8',
    phases: [
      { label: 'Inhale', sec: 4 },
      { label: 'Hold', sec: 7 },
      { label: 'Exhale', sec: 8 },
    ],
  },
  coherent: {
    label: 'Coherent 5-5',
    phases: [
      { label: 'Inhale', sec: 5 },
      { label: 'Exhale', sec: 5 },
    ],
  },
};

export const FLOW_PRESETS: FlowPreset[] = [
  {
    id: 'morning-mobility',
    title: 'Morning Wake-Up',
    subtitle: 'Spine, hips & gentle sun flow',
    poses: [
      { name: 'Cat-Cow Flow', seconds: 45, cue: 'Sync inhale with arch, exhale with round' },
      { name: 'Downward Facing Dog', seconds: 45, cue: 'Lengthen spine, pedal heels slowly' },
      { name: 'Low Lunge', seconds: 60, cue: 'Lift sternum, soften hips', bilateral: true },
      { name: 'Warrior II', seconds: 60, cue: 'Steady gaze over front fingertips', bilateral: true },
      { name: 'Garland Deep Squat', seconds: 45, cue: 'Chest tall, pry knees gently open' },
      { name: 'Child’s Pose', seconds: 45, cue: 'Breathe wide into lower ribs' },
    ],
  },
  {
    id: 'post-workout',
    title: 'Post-Workout Decompress',
    subtitle: 'Down-regulate after training',
    poses: [
      { name: 'Dead Hang', seconds: 30, cue: 'Relax shoulders and decompress spine' },
      { name: 'Standing Forward Fold', seconds: 45, cue: 'Soft knees, heavy crown' },
      { name: 'Pigeon Pose', seconds: 90, cue: 'Square hips, soften jaw', bilateral: true },
      { name: 'Supine Spinal Twist', seconds: 60, cue: 'Shoulders grounded flat', bilateral: true },
      { name: 'Savasana', seconds: 60, cue: 'Slow 4s inhale, 6s exhale' },
    ],
  },
  {
    id: 'hip-shoulder-reset',
    title: 'Desk & Spine Reset',
    subtitle: 'Counter sitting & tight shoulders',
    poses: [
      { name: '90/90 Hip Switch', seconds: 60, cue: 'Tall pelvis, slow rotation', bilateral: true },
      { name: 'Puppy Pose', seconds: 50, cue: 'Melt sternum toward floor' },
      { name: 'Thread the Needle', seconds: 60, cue: 'Rest temple, breathe into upper back', bilateral: true },
      { name: 'Cobra Pose', seconds: 40, cue: 'Draw shoulders away from ears' },
      { name: 'Seated Forward Fold', seconds: 50, cue: 'Hinge cleanly from pelvis' },
    ],
  },
  {
    id: 'deep-hips',
    title: 'Deep Hip Openers',
    subtitle: 'External rotation & release',
    poses: [
      { name: 'Butterfly Pose', seconds: 60, cue: 'Tall spine, knees soften outward' },
      { name: 'Lizard Pose', seconds: 80, cue: 'Lower elbows gently if comfortable', bilateral: true },
      { name: 'Frog Pose', seconds: 60, cue: 'Align hips with inner knees' },
      { name: 'Pigeon Pose', seconds: 100, cue: 'Breathe softly into outer hip', bilateral: true },
      { name: 'Happy Baby', seconds: 60, cue: 'Keep sacrum heavy on mat' },
    ],
  },
  {
    id: 'heart-openers',
    title: 'Backbend & Heart Open',
    subtitle: 'Energizing thoracic opening',
    poses: [
      { name: 'Sphinx Pose', seconds: 60, cue: 'Elbows under shoulders, pull heart forward' },
      { name: 'Locust Pose', seconds: 35, cue: 'Lift chest & legs with back strength' },
      { name: 'Camel Pose', seconds: 40, cue: 'Keep hips pressed above knees' },
      { name: 'Bridge Pose', seconds: 45, cue: 'Drive heels evenly, broaden collarbones' },
      { name: 'Wheel Pose', seconds: 30, cue: 'Press through palms & legs, soft neck' },
      { name: 'Child’s Pose', seconds: 60, cue: 'Counter-pose in calm stillness' },
    ],
  },
  {
    id: 'balance-core',
    title: 'Balance & Core Heat',
    subtitle: 'Standing strength & focus',
    poses: [
      { name: 'Chair Pose', seconds: 45, cue: 'Weight in heels, ribs tucked' },
      { name: 'Tree Pose', seconds: 60, cue: 'Steady drishti gaze ahead', bilateral: true },
      { name: 'Warrior III', seconds: 60, cue: 'Square hips parallel to mat', bilateral: true },
      { name: 'Half Moon', seconds: 60, cue: 'Open chest & hips sideways', bilateral: true },
      { name: 'Boat Pose', seconds: 45, cue: 'Tall sternum, steady breath' },
      { name: 'Savasana', seconds: 45, cue: 'Settle heartbeat down' },
    ],
  },
  {
    id: 'bedtime-restorative',
    title: 'Bedtime Restorative',
    subtitle: 'Long gentle holds before sleep',
    poses: [
      { name: 'Reclined Butterfly', seconds: 120, cue: 'Soften belly & jaw completely' },
      { name: 'Supported Fish Pose', seconds: 90, cue: 'Open chest gently over bolster' },
      { name: 'Supine Spinal Twist', seconds: 90, cue: 'Long quiet exhales', bilateral: true },
      { name: 'Legs-Up-the-Wall', seconds: 150, cue: 'Total release into the floor' },
      { name: 'Savasana', seconds: 120, cue: 'Drift naturally into deep rest' },
    ],
  },
  {
    id: 'pranayama-reset',
    title: 'Breathwork / Pranayama',
    subtitle: 'Calm nervous system reset',
    poses: [
      { name: 'Diaphragmatic Breath', seconds: 90, cue: '360° ribcage expansion' },
      { name: 'Box Breathing', seconds: 120, cue: '4s inhale · 4s hold · 4s exhale · 4s hold' },
      { name: '4-7-8 Calming Breath', seconds: 120, cue: 'Long slow audible exhale' },
      { name: 'Alternate Nostril Breath', seconds: 90, cue: 'Balance left and right channels' },
      { name: 'Savasana', seconds: 60, cue: 'Sit or lie in quiet observation' },
    ],
  },
];

let sharedYogaAudioCtx: AudioContext | null = null;

export function getYogaAudioCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedYogaAudioCtx || sharedYogaAudioCtx.state === 'closed') {
      sharedYogaAudioCtx = new AudioCtx();
    }
    return sharedYogaAudioCtx;
  } catch {
    return null;
  }
}

export function playSoftBell(kind: 'step' | 'half' | 'final' = 'step') {
  try {
    const ctx = getYogaAudioCtx();
    if (!ctx) return;
    void ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const freq = kind === 'final' ? 528 : kind === 'half' ? 440 : 396;
    const dur = kind === 'final' ? 0.95 : kind === 'half' ? 0.35 : 0.5;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (kind === 'final') {
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.25);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur - 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  } catch {
    // ignore blocked audio
  }
  try {
    navigator.vibrate?.(kind === 'final' ? [140, 70, 140] : kind === 'half' ? [60, 40, 60] : [85]);
  } catch {
    // ignore
  }
}

export function startAmbientSound(ctx: AudioContext, mode: Exclude<AmbientMode, 'off'>) {
  const sampleRate = ctx.sampleRate;
  const buf = ctx.createBuffer(1, sampleRate * 2, sampleRate);
  const data = buf.getChannelData(0);
  if (mode === 'brown') {
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.0;
    }
  } else {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < data.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.95 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.08) * 1.4;
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buf;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mode === 'brown' ? 400 : 1150;
  const gain = ctx.createGain();
  gain.gain.value = 0.07;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  return source;
}

export function readCustomFlows(): FlowPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_FLOWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (f): f is FlowPreset =>
          Boolean(f) &&
          typeof f.id === 'string' &&
          typeof f.title === 'string' &&
          Array.isArray(f.poses) &&
          f.poses.length > 0
      )
      .map((f) => ({
        ...f,
        title: f.title.trim().slice(0, 60),
        poses: f.poses
          .filter(
            (p) =>
              Boolean(p) &&
              typeof p.name === 'string' &&
              p.name.trim().length > 0 &&
              typeof p.seconds === 'number' &&
              Number.isFinite(p.seconds) &&
              p.seconds >= 10 &&
              p.seconds <= 600
          )
          .slice(0, 40)
          .map((p) => ({
            name: p.name.trim().slice(0, 80),
            seconds: Math.round(p.seconds),
            cue: typeof p.cue === 'string' ? p.cue.slice(0, 200) : '',
            bilateral: Boolean(p.bilateral),
          })),
      }))
      .filter((f) => f.poses.length > 0);
  } catch {
    return [];
  }
}

export function saveCustomFlows(list: FlowPreset[]) {
  try {
    localStorage.setItem(CUSTOM_FLOWS_KEY, JSON.stringify(list.slice(0, 10)));
  } catch {
    // ignore quota
  }
}

export function makePoses(preset: FlowPreset): FlowPose[] {
  return preset.poses.map((p, idx) => ({
    id: `${preset.id}-${idx}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: p.name,
    seconds: p.seconds,
    cue: p.cue,
    bilateral: p.bilateral,
  }));
}
