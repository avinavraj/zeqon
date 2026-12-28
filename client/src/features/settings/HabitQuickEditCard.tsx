import React from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import { formatMonthKeyLabel, toMonthKey } from '../../../../shared/dateUtils';
import { FIXED_HABIT_XP, useZeqon } from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { LifePillar } from '../../types/zeqon';

export const HabitQuickEditCard: React.FC = () => {
  const { state, pillarList, updateHabit, moveHabit, deleteHabit } = useZeqon();

  const currentMonthKey = toMonthKey();
  const currentMonthHabits = state.habits.filter(
    (h) => (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
  );
  const currentIds = currentMonthHabits.map((h) => h.id);

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Modify Habits ({currentMonthHabits.length})
          </h2>
          <p className="text-xs text-zeqon-muted">
            Active habits for {formatMonthKeyLabel(currentMonthKey)}. Past months
            stay safely archived.
          </p>
        </div>
      </div>

      {currentMonthHabits.length === 0 ? (
        <p className="text-xs text-zeqon-subtle neu-inset rounded-xl p-4 text-center">
          No habits configured for {formatMonthKeyLabel(currentMonthKey)} yet.
          Add or carry them over in the Habit Tracker.
        </p>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {currentMonthHabits.map((h, idx) => (
            <div
              key={h.id}
              className="neu-inset rounded-xl px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2"
            >
              <div className="flex items-center gap-0.5 flex-shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveHabit(h.id, 'up', currentIds)}
                  className="px-1 py-0.5 rounded text-[11px] font-bold text-zeqon-subtle hover:text-zeqon-ink disabled:opacity-20"
                  title="Move habit up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={idx === currentMonthHabits.length - 1}
                  onClick={() => moveHabit(h.id, 'down', currentIds)}
                  className="px-1 py-0.5 rounded text-[11px] font-bold text-zeqon-subtle hover:text-zeqon-ink disabled:opacity-20"
                  title="Move habit down"
                >
                  ↓
                </button>
              </div>
              <input
                type="text"
                value={h.title}
                onChange={(e) => updateHabit(h.id, { title: e.target.value })}
                className="flex-1 min-w-[140px] bg-transparent text-xs font-medium text-zeqon-ink outline-none"
              />
              <select
                value={h.pillar}
                onChange={(e) =>
                  updateHabit(h.id, { pillar: e.target.value as LifePillar })
                }
                className="neu-card rounded-lg px-2 py-1 text-[11px] text-zeqon-ink outline-none"
              >
                {pillarList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
              <span
                title="Fixed standardized XP per check"
                className="neu-card rounded-lg px-2 py-1 text-[10.5px] font-semibold text-zeqon-muted tabular-nums"
              >
                +{FIXED_HABIT_XP} XP
              </span>
              <button
                type="button"
                onClick={() => deleteHabit(h.id)}
                className="p-1.5 text-zeqon-subtle hover:text-zeqon-warm"
                title="Delete habit"
              >
                <GlossIcon name="trash" size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
