import React, { useEffect, useRef, useState } from 'react';
import { FIXED_URGE_SURF_XP } from '../../../../shared/constants';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { Habit } from '../../types/zeqon';

const TRIGGER_MOODS = ['stressed', 'bored', 'tired', 'anxious', 'social', 'habitual'];

export const UrgeSurfModal: React.FC<{
  habit: Habit | null;
  onClose: () => void;
  onCompleteSurf: (habitId: string, durationSec: number) => void;
  onLogTrigger: (habitId: string, mood: string, cueNote?: string) => void;
}> = ({ habit, onClose, onCompleteSurf, onLogTrigger }) => {
  const [tab, setTab] = useState<'surf' | 'trigger'>('surf');
  const [durationSec, setDurationSec] = useState(60);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [mood, setMood] = useState('stressed');
  const [cueNote, setCueNote] = useState('');
  const completedRef = useRef(false);
  const endAtRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(Boolean(habit), onClose, dialogRef);

  const habitId = habit?.id ?? null;
  useEffect(() => {
    if (habitId) {
      setDurationSec(60);
      setSecondsLeft(60);
      setRunning(false);
      setFinished(false);
      setTab('surf');
      setCueNote('');
      endAtRef.current = null;
      completedRef.current = false;
    }
  }, [habitId]);

  useEffect(() => {
    if (!running || !habitId) {
      endAtRef.current = null;
      return;
    }
    if (endAtRef.current === null) {
      endAtRef.current = Date.now() + secondsLeft * 1000;
    }
    const tick = () => {
      if (endAtRef.current === null) return;
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
    };
    tick();
    const timer = window.setInterval(tick, 400);
    const onVis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [running, habitId]);

  // Fire completion side effect once outside state updater (StrictMode safe!)
  useEffect(() => {
    if (!running || !habit || secondsLeft !== 0 || completedRef.current) return;
    completedRef.current = true;
    setRunning(false);
    setFinished(true);
    onCompleteSurf(habit.id, durationSec);
  }, [running, habit, secondsLeft, durationSec, onCompleteSurf]);

  if (!habit) return null;

  const progressPct = Math.round(
    ((durationSec - secondsLeft) / Math.max(1, durationSec)) * 100
  );
  const breathCycle = secondsLeft % 8;
  const breathLabel = !running
    ? finished
      ? 'Wave passed. Control kept.'
      : 'Press Start to ride the urge'
    : breathCycle >= 4
      ? 'Inhale slowly...'
      : 'Exhale longer...';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 animate-fade-in"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Loop breaker for ${habit.title}`}
        className="relative z-10 w-full max-w-md liquid-glass-strong rounded-2xl p-5 space-y-4 animate-enter"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-accent">
              Loop Breaker
            </p>
            <h3 className="text-base font-bold text-zeqon-ink">{habit.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg neu-btn text-zeqon-muted"
            aria-label="Close"
          >
            <GlossIcon name="close" size={14} />
          </button>
        </div>

        <div className="neu-inset rounded-xl p-1 grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={() => setTab('surf')}
            className={`py-1.5 rounded-lg text-[11px] font-semibold ${
              tab === 'surf' ? 'neu-card text-zeqon-accent' : 'text-zeqon-muted'
            }`}
          >
            Urge Surf (+{FIXED_URGE_SURF_XP} XP)
          </button>
          <button
            type="button"
            onClick={() => setTab('trigger')}
            className={`py-1.5 rounded-lg text-[11px] font-semibold ${
              tab === 'trigger'
                ? 'neu-card text-zeqon-warm'
                : 'text-zeqon-muted'
            }`}
          >
            Log Trigger
          </button>
        </div>

        {tab === 'surf' ? (
          <div className="space-y-4 text-center py-2">
            <div className="flex justify-center gap-2">
              {[60, 120, 180].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setDurationSec(sec);
                    setSecondsLeft(sec);
                    setFinished(false);
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-semibold disabled:opacity-50 ${
                    durationSec === sec
                      ? 'neu-action'
                      : 'neu-btn text-zeqon-muted'
                  }`}
                >
                  {sec / 60}m
                </button>
              ))}
            </div>

            <div className="relative w-36 h-36 mx-auto rounded-full neu-inset flex flex-col items-center justify-center">
              <div
                className={`absolute inset-2 rounded-full border-2 border-zeqon-accent/40 transition-transform duration-1000 ${
                  running && breathCycle >= 4 ? 'scale-105' : 'scale-95'
                }`}
              />
              <span className="text-3xl font-bold tabular-nums text-zeqon-ink">
                {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </span>
              <span className="text-[10px] font-semibold text-zeqon-subtle mt-1">
                {progressPct}%
              </span>
            </div>

            <p className="text-xs font-medium text-zeqon-muted">{breathLabel}</p>

            <div className="flex items-center justify-center gap-2">
              {!finished ? (
                <button
                  type="button"
                  onClick={() => setRunning((v) => !v)}
                  className="neu-action px-5 py-2 rounded-xl text-xs font-semibold"
                >
                  {running ? 'Pause' : secondsLeft < durationSec ? 'Resume' : 'Start Pause Timer'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="neu-action px-5 py-2 rounded-xl text-xs font-semibold"
                >
                  Done (+{FIXED_URGE_SURF_XP} XP Earned)
                </button>
              )}
              {secondsLeft < durationSec && !finished && (
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setSecondsLeft(durationSec);
                  }}
                  className="neu-btn px-3 py-2 rounded-xl text-xs font-semibold text-zeqon-muted"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onLogTrigger(habit.id, mood, cueNote);
              setCueNote('');
              onClose();
            }}
            className="space-y-3"
          >
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                What sparked the urge?
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TRIGGER_MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMood(m)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize ${
                      mood === m ? 'neu-action' : 'neu-btn text-zeqon-muted'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                Context / Cue (Optional)
              </label>
              <input
                type="text"
                maxLength={180}
                value={cueNote}
                onChange={(e) => setCueNote(e.target.value)}
                placeholder="e.g., After lunch alone at desk with phone nearby"
                className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full neu-action py-2 rounded-xl text-xs font-semibold"
            >
              Log Trigger
            </button>

            {(habit.triggers?.length ?? 0) > 0 && (
              <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5 max-h-28 overflow-y-auto">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-subtle">
                  Recent Triggers ({habit.triggers?.length})
                </p>
                {habit.triggers!.slice(0, 4).map((tr) => (
                  <div
                    key={tr.id}
                    className="neu-inset rounded-lg px-2.5 py-1.5 flex items-center justify-between text-[11px]"
                  >
                    <span className="capitalize font-semibold text-zeqon-warm">
                      {tr.mood}
                      {tr.cueNote ? ` — ${tr.cueNote}` : ''}
                    </span>
                    <span className="text-[10px] text-zeqon-subtle tabular-nums ml-2">
                      {tr.dateKey}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
