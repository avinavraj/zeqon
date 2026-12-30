import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getFixedFocusXp } from '../../../../shared/constants';
import { toDateKey, toMonthKey } from '../../../../shared/dateUtils';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { subscribeQuickAction } from '../../lib/quickActions';

type AmbientMode = 'off' | 'brown' | 'rain';
type FocusMode = 'pomodoro' | 'deep' | 'custom';

const YT_STORAGE_KEY = 'zeqon_focus_youtube_v1';
const YT_PRESETS_KEY = 'zeqon_focus_yt_presets_v1';

interface SavedYtPreset {
  id: string;
  label: string;
  url: string;
}

function readYtPresets(): SavedYtPreset[] {
  try {
    const raw = localStorage.getItem(YT_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed.filter(
          (p) =>
            p &&
            typeof p.id === 'string' &&
            typeof p.label === 'string' &&
            typeof p.url === 'string'
        ) as SavedYtPreset[])
      : [];
  } catch {
    return [];
  }
}

function writeYtPresets(list: SavedYtPreset[]) {
  try {
    localStorage.setItem(YT_PRESETS_KEY, JSON.stringify(list.slice(0, 4)));
  } catch {
    // ignore quota
  }
}

interface ParsedYouTube {
  embedUrl: string;
  label: string;
}

/**
 * Safely parse YouTube / YouTube Music song, short, or playlist URLs into a
 * privacy-enhanced youtube-nocookie embed URL. Rejects arbitrary origins.
 */
function parseYouTubeUrl(raw: string): ParsedYouTube | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const listId = url.searchParams.get('list');
  const safeList = listId && /^[A-Za-z0-9_-]{8,80}$/.test(listId) ? listId : null;

  let videoId: string | null = null;
  if (host === 'youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0] ?? '';
    if (/^[A-Za-z0-9_-]{11}$/.test(seg)) videoId = seg;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const v = url.searchParams.get('v');
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
      videoId = v;
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') &&
        /^[A-Za-z0-9_-]{11}$/.test(parts[1])
      ) {
        videoId = parts[1];
      }
    }
  } else {
    return null;
  }

  if (videoId && safeList) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?list=${safeList}&rel=0&modestbranding=1`,
      label: 'YouTube Track + Playlist',
    };
  }
  if (videoId) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
      label: 'YouTube Track',
    };
  }
  if (safeList) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${safeList}&rel=0&modestbranding=1`,
      label: 'YouTube Playlist',
    };
  }
  return null;
}

function startAmbientAudio(
  ctx: AudioContext,
  mode: AmbientMode,
  volume: number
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
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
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
  gain.gain.value = Math.max(0, Math.min(0.25, volume * 0.16));

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  return { gain, source };
}

let sharedFocusAudioCtx: AudioContext | null = null;

function getFocusAudioCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedFocusAudioCtx || sharedFocusAudioCtx.state === 'closed') {
      sharedFocusAudioCtx = new AudioCtx();
    }
    return sharedFocusAudioCtx;
  } catch {
    return null;
  }
}

function playCompleteChime(sessionTitle: string) {
  try {
    const ctx = getFocusAudioCtx();
    if (ctx) {
      void ctx.resume().catch(() => {});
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
    }
  } catch {
    // ignore audio block
  }
  try {
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      new Notification('Focus Session Complete', {
        body: sessionTitle || 'Nice work — take a short break.',
      });
    }
  } catch {
    // ignore notification errors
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
  const [customInput, setCustomInput] = useState('45');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [title, setTitle] = useState('Deep Work Block');
  const [linkKey, setLinkKey] = useState(''); // 'todo:<id>' | 'habit:<id>' | ''
  const [markComplete, setMarkComplete] = useState(true);
  const [ambient, setAmbient] = useState<AmbientMode>('off');
  const [ambientVolume, setAmbientVolume] = useState(0.5);
  const [autoBreakMin, setAutoBreakMin] = useState<0 | 5 | 15>(0);
  const [bellEveryMin, setBellEveryMin] = useState<0 | 5 | 10 | 15>(0);
  const [onBreak, setOnBreak] = useState(false);
  const [ytPresets, setYtPresets] = useState<SavedYtPreset[]>(() =>
    readYtPresets()
  );
  const [renamingPresetId, setRenamingPresetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [ytInput, setYtInput] = useState<string>(() => {
    try {
      return localStorage.getItem(YT_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [ytExpanded, setYtExpanded] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [activeYt, setActiveYt] = useState<ParsedYouTube | null>(() => {
    try {
      const saved = localStorage.getItem(YT_STORAGE_KEY);
      return saved ? parseYouTubeUrl(saved) : null;
    } catch {
      return null;
    }
  });

  const ambientNodeRef = useRef<{
    gain: GainNode;
    source: AudioBufferSourceNode;
  } | null>(null);
  const endAtRef = useRef<number | null>(null);
  const completedSignalRef = useRef(false);
  const lastBellMarkRef = useRef<number>(0);
  const originalTitleRef = useRef<string | null>(null);
  const titleRef = useRef(title);
  titleRef.current = title;
  const pillarListRef = useRef(pillarList);
  pillarListRef.current = pillarList;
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

  const todayFocusMin = useMemo(() => {
    const today = toDateKey();
    return (state.focusSessions ?? [])
      .filter((s) => s.dateKey === today)
      .reduce((sum, s) => sum + (s.durationMin || 0), 0);
  }, [state.focusSessions]);

  const finishSession = useCallback(() => {
    if (completedSignalRef.current) return;
    completedSignalRef.current = true;
    endAtRef.current = null;

    if (onBreak) {
      setOnBreak(false);
      setRunning(false);
      lastBellMarkRef.current = 0;
      setSecondsLeft(durationMin * 60);
      playCompleteChime('Break complete — ready for next block.');
      return;
    }

    setRunning(false);
    lastBellMarkRef.current = 0;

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
    const sessionTitle = (
      titleRef.current.trim() ||
      todo?.title ||
      habit?.title ||
      'Deep Work Block'
    ).slice(0, 140);

    playCompleteChime(sessionTitle);
    recordFocusSession({
      title: sessionTitle,
      mode,
      durationMin,
      linkedTodoId,
      linkedHabitId,
      pillar:
        todo?.pillar || habit?.pillar || pillarListRef.current[0]?.id || 'productivity',
      dateKey: toDateKey(),
      markLinkedComplete:
        markComplete && Boolean(linkedTodoId || linkedHabitId),
    });

    if (autoBreakMin > 0) {
      setOnBreak(true);
      setSecondsLeft(autoBreakMin * 60);
      endAtRef.current = Date.now() + autoBreakMin * 60 * 1000;
      completedSignalRef.current = false;
      setRunning(true);
    } else {
      setSecondsLeft(durationMin * 60);
    }
  }, [
    autoBreakMin,
    durationMin,
    linkKey,
    markComplete,
    mode,
    onBreak,
    recordFocusSession,
  ]);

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
      const ctx = getFocusAudioCtx();
      if (ctx) {
        void ctx.resume();
        cleanup();
        ambientNodeRef.current = startAmbientAudio(ctx, ambient, ambientVolume);
      }
    } catch {
      cleanup();
    }

    return cleanup;
  }, [running, ambient]);

  useEffect(() => {
    const node = ambientNodeRef.current;
    if (node) {
      node.gain.gain.value = Math.max(0, Math.min(0.25, ambientVolume * 0.16));
    }
  }, [ambientVolume]);

  // Wall-clock accurate countdown (no drift in background tabs or screen lock)
  useEffect(() => {
    if (!running) return;
    if (endAtRef.current === null) {
      endAtRef.current = Date.now() + secondsLeft * 1000;
    }
    completedSignalRef.current = false;

    const tick = () => {
      if (endAtRef.current === null) return;
      const left = Math.ceil((endAtRef.current - Date.now()) / 1000);
      if (left <= 0) {
        finishSession();
      } else {
        setSecondsLeft(left);
        if (!onBreak && bellEveryMin > 0) {
          const elapsedSec = durationMin * 60 - left;
          const mark = Math.floor(elapsedSec / (bellEveryMin * 60));
          if (mark >= 1 && mark !== lastBellMarkRef.current && left > 10) {
            lastBellMarkRef.current = mark;
            playCompleteChime(`${mark * bellEveryMin}m elapsed`);
          }
        }
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    const onVis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [running, finishSession, bellEveryMin, durationMin, onBreak]);

  // Listen for Command Palette quick-start focus actions
  useEffect(() => {
    return subscribeQuickAction((action) => {
      if (action.type !== 'focus:start') return;
      const mins = Math.max(1, Math.min(180, Math.round(action.minutes)));
      setOnBreak(false);
      setMode(mins === 25 ? 'pomodoro' : mins === 50 ? 'deep' : 'custom');
      setDurationMin(mins);
      setCustomInput(String(mins));
      if (action.title) setTitle(action.title);
      setSecondsLeft(mins * 60);
      lastBellMarkRef.current = 0;
      completedSignalRef.current = false;
      endAtRef.current = Date.now() + mins * 60 * 1000;
      setRunning(true);
      onOpen();
    });
  }, [onOpen]);

  // Mirror countdown into browser tab title while running
  const formatted = `${String(Math.floor(secondsLeft / 60)).padStart(
    2,
    '0'
  )}:${String(secondsLeft % 60).padStart(2, '0')}`;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (running) {
      if (originalTitleRef.current === null) {
        originalTitleRef.current = document.title;
      }
      document.title = `${formatted} · ${onBreak ? 'Break' : 'Focus'}`;
    } else if (originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
      originalTitleRef.current = null;
    }
    return () => {
      if (originalTitleRef.current !== null && !running) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
    };
  }, [running, formatted, onBreak]);

  useEffect(() => {
    return () => {
      if (originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
    };
  }, []);

  const applyPreset = (nextMode: FocusMode, mins: number) => {
    const clamped = Math.max(1, Math.min(180, Math.round(mins)));
    endAtRef.current = null;
    lastBellMarkRef.current = 0;
    setOnBreak(false);
    setRunning(false);
    setMode(nextMode);
    setDurationMin(clamped);
    setSecondsLeft(clamped * 60);
    if (nextMode === 'custom') setCustomInput(String(clamped));
  };

  const handleToggleRun = () => {
    if (running) {
      // Freeze exact remaining time on pause
      if (endAtRef.current !== null) {
        const left = Math.max(
          1,
          Math.ceil((endAtRef.current - Date.now()) / 1000)
        );
        setSecondsLeft(left);
      }
      endAtRef.current = null;
      setRunning(false);
    } else {
      completedSignalRef.current = false;
      endAtRef.current = Date.now() + secondsLeft * 1000;
      setRunning(true);
    }
  };

  const handleReset = () => {
    endAtRef.current = null;
    lastBellMarkRef.current = 0;
    completedSignalRef.current = false;
    setOnBreak(false);
    setRunning(false);
    setSecondsLeft(durationMin * 60);
  };

  const handleLoadYouTube = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = ytInput.trim();
    if (!trimmed) {
      setActiveYt(null);
      setYtError(null);
      try {
        localStorage.removeItem(YT_STORAGE_KEY);
      } catch {
        // ignore
      }
      return;
    }
    const parsed = parseYouTubeUrl(trimmed);
    if (!parsed) {
      setYtError('Paste a valid YouTube song, short, or playlist URL.');
      return;
    }
    setYtError(null);
    setActiveYt(parsed);
    setYtExpanded(true);
    try {
      localStorage.setItem(YT_STORAGE_KEY, trimmed);
    } catch {
      // ignore
    }
  };

  const handleClearYouTube = () => {
    setYtInput('');
    setActiveYt(null);
    setYtError(null);
    setYtExpanded(false);
    try {
      localStorage.removeItem(YT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleSaveYtPreset = () => {
    const trimmed = ytInput.trim();
    if (!trimmed || !parseYouTubeUrl(trimmed)) return;
    if (ytPresets.some((p) => p.url === trimmed)) return;
    const label = `Track ${ytPresets.length + 1}`;
    const next = [
      ...ytPresets,
      { id: `yt-${Date.now()}`, label, url: trimmed },
    ].slice(-4);
    setYtPresets(next);
    writeYtPresets(next);
  };

  const handleApplyYtPreset = (preset: SavedYtPreset) => {
    const parsed = parseYouTubeUrl(preset.url);
    if (!parsed) return;
    setYtInput(preset.url);
    setYtError(null);
    setActiveYt(parsed);
    setYtExpanded(true);
    try {
      localStorage.setItem(YT_STORAGE_KEY, preset.url);
    } catch {
      // ignore
    }
  };

  const handleDeleteYtPreset = (id: string) => {
    const next = ytPresets.filter((p) => p.id !== id);
    setYtPresets(next);
    writeYtPresets(next);
  };

  const handleCommitRename = (id: string) => {
    const clean = renameDraft.trim().slice(0, 24);
    if (clean) {
      const next = ytPresets.map((p) =>
        p.id === id ? { ...p, label: clean } : p
      );
      setYtPresets(next);
      writeYtPresets(next);
    }
    setRenamingPresetId(null);
    setRenameDraft('');
  };

  const handleMinimize = () => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onClose();
  };

  const xpPreview = getFixedFocusXp(durationMin);

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={onOpen}
          className={`fixed bottom-4 left-4 lg:left-[268px] z-40 px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors border ${
            running
              ? 'bg-zeqon-accent/15 border-zeqon-accent/40 text-zeqon-accent backdrop-blur-md'
              : 'bg-zeqon-base/90 border-black/[0.1] dark:border-white/[0.1] text-zeqon-ink hover:text-zeqon-accent backdrop-blur-md'
          }`}
          title="Open Focus / Deep Work Timer"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              running ? 'bg-zeqon-accent' : 'bg-zeqon-subtle'
            }`}
          />
          <span className="tabular-nums">
            {running ? `${onBreak ? 'Break ' : ''}${formatted}` : 'Focus'}
          </span>
          {activeYt && (
            <span className="text-[10px] opacity-75" aria-label="YouTube loaded">
              ♪
            </span>
          )}
        </button>
      )}

      <div
        ref={(el) => {
          if (el) el.toggleAttribute('inert', !open);
        }}
        aria-hidden={!open}
        className={
          open
            ? 'fixed bottom-4 left-3 right-3 sm:right-auto sm:left-5 lg:left-[268px] z-40 sm:w-[348px] max-h-[85dvh] overflow-y-auto overscroll-contain bg-zeqon-base/95 backdrop-blur-md border border-black/[0.1] dark:border-white/[0.1] rounded-2xl p-4 space-y-3 animate-enter shadow-2xl'
            : 'fixed -bottom-[9999px] -left-[9999px] w-[320px] opacity-0 pointer-events-none'
        }
      >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GlossIcon name="sparkles" size={14} className="text-zeqon-accent" />
          <span className="text-xs font-semibold text-zeqon-ink">
            {onBreak ? 'Break Timer' : 'Focus Timer'}
          </span>
          <span className="text-[10px] font-semibold text-zeqon-accent tabular-nums">
            +{xpPreview} XP
          </span>
          {todayFocusMin > 0 && (
            <span className="text-[10px] text-zeqon-subtle tabular-nums">
              · {todayFocusMin}m today
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleMinimize}
          className="w-7 h-7 rounded-lg flex items-center justify-center text-zeqon-subtle hover:text-zeqon-ink"
          aria-label="Minimize focus timer"
        >
          <GlossIcon name="close" size={13} />
        </button>
      </div>

      {/* Mode presets + Custom */}
      <div className="neu-inset rounded-xl p-1 grid grid-cols-3 gap-1">
        {(
          [
            { id: 'pomodoro', label: '25m', mins: 25 },
            { id: 'deep', label: '50m', mins: 50 },
            {
              id: 'custom',
              label: mode === 'custom' ? `${durationMin}m` : 'Custom',
              mins: Math.max(1, Math.min(180, Number(customInput) || 45)),
            },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={running}
            onClick={() => applyPreset(p.id, p.mins)}
            className={`py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-50 ${
              mode === p.id
                ? 'neu-card text-zeqon-accent'
                : 'text-zeqon-muted hover:text-zeqon-ink'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {mode === 'custom' && !running && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('custom', durationMin - 5)}
            className="min-h-[32px] px-2.5 rounded-lg neu-btn text-[11px] font-semibold text-zeqon-muted tabular-nums"
          >
            −5m
          </button>
          <input
            id="focus-custom-minutes"
            name="focusCustomMinutes"
            type="number"
            inputMode="numeric"
            min={1}
            max={180}
            aria-label="Custom focus minutes"
            value={customInput}
            onChange={(e) => {
              setCustomInput(e.target.value);
              const val = Math.round(Number(e.target.value));
              if (Number.isFinite(val) && val >= 1 && val <= 180) {
                setDurationMin(val);
                setSecondsLeft(val * 60);
              }
            }}
            className="flex-1 min-h-[32px] neu-inset rounded-lg px-2.5 text-xs font-semibold text-center text-zeqon-ink outline-none tabular-nums"
          />
          <span className="text-[10.5px] text-zeqon-subtle">min</span>
          <button
            type="button"
            onClick={() => applyPreset('custom', durationMin + 5)}
            className="min-h-[32px] px-2.5 rounded-lg neu-btn text-[11px] font-semibold text-zeqon-muted tabular-nums"
          >
            +5m
          </button>
        </div>
      )}

      {/* Clock Display */}
      <div className="neu-inset rounded-2xl py-3.5 text-center">
        <div className="text-4xl font-semibold tracking-tight tabular-nums text-zeqon-ink">
          {formatted}
        </div>
        <p className="text-[10.5px] text-zeqon-subtle mt-0.5 truncate px-3">
          {onBreak ? 'Rest your eyes & hydrate' : title || 'Deep Work Block'}
        </p>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleToggleRun}
          className="flex-1 min-h-[38px] neu-action rounded-xl text-xs font-semibold"
        >
          {running
            ? 'Pause'
            : secondsLeft < durationMin * 60
              ? 'Resume'
              : 'Start Focus'}
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="min-h-[38px] neu-btn px-3.5 rounded-xl text-xs font-semibold text-zeqon-muted"
        >
          Reset
        </button>
      </div>

      {/* Title & Link */}
      <div className="space-y-2">
        <input
          id="focus-session-title"
          name="focusSessionTitle"
          type="text"
          maxLength={120}
          aria-label="Focus session title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What are you focusing on?"
          className="w-full neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none"
        />
        <select
          id="focus-linked-item"
          name="focusLinkedItem"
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
          <label
            htmlFor="focus-auto-complete"
            className="flex items-center gap-2 text-[11px] text-zeqon-muted cursor-pointer"
          >
            <input
              id="focus-auto-complete"
              name="focusAutoComplete"
              type="checkbox"
              checked={markComplete}
              onChange={(e) => setMarkComplete(e.target.checked)}
              className="accent-teal-400"
            />
            Auto-complete linked item when finished
          </label>
        )}
      </div>

      {/* Ambient Sound & Auto-Break */}
      <div className="space-y-2">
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

        {ambient !== 'off' && (
          <div className="flex items-center gap-2 text-[10px] text-zeqon-subtle">
            <label htmlFor="focus-ambient-volume" className="w-12">
              Vol {Math.round(ambientVolume * 100)}%
            </label>
            <input
              id="focus-ambient-volume"
              name="focusAmbientVolume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={ambientVolume}
              onChange={(e) => setAmbientVolume(Number(e.target.value))}
              className="flex-1 accent-teal-400 h-1"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zeqon-subtle font-semibold">Auto-Break</span>
          <div className="flex gap-1">
            {([0, 5, 15] as const).map((bm) => (
              <button
                key={bm}
                type="button"
                onClick={() => setAutoBreakMin(bm)}
                className={`px-2 py-0.5 rounded-lg font-semibold tabular-nums ${
                  autoBreakMin === bm
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-subtle hover:text-zeqon-ink'
                }`}
              >
                {bm === 0 ? 'Off' : `${bm}m`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zeqon-subtle font-semibold">Interval Bell</span>
          <div className="flex gap-1">
            {([0, 5, 10, 15] as const).map((bm) => (
              <button
                key={bm}
                type="button"
                onClick={() => setBellEveryMin(bm)}
                className={`px-2 py-0.5 rounded-lg font-semibold tabular-nums ${
                  bellEveryMin === bm
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-subtle hover:text-zeqon-ink'
                }`}
              >
                {bm === 0 ? 'Off' : `${bm}m`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* YouTube Song / Playlist Player */}
      <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            YouTube Audio
          </span>
          {activeYt && (
            <div className="flex items-center gap-2">
              {ytPresets.length < 4 &&
                !ytPresets.some((p) => p.url === ytInput.trim()) && (
                  <button
                    type="button"
                    onClick={handleSaveYtPreset}
                    className="text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-ink"
                  >
                    Save
                  </button>
                )}
              <button
                type="button"
                onClick={() => setYtExpanded((v) => !v)}
                className="text-[10.5px] font-semibold text-zeqon-accent"
              >
                {ytExpanded ? 'Hide' : 'Show'}
              </button>
              <button
                type="button"
                onClick={handleClearYouTube}
                className="text-[10.5px] font-semibold text-zeqon-subtle hover:text-zeqon-warm"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {ytPresets.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {ytPresets.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-1 rounded-lg neu-inset px-2 py-0.5 text-[10px]"
              >
                {renamingPresetId === p.id ? (
                  <input
                    id={`focus-yt-rename-${p.id}`}
                    name={`focusYtRename-${p.id}`}
                    type="text"
                    maxLength={24}
                    aria-label="Rename YouTube preset"
                    value={renameDraft}
                    autoFocus
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => handleCommitRename(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCommitRename(p.id);
                      if (e.key === 'Escape') setRenamingPresetId(null);
                    }}
                    className="w-24 bg-transparent text-zeqon-ink outline-none"
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApplyYtPreset(p)}
                      className="font-semibold text-zeqon-ink hover:text-zeqon-accent"
                    >
                      {p.label}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingPresetId(p.id);
                        setRenameDraft(p.label);
                      }}
                      title="Rename preset"
                      aria-label={`Rename ${p.label}`}
                      className="text-zeqon-subtle hover:text-zeqon-ink"
                    >
                      ✎
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteYtPreset(p.id)}
                  aria-label={`Remove ${p.label}`}
                  className="text-zeqon-subtle hover:text-zeqon-warm"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleLoadYouTube} className="flex items-center gap-1.5">
          <input
            id="focus-youtube-url"
            name="focusYouTubeUrl"
            type="text"
            aria-label="YouTube song or playlist URL"
            value={ytInput}
            onChange={(e) => {
              setYtInput(e.target.value);
              if (ytError) setYtError(null);
            }}
            placeholder="Paste YouTube song or playlist link..."
            className="flex-1 min-w-0 neu-inset rounded-xl px-2.5 py-1.5 text-[11px] text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
          />
          <button
            type="submit"
            className="min-h-[30px] px-2.5 rounded-xl neu-btn text-[10.5px] font-semibold text-zeqon-ink flex-shrink-0"
          >
            Load
          </button>
        </form>

        {ytError && (
          <p className="text-[10.5px] text-zeqon-warm">{ytError}</p>
        )}

        {activeYt && (
          <div
            className={
              ytExpanded
                ? 'rounded-xl overflow-hidden border border-black/[0.08] dark:border-white/[0.08] bg-black aspect-video'
                : 'h-0 overflow-hidden opacity-0 pointer-events-none'
            }
          >
            <iframe
              src={activeYt.embedUrl}
              title={activeYt.label}
              className="w-full h-full"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}
      </div>
    </div>
    </>
  );
};
