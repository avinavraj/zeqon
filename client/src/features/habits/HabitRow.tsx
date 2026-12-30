import React, { memo } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
} from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { PillarBadge } from '../../components/ui/Primitives';
import type { Habit, LifePillar, PillarMeta } from '../../types/zeqon';

export interface HabitDayCell {
  key: string;
  shortLabel?: string;
  dayNum: number;
  isToday: boolean;
  isFuture?: boolean;
}

interface HabitRowProps {
  habit: Habit;
  rowIdx: number;
  isLast: boolean;
  effectiveViewMode: 'week' | 'month';
  days: HabitDayCell[];
  dateSet: ReadonlySet<string>;
  floorSet: ReadonlySet<string>;
  shieldSet: ReadonlySet<string>;
  effectiveMissSet: ReadonlySet<string>;
  anchorTitle?: string;
  shieldsAvailable: number;
  ratePct: number;
  pillarList: PillarMeta[];
  visibleIds: string[];
  isEditing: boolean;
  editTitle: string;
  editCue: string;
  editPillar: LifePillar;
  isDragged: boolean;
  isDragOver: boolean;
  onEditTitleChange: (val: string) => void;
  onEditCueChange: (val: string) => void;
  onEditPillarChange: (val: LifePillar) => void;
  onStartEdit: (habit: Habit) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onToggleDate: (id: string, dateKey: string) => void;
  onToggleFloorToday: (id: string) => void;
  onToggleShieldToday: (id: string) => void;
  onOpenUrgeSurf: (habit: Habit) => void;
  onToggleMissDate: (id: string, dateKey: string) => void;
  onToggleMissToday: (id: string) => void;
  onMove: (id: string, direction: 'up' | 'down', visibleIds: string[]) => void;
  onDelete: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragOver: (id: string) => void;
  onDragLeave: (id: string) => void;
  onDrop: (srcId: string, targetId: string) => void;
  onDragEnd: () => void;
}

export const HabitRow: React.FC<HabitRowProps> = memo(({
  habit,
  rowIdx,
  isLast,
  effectiveViewMode,
  days,
  dateSet,
  floorSet,
  shieldSet,
  effectiveMissSet,
  anchorTitle,
  shieldsAvailable,
  ratePct,
  pillarList,
  visibleIds,
  isEditing,
  editTitle,
  editCue,
  editPillar,
  isDragged,
  isDragOver,
  onEditTitleChange,
  onEditCueChange,
  onEditPillarChange,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onToggleDate,
  onToggleFloorToday,
  onToggleShieldToday,
  onOpenUrgeSurf,
  onToggleMissDate,
  onToggleMissToday,
  onMove,
  onDelete,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}) => (
  <tr
    draggable={!isEditing}
    onDragStart={(e) => {
      if (isEditing) return;
      onDragStart(habit.id);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', habit.id);
    }}
    onDragOver={(e) => {
      e.preventDefault();
      onDragOver(habit.id);
    }}
    onDragLeave={() => onDragLeave(habit.id)}
    onDrop={(e) => {
      e.preventDefault();
      onDrop(e.dataTransfer.getData('text/plain'), habit.id);
    }}
    onDragEnd={onDragEnd}
    className={`group hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors duration-75 ${
      isDragOver
        ? 'border-t-2 border-t-zeqon-accent bg-zeqon-accent/[0.04]'
        : ''
    } ${isDragged ? 'opacity-50' : ''}`}
  >
    <td
      className="py-2 pl-3 pr-2 text-center text-[11px] font-medium text-zeqon-subtle tabular-nums select-none cursor-grab active:cursor-grabbing"
      title="Drag row to reorder"
    >
      <span className="inline-flex items-center gap-1">
        <span className="opacity-50 md:opacity-0 md:group-hover:opacity-90 md:group-focus-within:opacity-90 tracking-tighter text-[10px] transition-opacity duration-100">
          ⋮⋮
        </span>
        <span>{rowIdx + 1}</span>
      </span>
    </td>

    <td className="py-2 px-3">
      {isEditing ? (
        <div className="flex gap-2">
          <input
            type="text"
            value={editTitle}
            onChange={(e) => onEditTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveEdit();
              if (e.key === 'Escape') onCancelEdit();
            }}
            className="flex-1 neu-inset rounded-lg px-2.5 py-1 text-xs text-zeqon-ink outline-none"
            autoFocus
          />
          <input
            type="text"
            value={editCue}
            onChange={(e) => onEditCueChange(e.target.value)}
            placeholder="Cue"
            className="w-24 neu-inset rounded-lg px-2 py-1 text-xs text-zeqon-ink outline-none"
          />
        </div>
      ) : (
        <div className="space-y-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 min-w-0">
              {habit.habitType === 'break' && (
                <span className="px-1.5 py-0.5 rounded bg-zeqon-warm/15 text-zeqon-warm text-[9px] font-bold uppercase tracking-wider flex-shrink-0">
                  Break
                </span>
              )}
              <span
                className={`text-[13px] font-medium truncate ${
                  habit.completedToday || habit.floorToday ? 'text-zeqon-muted' : 'text-zeqon-ink'
                }`}
              >
                {habit.title}
              </span>
            </span>
            {habit.cue && (
              <span className="text-[10px] text-zeqon-subtle hidden sm:inline flex-shrink-0">
                {habit.cue}
              </span>
            )}
          </div>
          {(anchorTitle || habit.floorVersion || habit.linkedWorkoutCategory) && (
            <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] text-zeqon-subtle">
              {anchorTitle && (
                <span className="px-1.5 py-0.5 rounded neu-inset">
                  After: {anchorTitle}
                </span>
              )}
              {habit.floorVersion && (
                <span className="px-1.5 py-0.5 rounded neu-inset text-zeqon-accent/90">
                  Floor: {habit.floorVersion}
                </span>
              )}
              {habit.linkedWorkoutCategory && (
                <span className="px-1.5 py-0.5 rounded neu-inset capitalize">
                  Auto: {habit.linkedWorkoutCategory}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </td>

    <td className="py-2 px-3">
      {isEditing ? (
        <select
          value={editPillar}
          onChange={(e) => onEditPillarChange(e.target.value as LifePillar)}
          className="neu-inset rounded-lg px-2 py-1 text-[11px] text-zeqon-ink outline-none"
        >
          {pillarList.map((p) => (
            <option key={p.id} value={p.id}>
              {p.shortLabel}
            </option>
          ))}
        </select>
      ) : (
        <PillarBadge pillar={habit.pillar} compact />
      )}
    </td>

    <td
      className="py-2 px-2 text-right text-xs font-medium text-zeqon-muted tabular-nums"
      title="Fixed XP per check"
    >
      +{FIXED_HABIT_XP}
    </td>

    {effectiveViewMode === 'week'
      ? days.map((d) => {
          const checked = dateSet.has(d.key);
          const floored = !checked && floorSet.has(d.key);
          const shielded = !checked && !floored && shieldSet.has(d.key);
          const missed = !checked && !floored && !shielded && effectiveMissSet.has(d.key);
          const habitMonth = habit.monthKey || EPOCH_MONTH_KEY;
          const outOfMonth = d.key.slice(0, 7) !== habitMonth;
          return (
            <td
              key={d.key}
              className={`py-1.5 px-1.5 text-center ${
                d.isToday ? 'bg-black/[0.025] dark:bg-white/[0.03]' : ''
              }`}
            >
              <button
                type="button"
                disabled={outOfMonth}
                onClick={() => onToggleDate(habit.id, d.key)}
                onContextMenu={(e) => {
                  if (outOfMonth) return;
                  e.preventDefault();
                  onToggleMissDate(habit.id, d.key);
                }}
                title={
                  outOfMonth
                    ? `Outside ${habitMonth} — switch month to edit`
                    : floored
                      ? `Floor rep (+${FIXED_HABIT_FLOOR_XP} XP, streak protected)`
                      : shielded
                        ? 'Streak Shield active (0 penalty)'
                        : missed
                          ? `Missed (−${FIXED_HABIT_MISS_XP} XP) • Click to check off`
                          : checked
                            ? `Checked (+${FIXED_HABIT_XP} XP)`
                            : d.isToday
                              ? `Click to check (+${FIXED_HABIT_XP} XP) • Right-click to mark missed (−${FIXED_HABIT_MISS_XP} XP)`
                              : d.key
                }
                aria-label={`${habit.title} — ${d.key}${outOfMonth ? ' (different month)' : ''}`}
                aria-pressed={checked || floored}
                className={`w-7 h-7 mx-auto rounded-lg flex items-center justify-center active:scale-90 transition-[transform,background-color,color] duration-150 ${outOfMonth ? 'opacity-25 cursor-not-allowed' : ''} ${
                  checked
                    ? d.isToday
                      ? 'habit-checked-today'
                      : 'habit-checked-past'
                    : floored
                      ? 'border border-zeqon-accent/70 text-zeqon-accent bg-zeqon-accent/10'
                      : shielded
                        ? 'border border-sky-400/60 text-sky-400 bg-sky-400/10'
                        : missed
                          ? 'habit-missed'
                          : d.isToday
                            ? 'neu-btn text-transparent hover:border-zeqon-accent'
                            : 'neu-inset text-transparent opacity-70 hover:opacity-100'
                }`}
              >
                {checked ? (
                  <GlossIcon name="check" size={15} strokeWidth={15} />
                ) : floored ? (
                  <span className="text-[10px] font-bold">½</span>
                ) : shielded ? (
                  <GlossIcon name="shield-check" size={13} />
                ) : missed ? (
                  <GlossIcon name="close" size={13} strokeWidth={15} />
                ) : null}
              </button>
            </td>
          );
        })
      : days.map((d) => {
          const checked = dateSet.has(d.key);
          const floored = !checked && floorSet.has(d.key);
          const shielded = !checked && !floored && shieldSet.has(d.key);
          const missed = !d.isFuture && !checked && !floored && !shielded && effectiveMissSet.has(d.key);
          return (
            <td
              key={d.key}
              className={`py-1.5 px-0.5 text-center ${
                d.isToday ? 'bg-black/[0.025] dark:bg-white/[0.03]' : ''
              }`}
            >
              <button
                type="button"
                disabled={d.isFuture}
                onClick={() => onToggleDate(habit.id, d.key)}
                onContextMenu={(e) => {
                  if (d.isFuture) return;
                  e.preventDefault();
                  onToggleMissDate(habit.id, d.key);
                }}
                title={
                  floored
                    ? `Floor rep (+${FIXED_HABIT_FLOOR_XP} XP)`
                    : shielded
                      ? 'Streak Shield active'
                      : missed
                        ? `Missed (−${FIXED_HABIT_MISS_XP} XP)`
                        : d.key
                }
                aria-label={`${habit.title} — ${d.key}`}
                className={`w-6 h-6 mx-auto rounded-md flex items-center justify-center active:scale-90 transition-[transform,background-color,color] duration-150 ${
                  d.isFuture
                    ? 'opacity-20 cursor-not-allowed neu-inset'
                    : checked
                      ? d.isToday
                        ? 'habit-checked-today'
                        : 'habit-checked-past'
                      : floored
                        ? 'border border-zeqon-accent/70 text-zeqon-accent bg-zeqon-accent/10'
                        : shielded
                          ? 'border border-sky-400/60 text-sky-400 bg-sky-400/10'
                          : missed
                            ? 'habit-missed'
                            : d.isToday
                              ? 'neu-btn text-transparent'
                              : 'neu-inset text-transparent opacity-65 hover:opacity-100'
                }`}
              >
                {checked ? (
                  <GlossIcon name="check" size={12} strokeWidth={16} />
                ) : floored ? (
                  <span className="text-[9px] font-bold">½</span>
                ) : shielded ? (
                  <GlossIcon name="shield-check" size={10} />
                ) : missed ? (
                  <GlossIcon name="close" size={10} strokeWidth={16} />
                ) : null}
              </button>
            </td>
          );
        })}

    <td className="py-2 px-3 text-center">
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-zeqon-warm tabular-nums">
        <GlossIcon name="sparkles" size={12} />
        {habit.streak}d
      </span>
    </td>

    <td className="py-2 px-3 text-right">
      <span
        className={`text-xs font-semibold tabular-nums ${
          ratePct >= 80
            ? 'text-zeqon-ink'
            : ratePct < 55
              ? 'text-zeqon-warm'
              : 'text-zeqon-muted'
        }`}
      >
        {ratePct}%
      </span>
    </td>

    <td className="py-2 pl-2 pr-4 text-right">
      <div className="flex items-center justify-end gap-1">
        {isEditing ? (
          <>
            <button
              type="button"
              onClick={onSaveEdit}
              className="px-2 py-1 rounded-lg neu-action text-[10px] font-semibold"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCancelEdit}
              className="p-1 text-zeqon-subtle hover:text-zeqon-ink"
              title="Cancel"
            >
              <GlossIcon name="close" size={13} />
            </button>
          </>
        ) : (
          <>
            {habit.habitType === 'break' && (
              <button
                type="button"
                onClick={() => onOpenUrgeSurf(habit)}
                className="px-2 py-1 rounded-lg text-[10px] font-semibold text-zeqon-accent neu-btn flex-shrink-0"
                title="Open 60s Urge Surf pause timer & trigger logger"
              >
                Surf
              </button>
            )}
            {habit.habitType !== 'break' && !habit.completedToday && (
              <button
                type="button"
                onClick={() => onToggleFloorToday(habit.id)}
                className={`px-1.5 py-1 rounded-lg text-[10px] font-semibold transition-opacity duration-100 ${
                  habit.floorToday
                    ? 'text-zeqon-accent bg-zeqon-accent/15'
                    : 'text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-zeqon-accent'
                }`}
                title={
                  habit.floorVersion
                    ? `Floor rep: "${habit.floorVersion}" (+${FIXED_HABIT_FLOOR_XP} XP)`
                    : `Minimum viable floor rep (+${FIXED_HABIT_FLOOR_XP} XP, protects streak)`
                }
              >
                ½
              </button>
            )}
            {(habit.shieldToday || shieldsAvailable > 0) && !habit.completedToday && !habit.floorToday && (
              <button
                type="button"
                onClick={() => onToggleShieldToday(habit.id)}
                aria-label={`Apply streak shield to ${habit.title}`}
                className={`px-1.5 py-1 rounded-lg text-[10px] font-semibold transition-opacity duration-100 ${
                  habit.shieldToday
                    ? 'text-sky-400 bg-sky-400/15'
                    : 'text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-sky-400'
                }`}
                title="Apply Streak Shield (0 penalty, protects streak)"
              >
                <GlossIcon name="shield-check" size={12} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onToggleMissToday(habit.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-[opacity,color] duration-100 tabular-nums ${
                habit.missedToday
                  ? 'habit-missed'
                  : 'text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-red-500'
              }`}
              title={
                habit.missedToday
                  ? `Clear miss penalty (−${FIXED_HABIT_MISS_XP} XP)`
                  : `Mark missed today (−${FIXED_HABIT_MISS_XP} XP)`
              }
            >
              {habit.missedToday ? `−${FIXED_HABIT_MISS_XP}` : 'Miss'}
            </button>
            <button
              type="button"
              disabled={rowIdx === 0}
              onClick={() => onMove(habit.id, 'up', visibleIds)}
              className="px-1 py-0.5 rounded-md text-[11px] font-bold text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-zeqon-ink disabled:opacity-15 disabled:cursor-default transition-opacity duration-100"
              title="Move up"
              aria-label={`Move ${habit.title} up`}
            >
              ↑
            </button>
            <button
              type="button"
              disabled={isLast}
              onClick={() => onMove(habit.id, 'down', visibleIds)}
              className="px-1 py-0.5 rounded-md text-[11px] font-bold text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-zeqon-ink disabled:opacity-15 disabled:cursor-default transition-opacity duration-100"
              title="Move down"
              aria-label={`Move ${habit.title} down`}
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() => onStartEdit(habit)}
              aria-label={`Edit ${habit.title}`}
              className="p-1.5 rounded-lg text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-zeqon-accent transition-opacity duration-100"
              title="Edit habit"
            >
              <GlossIcon name="sliders" size={13} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(habit.id)}
              aria-label={`Delete ${habit.title}`}
              className="p-1.5 rounded-lg text-zeqon-subtle opacity-70 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 hover:text-zeqon-warm transition-opacity duration-100"
              title="Delete row"
            >
              <GlossIcon name="trash" size={14} />
            </button>
          </>
        )}
      </div>
    </td>
  </tr>
));
