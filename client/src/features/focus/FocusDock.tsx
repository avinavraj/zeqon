import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getFixedFocusXp } from '../../../../shared/constants';
import { toDateKey, toMonthKey } from '../../../../shared/dateUtils';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';

type AmbientMode = 'off' | 'brown' | 'rain';
type FocusMode = 'pomodoro' | 'deep' | 'custom';

function startAmbientAudio(
  ctx: AudioContext,
  mode: AmbientMode
): { gain: GainNode; source: AudioBufferSourceNode } | null {
  if (mode === 'off') return null;
  const sampleRate = ctx.sampleRate;
  const bufferSize = sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
  const data = buffer.getChannelData(0);

  if (mode === 'brown') {
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.0;
    }
  } else {
    // Filtered pink-ish noise for soft rain
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 1.4;
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mode === 'brown' ? 420 : 1200;

  const gain = ctx.createGain();
  gain.gain.value = 0.08;

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  return { gain, source };
}

function playCompleteChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // ignore audio block
  }
}

export const FocusDock: React.FC<{
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
}> = ({ open, onClose, onOpen }) => {
  const { state, pillarList } = useZeqonData();
  const { recordFocusSession } = useZeqonActions();
  const currentMonthKey = toMonthKey();

  const [mode, setMode] = useState<FocusMode>('pomodoro');
  const [durationMin, setDurationMin] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [title, setTitle] = useState('Deep Work Block');
  const [linkKey, setLinkKey] = useState(''); // 'todo:<id>' | 'habit:<id>' | ''
  const [markComplete, setMarkComplete] = useState(true);
  const [ambient, setAmbient] = useState<AmbientMode>('off');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambientNodeRef = useRef<{ gain: GainNode; source: AudioBufferSourceNode } | null>(null);
  const todosRef = useRef(state.todos);
  todosRef.current = state.todos;
  const habitsRef = useRef(state.habits);
  habitsRef.current = state.habits;

  const openTodos = useMemo(
    () => (state.todos ?? []).filter((t) => !t.done).slice(0, 20),
    [state.todos]
  );
  const openHabits = useMemo(
    () =>
      state.habits
        .filter(
          (h) =>
            (h.monthKey || currentMonthKey) === currentMonthKey &&
            !h.completedToday
        )
        .slice(0, 20),
    [state.habits, currentMonthKey]
  );

  // Manage ambient Web Audio playback
  useEffect(() => {
    const cleanup = () => {
      try {
        ambientNodeRef.current?.source.stop();
        ambientNodeRef.current?.source.disconnect();
      } catch {
        // ignore
      }
      ambientNodeRef.current = null;
    };

    if (!running || ambient === 'off') {
      cleanup();
      return;
    }

    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx) {
        void ctx.resume();
        cleanup();
        ambientNodeRef.current = startAmbientAudio(ctx, ambient);
      }
    } catch {
      cleanup();
    }

    return cleanup;
  }, [running, ambient]);

  // Countdown tick
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRunning(false);
          playCompleteChime();
          const linkedTodoId = linkKey.startsWith('todo:')
            ? linkKey.slice(5)
            : undefined;
          const linkedHabitId = linkKey.startsWith('habit:')
            ? linkKey.slice(6)
            : undefined;
          const todo = linkedTodoId
            ? todosRef.current.find((t) => t.id === linkedTodoId)
            : undefined;
          const habit = linkedHabitId
            ? habitsRef.current.find((h) => h.id === linkedHabitId)
            : undefined;
          recordFocusSession({
            title: (title.trim() || todo?.title || habit?.title || 'Deep Work Block').slice(0, 140),
            mode,
            durationMin,
            linkedTodoId,
            linkedHabitId,
            pillar:
              todo?.pillar ||
              habit?.pillar ||
              pillarList[0]?.id ||
              'productivity',
            dateKey: toDateKey(),
            markLinkedComplete: markComplete && Boolean(linkedTodoId || linkedHabitId),
          });
          return durationMin * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    running,
    linkKey,
    markComplete,
    mode,
    durationMin,
    title,
    pillarList,
    recordFocusSession,
  ]);

  const applyPreset = (nextMode: FocusMode, mins: number) => {
    setRunning(false);
    setMode(nextMode);
    setDurationMin(mins);
    setSecondsLeft(mins * 60);
  };

  const formatted = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;
  const xpPreview = getFixedFocusXp(durationMin);

  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={`fixed bottom-5 left-5 lg:left-[268px] z-40 px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-all ${
          running
            ? 'neu-highlight text-white shadow-lg'
            : 'liquid-glass-strong text-zeqon-ink hover:text-zeqon-accent'
        }`}
        title="Open Focus / Deep Work Timer"
      >
        <GlossIcon name="sparkles" size={14} />
        <span className="tabular-nums">{running ? formatted : 'Focus'}</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 left-4 right-4 sm:right-auto sm:left-5 lg:left-[268px] z-40 sm:w-[340px] liquid-glass-strong rounded-2xl p-4 space-y-3 animate-enter">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GlossIcon name="sparkles" size={15} className="text-zeqon-accent" />
          <span className="text-xs font-bold text-zeqon-ink">
            Focus Engine
          </span>
          <span className="text-[10px] font-semibold text-zeqon-accent tabular-nums">
            +{xpPreview} XP
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-zeqon-subtle hover:text-zeqon-ink"
          aria-label="Minimize focus timer"
        >
          <GlossIcon name="close" size={14} />
        </button>
      </div>

      {/* Mode presets */}
      <div className="neu-inset rounded-xl p-1 grid grid-cols-3 gap-1">
        {(
          [
            { id: 'pomodoro', label: '25m', mins: 25 },
            { id: 'deep', label: '50m', mins: 50 },
            { id: 'custom', label: '15m', mins: 15 },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={running}
            onClick={() => applyPreset(p.id, p.mins)}
            className={`py-1 rounded-lg text-[11px] font-semibold disabled:opacity-50 ${
              mode === p.id
                ? 'neu-card text-zeqon-accent'
                : 'text-zeqon-muted'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Clock Display */}
      <div className="neu-inset rounded-2xl py-4 text-center">
        <div className="text-4xl font-bold tracking-tight tabular-nums text-zeqon-ink">
          {formatted}
        </div>
        <p className="text-[10.5px] text-zeqon-subtle mt-1 truncate px-3">
          {title || 'Deep Work Block'}
        </p>
      </div>

      {/* Title & Link */}
      <div className="space-y-2">
        <input
          type="text"
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What are you focusing on?"
          className="w-full neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none"
        />
        <select
          value={linkKey}
          onChange={(e) => {
            const val = e.target.value;
            setLinkKey(val);
            if (val.startsWith('todo:')) {
              const t = openTodos.find((x) => x.id === val.slice(5));
              if (t) setTitle(t.title);
            } else if (val.startsWith('habit:')) {
              const h = openHabits.find((x) => x.id === val.slice(6));
              if (h) setTitle(h.title);
            }
          }}
          aria-label="Link task or habit"
          className="w-full neu-inset rounded-xl px-2.5 py-1.5 text-[11px] text-zeqon-ink outline-none"
        >
          <option value="">Unlinked session</option>
          {openTodos.length > 0 && (
            <optgroup label="Open Tasks">
              {openTodos.map((t) => (
                <option key={t.id} value={`todo:${t.id}`}>
                  {t.title}
                </option>
              ))}
            </optgroup>
          )}
          {openHabits.length > 0 && (
            <optgroup label="Pending Habits">
              {openHabits.map((h) => (
                <option key={h.id} value={`habit:${h.id}`}>
                  {h.title}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {linkKey && (
          <label className="flex items-center gap-2 text-[11px] text-zeqon-muted cursor-pointer">
            <input
              type="checkbox"
              checked={markComplete}
              onChange={(e) => setMarkComplete(e.target.checked)}
              className="accent-teal-400"
            />
            Auto-complete linked item when finished
          </label>
        )}
      </div>

      {/* Ambient Sound */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-zeqon-subtle font-semibold">Ambient</span>
        <div className="flex gap-1">
          {(['off', 'brown', 'rain'] as const).map((am) => (
            <button
              key={am}
              type="button"
              onClick={() => setAmbient(am)}
              className={`px-2 py-0.5 rounded-lg capitalize font-semibold ${
                ambient === am ? 'neu-action' : 'neu-btn text-zeqon-muted'
              }`}
            >
              {am}
            </button>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setRunning((v) => !v)}
          className="flex-1 neu-action py-2 rounded-xl text-xs font-semibold"
        >
          {running ? 'Pause' : secondsLeft < durationMin * 60 ? 'Resume' : 'Start Focus'}
        </button>
        <button
          type="button"
          onClick={() => {
            setRunning(false);
            setSecondsLeft(durationMin * 60);
          }}
          className="neu-btn px-3 py-2 rounded-xl text-xs font-semibold text-zeqon-muted"
        >
          Reset
        </button>
      </div>
    </div>
  );
};
