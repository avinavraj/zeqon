import React, { useEffect, useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';

const PRESETS = [30, 60, 90, 120] as const;

function playRestChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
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
}

export const RestTimerBar: React.FC<{
  autoStartSignal?: number;
  autoStartEnabled?: boolean;
  onToggleAutoStart?: () => void;
}> = ({ autoStartSignal = 0, autoStartEnabled = false, onToggleAutoStart }) => {
  const [durationSec, setDurationSec] = useState<number>(60);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (autoStartSignal > 0 && autoStartEnabled) {
      setRemainingSec(durationSec);
      setRunning(true);
    }
  }, [autoStartSignal, autoStartEnabled, durationSec]);

  useEffect(() => {
    if (!running || remainingSec <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playRestChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, remainingSec]);

  const startPreset = (sec: number) => {
    setDurationSec(sec);
    setRemainingSec(sec);
    setRunning(true);
  };

  const togglePause = () => {
    if (remainingSec === 0) {
      setRemainingSec(durationSec);
      setRunning(true);
      return;
    }
    setRunning((prev) => !prev);
  };

  const reset = () => {
    setRunning(false);
    setRemainingSec(0);
  };

  const isActive = remainingSec > 0;
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const formatted = `${mins}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="neu-inset rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <GlossIcon
          name="stopwatch"
          size={14}
          className={isActive ? 'text-zeqon-accent' : 'text-zeqon-muted'}
        />
        <span className="text-[11px] font-semibold text-zeqon-ink tabular-nums">
          {isActive ? formatted : 'Rest Timer'}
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
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {PRESETS.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => startPreset(sec)}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold tabular-nums transition-colors ${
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
              onClick={togglePause}
              className="neu-btn px-2 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-ink"
            >
              {running ? 'Pause' : 'Resume'}
            </button>
            <button
              type="button"
              onClick={reset}
              className="px-2 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-subtle hover:text-zeqon-warm"
            >
              Reset
            </button>
          </>
        )}
      </div>
    </div>
  );
};
