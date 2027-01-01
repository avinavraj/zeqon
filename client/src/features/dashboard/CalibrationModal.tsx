import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toDateKey, toMonthKey } from '../../../../shared/dateUtils';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useDialogA11y } from '../../hooks/useDialogA11y';

export const CalibrationModal: React.FC<{
  open: boolean;
  initialMode: 'morning' | 'evening';
  onClose: () => void;
}> = ({ open, initialMode, onClose }) => {
  const { state } = useZeqonData();
  const { saveCalibration, checkAllHabitsToday } = useZeqonActions();
  const todayKey = toDateKey();
  const currentMonthKey = toMonthKey();

  const existing = useMemo(
    () => (state.calibrations ?? []).find((c) => c.dateKey === todayKey),
    [state.calibrations, todayKey]
  );

  const openDailyTodos = useMemo(
    () =>
      (state.todos ?? []).filter(
        (t) => !t.done && (t.horizon === 'daily' || t.dueDate === todayKey)
      ),
    [state.todos, todayKey]
  );

  const atRiskHabits = useMemo(
    () =>
      state.habits.filter(
        (h) =>
          (h.monthKey || currentMonthKey) === currentMonthKey &&
          !h.completedToday &&
          !h.floorToday &&
          h.streak > 0
      ),
    [state.habits, currentMonthKey]
  );

  const [mode, setMode] = useState<'morning' | 'evening'>(initialMode);
  const [intention, setIntention] = useState('');
  const [nonNegId, setNonNegId] = useState('');
  const [sleepHours, setSleepHours] = useState('');
  const [energy, setEnergy] = useState(3);
  const [mood, setMood] = useState(3);
  const [reflection, setReflection] = useState('');
  const prevOpenRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  useDialogA11y(open, onClose, formRef);

  useEffect(() => {
    if (!open) {
      prevOpenRef.current = false;
      return;
    }
    if (prevOpenRef.current) return;
    prevOpenRef.current = true;
    setMode(initialMode);
    setIntention(existing?.morningIntention ?? '');
    setNonNegId(existing?.nonNegotiableTodoId ?? '');
    setSleepHours(
      existing?.sleepHours !== undefined ? String(existing.sleepHours) : ''
    );
    setEnergy(existing?.eveningEnergy ?? 3);
    setMood(existing?.eveningMood ?? 3);
    setReflection(existing?.eveningReflection ?? '');
  }, [open, initialMode, existing]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSleep =
      sleepHours.trim() !== '' && Number.isFinite(Number(sleepHours))
        ? Math.max(0, Math.min(24, Number(sleepHours)))
        : null;
    saveCalibration({
      dateKey: todayKey,
      morningIntention: mode === 'morning' ? (intention.trim() || null) as unknown as undefined : undefined,
      nonNegotiableTodoId: mode === 'morning' ? (nonNegId || null) as unknown as undefined : undefined,
      sleepHours: mode === 'morning' ? parsedSleep as unknown as undefined : undefined,
      eveningEnergy: mode === 'evening' ? energy : undefined,
      eveningMood: mode === 'evening' ? mood : undefined,
      eveningReflection: mode === 'evening' ? (reflection.trim() || null) as unknown as undefined : undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/50 animate-fade-in"
        onClick={onClose}
      />
      <form
        ref={formRef}
        role="dialog"
        aria-modal="true"
        aria-label="Daily calibration"
        onSubmit={handleSave}
        className="relative z-10 w-full max-w-lg liquid-glass-strong rounded-2xl p-5 space-y-4 animate-enter"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-accent">
              Daily Calibration • {todayKey}
            </p>
            <h3 className="text-base font-bold text-zeqon-ink">
              {mode === 'morning' ? 'Morning Calibration' : 'Evening Shutdown'}
            </h3>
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
          {(['morning', 'evening'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`py-1.5 rounded-lg text-[11px] font-semibold capitalize ${
                mode === m
                  ? 'neu-card text-zeqon-accent'
                  : 'text-zeqon-muted'
              }`}
            >
              {m === 'morning' ? 'Morning Launch' : 'Evening Shutdown'}
            </button>
          ))}
        </div>

        {mode === 'morning' ? (
          <div className="space-y-3">
            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                Today’s One Non-Negotiable Task
              </label>
              <select
                value={nonNegId}
                onChange={(e) => setNonNegId(e.target.value)}
                className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
              >
                <option value="">Pick a task (optional)</option>
                {openDailyTodos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                  Intention / Focus Cue
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={intention}
                  onChange={(e) => setIntention(e.target.value)}
                  placeholder="e.g., Ship draft before checking chat"
                  className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                  Sleep (hrs)
                </label>
                <input
                  type="number"
                  min={0}
                  max={24}
                  step={0.5}
                  value={sleepHours}
                  onChange={(e) => setSleepHours(e.target.value)}
                  placeholder="7.5"
                  className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
                />
              </div>
            </div>

            {atRiskHabits.length > 0 && (
              <div className="neu-inset rounded-xl p-3 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-warm">
                  Streaks At Risk Today ({atRiskHabits.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {atRiskHabits.slice(0, 5).map((h) => (
                    <span
                      key={h.id}
                      className="px-2 py-0.5 rounded-lg bg-zeqon-warm/10 text-zeqon-warm text-[10.5px] font-semibold"
                    >
                      {h.title} ({h.streak}d)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between neu-inset rounded-xl px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-zeqon-ink">
                  Final Habit Sweep
                </p>
                <p className="text-[10.5px] text-zeqon-muted">
                  Lock any remaining completed habits before sleeping.
                </p>
              </div>
              <button
                type="button"
                onClick={() => checkAllHabitsToday(currentMonthKey)}
                className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-accent"
              >
                Check All
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                  Energy (1–5)
                </p>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setEnergy(n)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold tabular-nums ${
                        energy === n ? 'neu-action' : 'neu-btn text-zeqon-muted'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
                  Mood (1–5)
                </p>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMood(n)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold tabular-nums ${
                        mood === n ? 'neu-action' : 'neu-btn text-zeqon-muted'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                What pulled you off track today? (1 line)
              </label>
              <input
                type="text"
                maxLength={280}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                placeholder="e.g., Skipped lunch break and lost afternoon focus"
                className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="neu-btn px-4 py-2 rounded-xl text-xs font-semibold text-zeqon-muted"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="neu-action px-5 py-2 rounded-xl text-xs font-semibold"
          >
            Save Check-in
          </button>
        </div>
      </form>
    </div>
  );
};
