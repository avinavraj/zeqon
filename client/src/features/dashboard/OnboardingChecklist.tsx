import React, { useMemo, useState } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import { toMonthKey } from '../../../../shared/dateUtils';
import { useZeqonData } from '../../app/providers/ZeqonContext';
import { ONBOARDING_DISMISSED_KEY } from '../../lib/storageKeys';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { ModuleId } from '../../types/zeqon';

interface OnboardingChecklistProps {
  onNavigate: (id: ModuleId) => void;
}

export const OnboardingChecklist: React.FC<OnboardingChecklistProps> = ({
  onNavigate,
}) => {
  const { state, squadLeaderboard } = useZeqonData();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(ONBOARDING_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const currentMonthKey = useMemo(() => toMonthKey(), []);
  const monthHabitCount = useMemo(
    () =>
      state.habits.filter(
        (h) => (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
      ).length,
    [state.habits, currentMonthKey]
  );

  const steps = useMemo(
    () => [
      {
        id: 'habits',
        title: 'Add 3 daily habits',
        detail: `${Math.min(monthHabitCount, 3)}/3 added`,
        done: monthHabitCount >= 3,
        target: 'habits' as ModuleId,
      },
      {
        id: 'workout',
        title: 'Log 1 workout session',
        detail: state.workouts.length > 0 ? 'Logged' : 'Start your streak',
        done: state.workouts.length >= 1,
        target: 'workouts' as ModuleId,
      },
      {
        id: 'squad',
        title: 'Join or invite a squad',
        detail:
          squadLeaderboard.length >= 2
            ? `${squadLeaderboard.length}/4 members`
            : 'Share your code',
        done: squadLeaderboard.length >= 2,
        target: 'leaderboard' as ModuleId,
      },
    ],
    [monthHabitCount, state.workouts.length, squadLeaderboard.length]
  );

  const doneCount = steps.filter((s) => s.done).length;
  if (dismissed || doneCount === steps.length) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1');
    } catch {
      // ignore storage restrictions
    }
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 mb-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-2.5 py-0.5 rounded-full neu-inset text-[10px] font-bold uppercase tracking-wider text-zeqon-accent tabular-nums flex-shrink-0">
            {doneCount}/3 Done
          </span>
          <h2 className="text-sm font-semibold text-zeqon-ink truncate">
            Quick Start Guide
          </h2>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss quick start guide"
          className="text-zeqon-subtle hover:text-zeqon-ink p-1 rounded-lg transition-colors"
        >
          <GlossIcon name="close" size={14} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            onClick={() => onNavigate(step.target)}
            className={`neu-inset rounded-xl px-3.5 py-3 flex items-center gap-3 text-left transition-opacity ${
              step.done ? 'opacity-65' : 'hover:opacity-95'
            }`}
          >
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${
                step.done
                  ? 'bg-zeqon-accent text-[#0d0e10]'
                  : 'neu-btn text-zeqon-subtle'
              }`}
            >
              {step.done ? (
                <GlossIcon name="check" size={13} strokeWidth={16} />
              ) : (
                <GlossIcon name="plus" size={12} />
              )}
            </span>
            <div className="min-w-0">
              <p
                className={`text-xs font-semibold truncate ${
                  step.done ? 'line-through text-zeqon-muted' : 'text-zeqon-ink'
                }`}
              >
                {step.title}
              </p>
              <p className="text-[10.5px] text-zeqon-subtle">{step.detail}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
