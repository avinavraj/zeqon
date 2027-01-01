import React from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  formatMonthKeyLabel,
  shiftMonthKey,
} from '../../../../shared/dateUtils';
import { useClock } from '../../hooks/useClock';
import { GlossIcon } from '../icons/GlossIcon';

interface MonthNavigatorProps {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
  compact?: boolean;
}

export const MonthNavigator: React.FC<MonthNavigatorProps> = ({
  monthKey,
  onChange,
  compact = false,
}) => {
  const { currentMonthKey } = useClock();
  const isCurrent = monthKey === currentMonthKey;
  const isPast = monthKey < currentMonthKey;
  const canGoPrev = monthKey > EPOCH_MONTH_KEY;

  return (
    <div
      className="inline-flex items-center rounded-xl p-0.5 flex-shrink-0 border border-black/[0.08] dark:border-white/[0.08]"
      style={{ backgroundColor: 'var(--bg-base)' }}
      role="group"
      aria-label="Select month"
    >
      <button
        type="button"
        disabled={!canGoPrev}
        onClick={() => onChange(shiftMonthKey(monthKey, -1))}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.06] disabled:opacity-25 disabled:cursor-not-allowed transition-colors duration-100"
        title="Previous month"
        aria-label="Previous month"
      >
        <GlossIcon name="chevron-left" size={13} />
      </button>

      <div
        aria-live="polite"
        className={`px-2.5 h-7 flex items-center gap-1.5 text-xs font-semibold text-zeqon-ink tabular-nums whitespace-nowrap ${
          compact ? 'min-w-[116px] justify-center' : 'min-w-[136px] justify-center'
        }`}
      >
        {!isCurrent && (
          <span
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{
              backgroundColor: isPast
                ? 'var(--text-muted)'
                : 'var(--accent-primary)',
            }}
            title={isPast ? 'Archived past month' : 'Upcoming month'}
          />
        )}
        <span>{formatMonthKeyLabel(monthKey)}</span>
      </div>

      <button
        type="button"
        onClick={() => onChange(shiftMonthKey(monthKey, 1))}
        className="w-7 h-7 rounded-lg flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors duration-100"
        title="Next month"
        aria-label="Next month"
      >
        <GlossIcon name="chevron-right" size={13} />
      </button>

      {!isCurrent && (
        <button
          type="button"
          onClick={() => onChange(currentMonthKey)}
          className="ml-0.5 mr-0.5 px-2 h-6 rounded-md text-[10px] font-semibold transition-colors duration-100 hover:bg-black/[0.05] dark:hover:bg-white/[0.06]"
          style={{ color: 'var(--accent-primary)' }}
          title={`Jump to ${formatMonthKeyLabel(currentMonthKey)}`}
        >
          Current
        </button>
      )}
    </div>
  );
};
