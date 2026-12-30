import React, { useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { PillarBadge, ProgressTrack } from '../../components/ui/Primitives';
import {
  LifePillar,
  PillarMeta,
  TodoHorizon,
  TodoItem,
  TodoPriority,
} from '../../types/zeqon';
import { addDaysToKey, formatTime12h } from '../../../../shared/dateUtils';
import { DateDescriptor, HORIZONS, PRIORITY_META } from './todosMeta';

interface DayAgendaPanelProps {
  todayKey: string;
  tomorrowKey: string;
  selectedDate: string;
  selectedMeta: DateDescriptor;
  selectedDayAll: TodoItem[];
  selectedDayTodos: TodoItem[];
  pillarList: PillarMeta[];
  statusFilter: 'all' | 'open' | 'done';
  query: string;
  onStatusFilterChange: (s: 'all' | 'open' | 'done') => void;
  onQueryChange: (q: string) => void;
  onJumpToDate: (dateKey: string) => void;
  onAddCalendarTask: (payload: {
    title: string;
    priority: TodoPriority;
    pillar: LifePillar;
    scheduledTime?: string;
    notes?: string;
  }) => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodo: (id: string, patch: Partial<Omit<TodoItem, 'id'>>) => void;
  onDeleteTodo: (id: string) => void;
  onMoveItemToDate: (item: TodoItem, targetDate: string) => void;
  onCarryForward: (fromDate: string, toDate: string) => void;
  onClearDoneForDate: (dateKey: string) => void;
}

export const DayAgendaPanel: React.FC<DayAgendaPanelProps> = ({
  todayKey,
  tomorrowKey,
  selectedDate,
  selectedMeta,
  selectedDayAll,
  selectedDayTodos,
  pillarList,
  statusFilter,
  query,
  onStatusFilterChange,
  onQueryChange,
  onJumpToDate,
  onAddCalendarTask,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onMoveItemToDate,
  onCarryForward,
  onClearDoneForDate,
}) => {
  const defaultPillar = pillarList[0]?.id ?? 'productivity';
  const [newTitle, setNewTitle] = useState('');
  const [newPriority, setNewPriority] = useState<TodoPriority>('medium');
  const [newPillar, setNewPillar] = useState<LifePillar>(defaultPillar);
  const [newTime, setNewTime] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [showExtraFields, setShowExtraFields] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editHorizon, setEditHorizon] = useState<TodoHorizon>('daily');
  const [editPriority, setEditPriority] = useState<TodoPriority>('medium');
  const [editPillar, setEditPillar] = useState<LifePillar>(defaultPillar);
  const [editDueDate, setEditDueDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const selectedDayDone = selectedDayAll.filter((t) => t.done).length;
  const selectedDayOpen = selectedDayAll.length - selectedDayDone;
  const selectedDayPct =
    selectedDayAll.length > 0
      ? Math.round((selectedDayDone / selectedDayAll.length) * 100)
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddCalendarTask({
      title: newTitle.trim(),
      priority: newPriority,
      pillar: newPillar,
      scheduledTime: newTime || undefined,
      notes: newNotes.trim() || undefined,
    });
    setNewTitle('');
    setNewTime('');
    setNewNotes('');
  };

  const startEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditHorizon(item.horizon);
    setEditPriority(item.priority);
    setEditPillar(item.pillar);
    setEditDueDate(item.dueDate ?? (item.horizon === 'daily' ? todayKey : ''));
    setEditTime(item.scheduledTime ?? '');
    setEditNotes(item.notes ?? '');
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim()) return;
    onUpdateTodo(editingId, {
      title: editTitle.trim(),
      horizon: editHorizon,
      priority: editPriority,
      pillar: editPillar,
      dueDate: editDueDate || undefined,
      scheduledTime: editTime || undefined,
      notes: editNotes.trim() || undefined,
    });
    setEditingId(null);
  };

  return (
    <div className="lg:col-span-7 space-y-4">
      {/* Day Header + Progress + Carry Forward */}
      <div className="neu-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span
                className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  selectedMeta.tone === 'accent'
                    ? 'bg-zeqon-accent/15 text-zeqon-accent border-zeqon-accent/30'
                    : selectedMeta.tone === 'emerald'
                      ? 'bg-zeqon-emerald/15 text-zeqon-emerald border-zeqon-emerald/30'
                      : 'bg-white/5 text-zeqon-muted border-white/10'
                }`}
              >
                {selectedMeta.badge}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onJumpToDate(addDaysToKey(selectedDate, -1))}
                  className="neu-btn px-2 py-0.5 rounded-md text-[11px] text-zeqon-muted hover:text-zeqon-ink"
                >
                  ← Prev Day
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToDate(addDaysToKey(selectedDate, 1))}
                  className="neu-btn px-2 py-0.5 rounded-md text-[11px] text-zeqon-muted hover:text-zeqon-ink"
                >
                  Next Day →
                </button>
              </div>
            </div>
            <h3 className="text-lg font-bold text-zeqon-ink tracking-tight">
              {selectedMeta.full}
            </h3>
          </div>

          <div className="text-right">
            <div className="text-lg font-bold font-mono text-zeqon-ink">
              {selectedDayDone}
              <span className="text-zeqon-subtle text-sm font-normal">
                /{selectedDayAll.length} done
              </span>
            </div>
            <p className="text-[11px] text-zeqon-muted">
              {selectedDayAll.length === 0
                ? 'Clean slate'
                : `${selectedDayPct}% completed`}
            </p>
          </div>
        </div>

        <ProgressTrack percent={selectedDayPct} />

        {(selectedDayOpen > 0 && selectedDate < todayKey) || selectedDayDone > 0 ? (
          <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {selectedDayOpen > 0 && selectedDate < todayKey && (
                <>
                  <button
                    type="button"
                    onClick={() => onCarryForward(selectedDate, todayKey)}
                    className="neu-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-zeqon-accent"
                  >
                    Carry {selectedDayOpen} open → Today
                  </button>
                  <button
                    type="button"
                    onClick={() => onCarryForward(selectedDate, tomorrowKey)}
                    className="neu-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-zeqon-emerald"
                  >
                    Carry → Tomorrow
                  </button>
                </>
              )}
            </div>
            {selectedDayDone > 0 && (
              <button
                type="button"
                onClick={() => onClearDoneForDate(selectedDate)}
                className="neu-btn px-3 py-1.5 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-danger"
              >
                Clear {selectedDayDone} Done ({selectedMeta.short})
              </button>
            )}
          </div>
        ) : null}
      </div>

      {/* Add / Plan Task Form */}
      <form onSubmit={handleSubmit} className="neu-card rounded-2xl p-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="todo-day-title"
            name="todoDayTitle"
            type="text"
            aria-label="New task title"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={
              selectedDate === tomorrowKey
                ? 'Plan a task for tomorrow...'
                : selectedDate === todayKey
                  ? 'Add a task to today’s log...'
                  : `Log or schedule task for ${selectedMeta.short}...`
            }
            className="flex-1 neu-inset rounded-xl px-3.5 py-2.5 text-sm text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <div className="neu-inset rounded-xl px-2.5 py-2 flex items-center gap-1.5">
              <GlossIcon name="clock" size={13} className="text-zeqon-muted flex-shrink-0" />
              <input
                id="todo-day-time"
                name="todoDayTime"
                type="time"
                value={newTime}
                onChange={(e) => setNewTime(e.target.value)}
                aria-label="Optional time slot"
                className="bg-transparent text-xs text-zeqon-ink focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="neu-action px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <GlossIcon name="plus" size={14} />
              Add to{' '}
              {selectedMeta.badge === 'Past Log' || selectedMeta.badge === 'Planned'
                ? selectedMeta.short
                : selectedMeta.badge}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="todo-day-priority"
              name="todoDayPriority"
              aria-label="Task priority"
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value as TodoPriority)}
              className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
            >
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>
            <select
              id="todo-day-pillar"
              name="todoDayPillar"
              aria-label="Task pillar"
              value={newPillar}
              onChange={(e) => setNewPillar(e.target.value as LifePillar)}
              className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
            >
              {pillarList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowExtraFields((v) => !v)}
              className="neu-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-ink"
            >
              {showExtraFields ? 'Hide Notes' : '+ Note'}
            </button>
          </div>

          {selectedDayAll.length > 0 && (
            <div className="neu-inset rounded-xl p-0.5 flex items-center gap-0.5">
              {(['all', 'open', 'done'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onStatusFilterChange(s)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold capitalize ${
                    statusFilter === s
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted hover:text-zeqon-ink'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {showExtraFields && (
          <input
            type="text"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            maxLength={280}
            placeholder="Optional Notion-style note or context..."
            className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
          />
        )}
      </form>

      {/* Chronological Agenda List */}
      <div className="neu-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-zeqon-subtle">
            {selectedMeta.badge} Agenda ({selectedDayTodos.length})
          </h4>
          {selectedDayAll.length > 3 && (
            <div className="neu-inset rounded-xl px-2.5 py-1 flex items-center gap-1.5">
              <GlossIcon name="search" size={12} className="text-zeqon-subtle" />
              <input
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Filter this day..."
                className="bg-transparent text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none w-32"
              />
            </div>
          )}
        </div>

        {selectedDayTodos.length === 0 ? (
          <div className="neu-inset rounded-2xl p-8 text-center space-y-2">
            <p className="text-sm font-medium text-zeqon-muted">
              No tasks logged for {selectedMeta.short}.
            </p>
            <p className="text-xs text-zeqon-subtle">
              Add a timed block above or pull an open item from your Horizon Backlog.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {selectedDayTodos.map((item) => {
              const prio = PRIORITY_META[item.priority];
              if (editingId === item.id) {
                return (
                  <div key={item.id} className="neu-inset rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="flex-1 min-w-[200px] neu-card rounded-xl px-3 py-1.5 text-sm text-zeqon-ink focus:outline-none"
                      />
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      />
                      <input
                        type="date"
                        value={editDueDate}
                        onChange={(e) => setEditDueDate(e.target.value)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={editHorizon}
                        onChange={(e) => setEditHorizon(e.target.value as TodoHorizon)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      >
                        {HORIZONS.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editPriority}
                        onChange={(e) => setEditPriority(e.target.value as TodoPriority)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      >
                        <option value="high">High Priority</option>
                        <option value="medium">Medium Priority</option>
                        <option value="low">Low Priority</option>
                      </select>
                      <select
                        value={editPillar}
                        onChange={(e) => setEditPillar(e.target.value as LifePillar)}
                        className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                      >
                        {pillarList.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      maxLength={280}
                      placeholder="Notes (optional)..."
                      className="w-full neu-card rounded-xl px-3 py-1.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="neu-btn px-3 py-1.5 rounded-lg text-xs text-zeqon-muted"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={saveEdit}
                        className="neu-action px-3 py-1.5 rounded-lg text-xs font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                );
              }

              const nextDayForItem = addDaysToKey(selectedDate, 1);

              return (
                <div
                  key={item.id}
                  className={`rounded-xl px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-[background-color,opacity] duration-150 ${
                    item.done ? 'neu-inset opacity-75' : 'neu-btn'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleTodo(item.id)}
                      aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                      className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 active:scale-90 transition-[transform,background-color] duration-150 ${
                        item.done
                          ? 'bg-zeqon-accent text-zeqon-accent-ink'
                          : 'neu-inset text-transparent hover:text-zeqon-subtle'
                      }`}
                    >
                      <GlossIcon name="check" size={14} strokeWidth={15} />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.scheduledTime && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md neu-inset text-[11px] font-mono font-semibold text-zeqon-accent">
                            <GlossIcon name="clock" size={11} />
                            {formatTime12h(item.scheduledTime)}
                          </span>
                        )}
                        <p
                          className={`text-sm font-medium break-words ${
                            item.done ? 'line-through text-zeqon-subtle' : 'text-zeqon-ink'
                          }`}
                        >
                          {item.title}
                        </p>
                      </div>
                      {item.notes && (
                        <p className="text-xs text-zeqon-muted mt-1 break-words">
                          {item.notes}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        <PillarBadge pillar={item.pillar} />
                        <span
                          className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${prio.badgeClass}`}
                        >
                          {prio.label}
                        </span>
                        {item.horizon !== 'daily' && (
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full neu-inset text-zeqon-muted">
                            {item.horizon}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center flex-shrink-0">
                    {!item.done && (
                      <button
                        type="button"
                        onClick={() => onMoveItemToDate(item, nextDayForItem)}
                        className="neu-inset px-2 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-emerald"
                        title={`Move to ${nextDayForItem}`}
                      >
                        +1d
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="neu-inset px-2 py-1 rounded-lg text-[11px] font-medium text-zeqon-muted hover:text-zeqon-accent"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTodo(item.id)}
                      className="neu-inset p-1.5 rounded-lg text-zeqon-subtle hover:text-zeqon-danger"
                      title="Delete task"
                    >
                      <GlossIcon name="trash" size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
