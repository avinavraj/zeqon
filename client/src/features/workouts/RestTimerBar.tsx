import React, { useEffect, useRef, useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';

const PRESETS = [30, 60, 90, 120] as const;

let sharedRestAudioCtx: AudioContext | null = null;

function playRestChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedRestAudioCtx || sharedRestAudioCtx.state === 'closed') {
      sharedRestAudioCtx = new AudioCtx();
    }
    const ctx = sharedRestAudioCtx;
    ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore blocked audio
  }
  try {
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    // ignore unsupported vibrate
  }
  try {
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      new Notification('Rest Complete', {
        body: 'Time to start your next set.',
        silent: false,
      });
    }
  } catch {
    // ignore notification errors
  }
}

export const RestTimerBar: React.FC<{
  autoStartSignal?: number;
  autoStartEnabled?: boolean;
  onToggleAutoStart?: () => void;
  supersetHint?: string | null;
  autoStartDurationSec?: number | null;
}> = ({
  autoStartSignal = 0,
  autoStartEnabled = false,
  onToggleAutoStart,
  supersetHint = null,
  autoStartDurationSec = null,
}) => {
  const [durationSec, setDurationSec] = useState<number>(60);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [running, setRunning] = useState(false);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const endAtRef = useRef<number | null>(null);
  const lastSignalRef = useRef<number>(autoStartSignal);

  const beginCountdown = (sec: number) => {
    const safeSec = Math.max(1, Math.round(sec));
    endAtRef.current = Date.now() + safeSec * 1000;
    setRemainingSec(safeSec);
    setRunning(true);
  };

  useEffect(() => {
    if (autoStartSignal === lastSignalRef.current) return;
    lastSignalRef.current = autoStartSignal;
    if (autoStartSignal > 0 && autoStartEnabled) {
      const target =
        autoStartDurationSec && autoStartDurationSec > 0
          ? autoStartDurationSec
          : durationSec;
      beginCountdown(target);
    }
  }, [autoStartSignal, autoStartEnabled, durationSec, autoStartDurationSec]);

  useEffect(() => {
    if (!running || endAtRef.current === null) return;
    const tick = () => {
      if (endAtRef.current === null) return;
      const left = Math.ceil((endAtRef.current - Date.now()) / 1000);
      if (left <= 0) {
        endAtRef.current = null;
        setRunning(false);
        setRemainingSec(0);
        playRestChime();
      } else {
        setRemainingSec(left);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    const onVis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [running]);

  const startPreset = (sec: number) => {
    setDurationSec(sec);
    beginCountdown(sec);
  };

  const adjustRemaining = (delta: number) => {
    const next = Math.max(5, Math.min(600, remainingSec + delta));
    setRemainingSec(next);
    if (running) {
      endAtRef.current = Date.now() + next * 1000;
    }
  };

  const togglePause = () => {
    if (remainingSec === 0) {
      beginCountdown(durationSec);
      return;
    }
    if (running) {
      endAtRef.current = null;
      setRunning(false);
    } else {
      endAtRef.current = Date.now() + remainingSec * 1000;
      setRunning(true);
    }
  };

  const reset = () => {
    endAtRef.current = null;
    setRunning(false);
    setRemainingSec(0);
  };

  const enableNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifPermission(res);
    } catch {
      // ignore
    }
  };

  const isActive = remainingSec > 0;
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const formatted = `${mins}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="neu-inset rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <GlossIcon
          name="stopwatch"
          size={14}
          className={isActive ? 'text-zeqon-accent' : 'text-zeqon-muted'}
        />
        <span className="text-[11px] font-semibold text-zeqon-ink tabular-nums">
          {isActive ? formatted : supersetHint || 'Rest Timer'}
        </span>
        {onToggleAutoStart && (
          <button
            type="button"
            onClick={onToggleAutoStart}
            title="Auto-start rest timer when checking off a set"
            className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold transition-colors ${
              autoStartEnabled
                ? 'bg-zeqon-accent/15 text-zeqon-accent'
                : 'text-zeqon-subtle hover:text-zeqon-ink'
            }`}
          >
            Auto {autoStartEnabled ? 'ON' : 'OFF'}
          </button>
        )}
        {notifPermission === 'default' && (
          <button
            type="button"
            onClick={() => void enableNotifications()}
            title="Enable background rest alerts when switching apps"
            className="px-1.5 py-0.5 rounded-md text-[9.5px] font-medium text-zeqon-subtle hover:text-zeqon-ink"
          >
            Alerts
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {isActive && (
          <button
            type="button"
            onClick={() => adjustRemaining(-15)}
            className="min-h-[32px] px-2 rounded-lg text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-ink tabular-nums"
          >
            −15
          </button>
        )}
        {PRESETS.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => startPreset(sec)}
            className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold tabular-nums transition-colors ${
              isActive && durationSec === sec
                ? 'neu-card text-zeqon-accent'
                : durationSec === sec
                  ? 'text-zeqon-ink underline decoration-zeqon-accent/60 underline-offset-4'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
            }`}
          >
            {sec}s
          </button>
        ))}

        {isActive && (
          <>
            <button
              type="button"
              onClick={() => adjustRemaining(15)}
              className="min-h-[32px] px-2 rounded-lg text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-ink tabular-nums"
            >
              +15
            </button>
            <button
              type="button"
              onClick={togglePause}
              className="min-h-[32px] neu-btn px-2.5 rounded-lg text-[11px] font-semibold text-zeqon-ink"
            >
              {running ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={reset}
              className="min-h-[32px] px-2 rounded-lg text-[11px] font-semibold text-zeqon-subtle hover:text-zeqon-warm"
            >
              Reset
            </button>
          </>
        )}
      </div>
    </div>
  );
};
