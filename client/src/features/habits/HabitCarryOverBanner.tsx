import React from 'react';
import { formatMonthKeyLabel } from '../../../../shared/dateUtils';

interface HabitCarryOverBannerProps {
  monthLabel: string;
  prevMonthKey: string;
  prevMonthCount: number;
  onCarryOver: () => void;
}

export const HabitCarryOverBanner: React.FC<HabitCarryOverBannerProps> = ({
  monthLabel,
  prevMonthKey,
  prevMonthCount,
  onCarryOver,
}) => {
  const prevLabel = formatMonthKeyLabel(prevMonthKey);
  return (
    <div className="neu-card rounded-2xl p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold text-zeqon-ink">
          Start {monthLabel} with your {prevMonthCount} habits from {prevLabel}
        </p>
        <p className="text-[11px] text-zeqon-muted mt-0.5">
          Creates an independent copy for {monthLabel}. Editing or deleting here
          will never change {prevLabel}.
        </p>
      </div>
      <button
        type="button"
        onClick={onCarryOver}
        className="neu-action px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap"
      >
        Carry Over {prevMonthCount} Habits
      </button>
    </div>
  );
};
