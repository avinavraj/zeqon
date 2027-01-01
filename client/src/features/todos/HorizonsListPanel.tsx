import React, { useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { PillarBadge } from '../../components/ui/Primitives';
import {
  LifePillar,
  PillarMeta,
  TodoHorizon,
  TodoItem,
  TodoPriority,
} from '../../types/zeqon';
import { formatTime12h } from '../../../../shared/dateUtils';
import { HORIZONS, PRIORITY_META } from './todosMeta';

interface HorizonsListPanelProps {
  allTodos: TodoItem[];
  visibleTodos: TodoItem[];
  horizonFilter: TodoHorizon | 'all';
  statusFilter: 'all' | 'open' | 'done';
  query: string;
  pillarList: PillarMeta[];
  todayKey: string;
  onHorizonFilterChange: (h: TodoHorizon | 'all') => void;
  onStatusFilterChange: (s: 'all' | 'open' | 'done') => void;
  onQueryChange: (q: string) => void;
  onAddTodo: (todo: Omit<TodoItem, 'id' | 'done'>) => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodo: (id: string, patch: Partial<Omit<TodoItem, 'id'>>) => void;
  onReorderTodos: (sourceId: string, targetId: string) => void;
  onMoveTodo: (id: string, direction: 'up' | 'down', visibleIds?: string[]) => void;
  onDeleteTodo: (id: string) => void;
  onClearCompleted: (horizon?: TodoHorizon) => void;
  onOpenCalendarDate: (dateKey: string) => void;
}

export const HorizonsListPanel: React.FC<HorizonsListPanelProps> = ({
  allTodos,
  visibleTodos,
  horizonFilter,
  statusFilter,
  query,
  pillarList,
  todayKey,
  onHorizonFilterChange,
  onStatusFilterChange,
  onQueryChange,
  onAddTodo,
  onToggleTodo,
  onUpdateTodo,
  onReorderTodos,
  onMoveTodo,
  onDeleteTodo,
  onClearCompleted,
  onOpenCalendarDate,
}) => {
  const defaultPillar = pillarList[0]?.id ?? 'productivity';
  const [newTitle, setNewTitle] = useState('');
  const [newHorizon, setNewHorizon] = useState<TodoHorizon>('daily');
  const [newPriority, setNewPriority] = useState<TodoPriority>('medium');
  const [newPillar, setNewPillar] = useState<LifePillar>(defaultPillar);
  const [newDueDate, setNewDueDate] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editHorizon, setEditHorizon] = useState<TodoHorizon>('daily');
  const [editPriority, setEditPriority] = useState<TodoPriority>('medium');
  const [editPillar, setEditPillar] = useState<LifePillar>(defaultPillar);
  const [editDueDate, setEditDueDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [dragTodoId, setDragTodoId] = useState<string | null>(null);

  const totalDoneCount = allTodos.filter((t) => t.done).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const resolvedHorizon = horizonFilter !== 'all' ? horizonFilter : newHorizon;
    onAddTodo({
      title: newTitle.trim(),
      horizon: resolvedHorizon,
      priority: newPriority,
      pillar: newPillar,
      dueDate: newDueDate || (resolvedHorizon === 'daily' ? todayKey : undefined),
    });
    setNewTitle('');
    setNewDueDate('');
  };

  const startEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditHorizon(item.horizon);
    setEditPriority(item.priority);
    setEditPillar(item.pillar);
    setEditDueDate(item.dueDate ?? '');
    setEditTime(item.scheduledTime ?? '');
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
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <div className="neu-card rounded-2xl p-2 flex flex-wrap gap-1.5 items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onHorizonFilterChange('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors duration-100 ${
              horizonFilter === 'all'
                ? 'neu-card text-zeqon-accent'
                : 'text-zeqon-muted hover:text-zeqon-ink'
            }`}
          >
            All Horizons ({allTodos.filter((t) => !t.done).length})
          </button>
          {HORIZONS.map((h) => {
            const openCount = allTodos.filter((t) => t.horizon === h.id && !t.done).length;
            const active = horizonFilter === h.id;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => onHorizonFilterChange(h.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors duration-100 flex items-center gap-1.5 ${
                  active
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                <span>{h.label}</span>
                {openCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full neu-inset text-[10px] font-mono text-zeqon-ink">
                    {openCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pr-1">
          <span className="text-[11px] font-mono text-zeqon-muted">
            {totalDoneCount}/{allTodos.length} done
          </span>
          {totalDoneCount > 0 && (
            <button
              type="button"
              onClick={() =>
                onClearCompleted(horizonFilter === 'all' ? undefined : horizonFilter)
              }
              className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-danger"
            >
              Clear Completed
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="neu-card rounded-2xl p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={`Add a ${horizonFilter === 'all' ? newHorizon : horizonFilter} task...`}
          className="md:col-span-4 neu-inset rounded-xl px-3.5 py-2.5 text-sm text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none"
        />
        {horizonFilter === 'all' && (
          <select
            value={newHorizon}
            onChange={(e) => setNewHorizon(e.target.value as TodoHorizon)}
            className="md:col-span-2 neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink focus:outline-none"
          >
            {HORIZONS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
        )}
        <select
          value={newPriority}
          onChange={(e) => setNewPriority(e.target.value as TodoPriority)}
          className="md:col-span-2 neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink focus:outline-none"
        >
          <option value="high">High Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="low">Low Priority</option>
        </select>
        <select
          value={newPillar}
          onChange={(e) => setNewPillar(e.target.value as LifePillar)}
          className="md:col-span-2 neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink focus:outline-none"
        >
          {pillarList.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={newDueDate}
          onChange={(e) => setNewDueDate(e.target.value)}
          className={`${
            horizonFilter === 'all' ? 'md:col-span-1' : 'md:col-span-2'
          } neu-inset rounded-xl px-2.5 py-2.5 text-xs text-zeqon-ink focus:outline-none`}
          title="Optional date"
        />
        <button
          type="submit"
          className={`${
            horizonFilter === 'all' ? 'md:col-span-1' : 'md:col-span-2'
          } neu-action px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5`}
        >
          <GlossIcon name="plus" size={14} />
          Add
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="neu-inset rounded-xl p-1 flex items-center gap-1">
          {(['all', 'open', 'done'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onStatusFilterChange(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                statusFilter === s
                  ? 'neu-card text-zeqon-accent'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="neu-inset rounded-xl px-3 py-1.5 flex items-center gap-2 min-w-[210px]">
          <GlossIcon name="search" size={13} className="text-zeqon-subtle" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Filter tasks..."
            className="bg-transparent text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none flex-1"
          />
        </div>
      </div>

      <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-2">
        {visibleTodos.length === 0 ? (
          <div className="neu-inset rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-zeqon-muted">
              No tasks matching this view.
            </p>
            <p className="text-xs text-zeqon-subtle mt-1">
              Add a task above across Daily, Weekly, Monthly, Yearly, or Lifetime horizons.
            </p>
          </div>
        ) : (
          visibleTodos.map((item) => {
            const prio = PRIORITY_META[item.priority];
            const isDragging = dragTodoId === item.id;

            if (editingId === item.id) {
              return (
                <div
                  key={item.id}
                  className="neu-inset rounded-xl p-3 flex flex-wrap gap-2 items-center"
                >
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="flex-1 min-w-[200px] neu-card rounded-xl px-3 py-1.5 text-sm text-zeqon-ink focus:outline-none"
                  />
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
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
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
                  <input
                    type="date"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                    className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                  />
                  <input
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="neu-card rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={saveEdit}
                    className="neu-action px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="neu-btn px-3 py-1.5 rounded-lg text-xs text-zeqon-muted"
                  >
                    Cancel
                  </button>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => {
                  setDragTodoId(item.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.id);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const sourceId = dragTodoId || e.dataTransfer.getData('text/plain');
                  if (sourceId && sourceId !== item.id) {
                    onReorderTodos(sourceId, item.id);
                  }
                  setDragTodoId(null);
                }}
                onDragEnd={() => setDragTodoId(null)}
                className={`rounded-xl px-3.5 py-3 flex items-center justify-between gap-3 transition-[background-color,opacity] duration-150 ${
                  item.done ? 'neu-inset opacity-75' : 'neu-btn'
                } ${isDragging ? 'ring-1 ring-zeqon-accent opacity-60' : ''}`}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleTodo(item.id)}
                    aria-label={item.done ? 'Mark incomplete' : 'Mark complete'}
                    className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 active:scale-90 transition-[transform,background-color] duration-150 ${
                      item.done
                        ? 'bg-zeqon-accent text-zeqon-accent-ink'
                        : 'neu-inset text-transparent hover:text-zeqon-subtle'
                    }`}
                  >
                    <GlossIcon name="check" size={14} strokeWidth={15} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium truncate ${
                        item.done ? 'line-through text-zeqon-subtle' : 'text-zeqon-ink'
                      }`}
                    >
                      {item.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <PillarBadge pillar={item.pillar} />
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border ${prio.badgeClass}`}
                      >
                        {prio.label}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full neu-inset text-zeqon-muted">
                        {item.horizon}
                      </span>
                      {item.dueDate && (
                        <button
                          type="button"
                          onClick={() => onOpenCalendarDate(item.dueDate!)}
                          className="text-[10px] font-mono text-zeqon-accent hover:underline"
                        >
                          {item.dueDate}
                          {item.scheduledTime
                            ? ` • ${formatTime12h(item.scheduledTime)}`
                            : ''}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onMoveTodo(
                        item.id,
                        'up',
                        visibleTodos.map((t) => t.id)
                      )
                    }
                    className="neu-inset w-7 h-7 rounded-lg text-xs text-zeqon-muted hover:text-zeqon-ink"
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onMoveTodo(
                        item.id,
                        'down',
                        visibleTodos.map((t) => t.id)
                      )
                    }
                    className="neu-inset w-7 h-7 rounded-lg text-xs text-zeqon-muted hover:text-zeqon-ink"
                    title="Move down"
                  >
                    ↓
                  </button>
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
          })
        )}
      </div>
    </div>
  );
};
