import React, { useMemo, useState } from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import {
  LifePillar,
  TodoHorizon,
  TodoItem,
  TodoPriority,
} from '../../types/zeqon';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../../components/ui/Primitives';

const HORIZONS: Array<{
  id: TodoHorizon;
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    id: 'daily',
    label: 'Daily',
    shortLabel: 'Day',
    hint: 'Today’s focus & daily must-dos',
  },
  {
    id: 'weekly',
    label: 'Weekly',
    shortLabel: 'Week',
    hint: 'Must-ship tasks for this week',
  },
  {
    id: 'monthly',
    label: 'Monthly',
    shortLabel: 'Month',
    hint: 'Key deliverables this month',
  },
  {
    id: 'yearly',
    label: 'Yearly',
    shortLabel: 'Year',
    hint: 'Annual milestones & chapters',
  },
  {
    id: 'lifetime',
    label: 'Lifetime',
    shortLabel: 'Lifetime',
    hint: 'Long-horizon bucket list outcomes',
  },
];

const PRIORITY_META: Record<
  TodoPriority,
  { label: string; badgeClass: string; dotClass: string }
> = {
  high: {
    label: 'High',
    badgeClass: 'text-zeqon-warm bg-zeqon-warm/10 border-zeqon-warm/25',
    dotClass: 'bg-zeqon-warm',
  },
  medium: {
    label: 'Med',
    badgeClass: 'text-zeqon-accent bg-zeqon-accent/10 border-zeqon-accent/25',
    dotClass: 'bg-zeqon-accent',
  },
  low: {
    label: 'Low',
    badgeClass: 'text-zeqon-subtle bg-black/[0.04] dark:bg-white/[0.05] border-transparent',
    dotClass: 'bg-zeqon-subtle',
  },
};

export const TodosModule: React.FC = () => {
  const {
    state,
    pillarList,
    addTodo,
    toggleTodo,
    updateTodo,
    reorderTodos,
    moveTodo,
    deleteTodo,
    clearCompletedTodos,
  } = useZeqon();

  const [horizonFilter, setHorizonFilter] = useState<TodoHorizon | 'all'>('daily');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'done'>('all');
  const [query, setQuery] = useState('');

  // Quick-add form state
  const [newTitle, setNewTitle] = useState('');
  const [newHorizon, setNewHorizon] = useState<TodoHorizon>('daily');
  const [newPriority, setNewPriority] = useState<TodoPriority>('medium');
  const [newPillar, setNewPillar] = useState<LifePillar>(
    () => pillarList[0]?.id ?? 'productivity'
  );
  const [newDueDate, setNewDueDate] = useState('');

  // Drag state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editHorizon, setEditHorizon] = useState<TodoHorizon>('daily');
  const [editPriority, setEditPriority] = useState<TodoPriority>('medium');
  const [editPillar, setEditPillar] = useState<LifePillar>('productivity');
  const [editDueDate, setEditDueDate] = useState('');

  const todos = state.todos ?? [];

  const horizonCounts = useMemo(() => {
    const map: Record<TodoHorizon, { total: number; done: number; open: number }> = {
      daily: { total: 0, done: 0, open: 0 },
      weekly: { total: 0, done: 0, open: 0 },
      monthly: { total: 0, done: 0, open: 0 },
      yearly: { total: 0, done: 0, open: 0 },
      lifetime: { total: 0, done: 0, open: 0 },
    };
    todos.forEach((t) => {
      const bucket = map[t.horizon];
      if (!bucket) return;
      bucket.total += 1;
      if (t.done) bucket.done += 1;
      else bucket.open += 1;
    });
    return map;
  }, [todos]);

  const visibleTodos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return todos.filter((t) => {
      if (horizonFilter !== 'all' && t.horizon !== horizonFilter) return false;
      if (statusFilter === 'open' && t.done) return false;
      if (statusFilter === 'done' && !t.done) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [todos, horizonFilter, statusFilter, query]);

  const visibleIds = useMemo(
    () => visibleTodos.map((t) => t.id),
    [visibleTodos]
  );

  const doneCountInScope = visibleTodos.filter((t) => t.done).length;

  const handleSelectHorizonTab = (next: TodoHorizon | 'all') => {
    setHorizonFilter(next);
    if (next !== 'all') {
      setNewHorizon(next);
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addTodo({
      title: newTitle.trim(),
      horizon: newHorizon,
      priority: newPriority,
      pillar: pillarList.some((p) => p.id === newPillar)
        ? newPillar
        : pillarList[0]?.id ?? 'productivity',
      dueDate: newDueDate || undefined,
    });
    setNewTitle('');
    setNewDueDate('');
  };

  const startEdit = (t: TodoItem) => {
    setEditingId(t.id);
    setEditTitle(t.title);
    setEditHorizon(t.horizon);
    setEditPriority(t.priority);
    setEditPillar(t.pillar);
    setEditDueDate(t.dueDate ?? '');
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim()) return;
    updateTodo(editingId, {
      title: editTitle.trim(),
      horizon: editHorizon,
      priority: editPriority,
      pillar: editPillar,
      dueDate: editDueDate || undefined,
    });
    setEditingId(null);
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Execution Queue"
        title="To-Do List"
        subtitle="Organize tasks on a Weekly, Monthly, Yearly, and Lifetime basis. Drag rows or use arrows to prioritize freely."
        actions={
          doneCountInScope > 0 ? (
            <button
              type="button"
              onClick={() =>
                clearCompletedTodos(
                  horizonFilter === 'all' ? undefined : horizonFilter
                )
              }
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink flex items-center gap-1.5"
            >
              <GlossIcon name="trash" size={13} />
              Clear Completed ({doneCountInScope})
            </button>
          ) : undefined
        }
      />

      {/* 5-Horizon Overview Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-4">
        {HORIZONS.map((h) => {
          const stats = horizonCounts[h.id];
          const pct =
            stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
          const active = horizonFilter === h.id;
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => handleSelectHorizonTab(h.id)}
              className={`text-left rounded-2xl p-3.5 transition-[transform,box-shadow] duration-150 ${
                active
                  ? 'neu-card ring-1 ring-zeqon-accent/45'
                  : 'neu-card neu-card-hover'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-[10.5px] font-bold uppercase tracking-wider ${
                    active ? 'text-zeqon-accent' : 'text-zeqon-subtle'
                  }`}
                >
                  {h.label}
                </span>
                <span className="text-[11px] font-semibold text-zeqon-muted tabular-nums">
                  {stats.open} open
                </span>
              </div>
              <p className="text-lg font-bold text-zeqon-ink tabular-nums mb-2">
                {stats.done}/{stats.total} done
              </p>
              <ProgressTrack
                percent={pct}
                color={active ? 'var(--accent-primary)' : undefined}
                height="sm"
              />
            </button>
          );
        })}
      </div>

      {/* Filter & Quick-Add Controls */}
      <div className="liquid-glass rounded-2xl p-3.5 sm:p-4 mb-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectHorizonTab('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-100 ${
                horizonFilter === 'all'
                  ? 'neu-action'
                  : 'neu-btn text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              All ({todos.length})
            </button>
            {HORIZONS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => handleSelectHorizonTab(h.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors duration-100 ${
                  horizonFilter === h.id
                    ? 'neu-action'
                    : 'neu-btn text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                {h.label} ({horizonCounts[h.id].open})
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="neu-inset rounded-xl p-1 flex gap-1">
              {(['all', 'open', 'done'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold capitalize ${
                    statusFilter === st
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted hover:text-zeqon-ink'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="neu-inset rounded-xl px-3 py-1.5 flex items-center gap-2 w-44 sm:w-52">
              <GlossIcon
                name="search"
                size={13}
                className="text-zeqon-subtle flex-shrink-0"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter tasks..."
                className="w-full bg-transparent text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
              />
            </div>
          </div>
        </div>

        {/* Add Task Row */}
        <form
          onSubmit={handleAdd}
          className="pt-2 border-t border-black/5 dark:border-white/5 flex flex-wrap lg:flex-nowrap items-center gap-2"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={140}
            placeholder={`Add ${
              HORIZONS.find((h) => h.id === newHorizon)?.label.toLowerCase() ?? ''
            } task and press Enter...`}
            className="flex-1 min-w-[200px] neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
          />
          <select
            value={newHorizon}
            onChange={(e) => setNewHorizon(e.target.value as TodoHorizon)}
            className="neu-inset rounded-xl px-2.5 py-2 text-xs text-zeqon-ink outline-none"
            aria-label="Task time horizon"
          >
            {HORIZONS.map((h) => (
              <option key={h.id} value={h.id}>
                {h.label}
              </option>
            ))}
          </select>
          <select
            value={newPriority}
            onChange={(e) => setNewPriority(e.target.value as TodoPriority)}
            className="neu-inset rounded-xl px-2.5 py-2 text-xs text-zeqon-ink outline-none"
            aria-label="Task priority"
          >
            <option value="high">High Priority</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={newPillar}
            onChange={(e) => setNewPillar(e.target.value as LifePillar)}
            className="neu-inset rounded-xl px-2.5 py-2 text-xs text-zeqon-ink outline-none"
            aria-label="Task pillar"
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
            title="Optional target date"
            className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink outline-none"
          />
          <button
            type="submit"
            disabled={!newTitle.trim()}
            className="neu-action px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50"
          >
            <GlossIcon name="plus" size={13} />
            Add Task
          </button>
        </form>
      </div>

      {/* Task List */}
      <div className="neu-card rounded-2xl p-3 sm:p-4 space-y-2">
        {visibleTodos.length === 0 ? (
          <div className="neu-inset rounded-xl py-10 px-4 text-center space-y-1.5">
            <p className="text-sm font-semibold text-zeqon-ink">
              {todos.length === 0
                ? 'Your To-Do List is clean'
                : 'No matching tasks in this view'}
            </p>
            <p className="text-xs text-zeqon-muted max-w-md mx-auto">
              Add tasks above for Weekly sprints, Monthly deliverables, Yearly
              goals, or Lifetime bucket list items.
            </p>
          </div>
        ) : (
          visibleTodos.map((task, idx) => {
            const isEditing = editingId === task.id;
            const pMeta = PRIORITY_META[task.priority];
            const hMeta = HORIZONS.find((h) => h.id === task.horizon);

            return (
              <div
                key={task.id}
                draggable={!isEditing}
                onDragStart={(e) => {
                  if (isEditing) return;
                  setDraggedId(task.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', task.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggedId && draggedId !== task.id) {
                    setDragOverId(task.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === task.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const src = draggedId || e.dataTransfer.getData('text/plain');
                  if (src && src !== task.id) reorderTodos(src, task.id);
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`group rounded-xl px-3 py-2.5 transition-[background-color,border-color,opacity] duration-150 ${
                  task.done ? 'neu-inset opacity-80' : 'neu-btn'
                } ${
                  dragOverId === task.id
                    ? 'border-t-2 border-t-zeqon-accent'
                    : ''
                } ${draggedId === task.id ? 'opacity-50' : ''}`}
              >
                {isEditing ? (
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEdit();
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      autoFocus
                      className="flex-1 min-w-[180px] neu-inset rounded-lg px-2.5 py-1.5 text-xs text-zeqon-ink outline-none"
                    />
                    <select
                      value={editHorizon}
                      onChange={(e) =>
                        setEditHorizon(e.target.value as TodoHorizon)
                      }
                      className="neu-inset rounded-lg px-2 py-1.5 text-[11px] text-zeqon-ink outline-none"
                    >
                      {HORIZONS.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editPriority}
                      onChange={(e) =>
                        setEditPriority(e.target.value as TodoPriority)
                      }
                      className="neu-inset rounded-lg px-2 py-1.5 text-[11px] text-zeqon-ink outline-none"
                    >
                      <option value="high">High</option>
                      <option value="medium">Med</option>
                      <option value="low">Low</option>
                    </select>
                    <select
                      value={editPillar}
                      onChange={(e) =>
                        setEditPillar(e.target.value as LifePillar)
                      }
                      className="neu-inset rounded-lg px-2 py-1.5 text-[11px] text-zeqon-ink outline-none"
                    >
                      {pillarList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortLabel}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={editDueDate}
                      onChange={(e) => setEditDueDate(e.target.value)}
                      className="neu-inset rounded-lg px-2 py-1 text-[11px] text-zeqon-ink outline-none"
                    />
                    <button
                      type="button"
                      onClick={saveEdit}
                      className="neu-action px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1 text-zeqon-subtle hover:text-zeqon-ink"
                      title="Cancel"
                    >
                      <GlossIcon name="close" size={13} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="text-[10px] text-zeqon-subtle opacity-35 group-hover:opacity-90 cursor-grab active:cursor-grabbing select-none"
                        title="Drag to reorder"
                      >
                        ⋮⋮
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleTodo(task.id)}
                        aria-label={`Toggle ${task.title}`}
                        className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 active:scale-90 transition-[transform,background-color] duration-150 ${
                          task.done
                            ? 'bg-zeqon-accent text-white'
                            : 'neu-inset text-transparent hover:border-zeqon-accent'
                        }`}
                      >
                        {task.done && (
                          <GlossIcon name="check" size={12} strokeWidth={15} />
                        )}
                      </button>

                      <div className="min-w-0">
                        <p
                          className={`text-xs sm:text-[13px] font-medium truncate ${
                            task.done
                              ? 'line-through text-zeqon-subtle'
                              : 'text-zeqon-ink'
                          }`}
                        >
                          {task.title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-2 py-0.5 rounded-full neu-inset text-[9.5px] font-semibold uppercase tracking-wider text-zeqon-muted">
                            {hMeta?.shortLabel ?? task.horizon}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[9.5px] font-semibold inline-flex items-center gap-1 ${pMeta.badgeClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${pMeta.dotClass}`}
                            />
                            {pMeta.label}
                          </span>
                          <PillarBadge pillar={task.pillar} compact />
                          {task.dueDate && (
                            <span className="text-[10px] text-zeqon-subtle tabular-nums">
                              Due {task.dueDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTodo(task.id, 'up', visibleIds)}
                        className="px-1 py-0.5 rounded-md text-[11px] font-bold text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-ink disabled:opacity-15"
                        title="Move up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === visibleTodos.length - 1}
                        onClick={() => moveTodo(task.id, 'down', visibleIds)}
                        className="px-1 py-0.5 rounded-md text-[11px] font-bold text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-ink disabled:opacity-15"
                        title="Move down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(task)}
                        className="p-1.5 rounded-lg text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-accent"
                        title="Edit task"
                      >
                        <GlossIcon name="sliders" size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTodo(task.id)}
                        className="p-1.5 rounded-lg text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-red-500"
                        title="Delete task"
                      >
                        <GlossIcon name="trash" size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
