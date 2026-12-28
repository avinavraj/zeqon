import React, { useEffect, useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';

const PRESETS = [30, 60, 90, 120] as const;

export const RestTimerBar: React.FC = () => {
  const [durationSec, setDurationSec] = useState<number>(60);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running || remainingSec <= 0) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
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
