import React, { useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';

export const DataDangerZoneCard: React.FC = () => {
  const { clearAllData, resetProgressKeepHabits, resetDemoData } = useZeqon();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);

  const handleClearAll = () => {
    clearAllData();
    setConfirmWipe(false);
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
      <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
        Workspace Data
      </h2>
      <p className="text-xs text-zeqon-muted leading-relaxed">
        Reset XP, streaks, check-ins, workouts, goals &amp; gaps to 0 while
        keeping your Habit Tracker rows—or wipe everything completely.
      </p>

      <div className="space-y-2.5 pt-1">
        <button
          type="button"
          onClick={resetProgressKeepHabits}
          className="w-full neu-action py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
        >
          <GlossIcon name="refresh" size={14} />
          Reset XP &amp; Activity (Keep Habits)
        </button>

        {!confirmWipe ? (
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="w-full neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 flex items-center justify-center gap-2"
          >
            <GlossIcon name="trash" size={14} />
            Clear All Data (Wipe Everything)
          </button>
        ) : (
          <div className="neu-inset rounded-xl p-3 space-y-2.5">
            <p className="text-[11px] font-medium text-zeqon-ink text-center">
              Wipe all habits, workouts, goals, benchmarks &amp; reset XP to 0?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="py-2 rounded-lg text-xs font-semibold bg-red-600 text-white"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        )}

        {!confirmDemo ? (
          <button
            type="button"
            onClick={() => setConfirmDemo(true)}
            className="w-full neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink flex items-center justify-center gap-2"
          >
            <GlossIcon name="refresh" size={14} />
            Restore Sample Demo Data
          </button>
        ) : (
          <div className="neu-inset rounded-xl p-3 space-y-2.5 border border-zeqon-warm/30">
            <p className="text-[11px] font-semibold text-zeqon-warm">
              Replace your current data with sample demo records?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDemo(false)}
                className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDemo(false);
                  resetDemoData();
                }}
                className="py-2 rounded-lg text-xs font-semibold neu-action"
              >
                Yes, Load Demo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
