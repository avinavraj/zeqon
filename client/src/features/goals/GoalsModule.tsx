import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  addDaysToKey,
  formatMonthKeyLabel,
} from '../../../../shared/dateUtils';
import { useClock } from '../../hooks/useClock';
import {
  FIXED_GOAL_XP,
  FIXED_MILESTONE_XP,
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { Goal, GoalMilestone, LifePillar } from '../../types/zeqon';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { MonthNavigator } from '../../components/ui/MonthNavigator';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../../components/ui/Primitives';

export const GoalsModule: React.FC = () => {
  const { state, pillarList } = useZeqonData();
  const { toggleMilestone, addGoal, updateGoal, deleteGoal } = useZeqonActions();
  const { todayKey, currentMonthKey } = useClock();
  const defaultTargetDate = useMemo(
    () => addDaysToKey(todayKey, 30),
    [todayKey]
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const prevMonthKeyRef = useRef(currentMonthKey);
  useEffect(() => {
    if (prevMonthKeyRef.current !== currentMonthKey) {
      const prev = prevMonthKeyRef.current;
      prevMonthKeyRef.current = currentMonthKey;
      setSelectedMonth((curr) => (curr === prev ? currentMonthKey : curr));
    }
  }, [currentMonthKey]);
  const [showForm, setShowForm] = useState(false);
  const prevShowFormRef = useRef(false);

  const monthGoals = useMemo(
    () =>
      state.goals.filter(
        (g) => (g.monthKey || EPOCH_MONTH_KEY) === selectedMonth
      ),
    [state.goals, selectedMonth]
  );

  const [title, setTitle] = useState('');
  const [pillar, setPillar] = useState<LifePillar>(
    () => pillarList[0]?.id ?? 'physical'
  );
  const [targetDate, setTargetDate] = useState<string>(defaultTargetDate);
  useEffect(() => {
    if (showForm && !prevShowFormRef.current) {
      setTargetDate(defaultTargetDate);
    }
    prevShowFormRef.current = showForm;
  }, [showForm, defaultTargetDate]);
  const [milestonesText, setMilestonesText] = useState(
    'Define clear scope\nExecute 50% milestone\nShip final outcome'
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPillar, setEditPillar] = useState<LifePillar>('physical');
  const [editDate, setEditDate] = useState('');
  const [editMilestones, setEditMilestones] = useState<GoalMilestone[]>([]);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');

  const effectivePillar = pillarList.some((p) => p.id === pillar)
    ? pillar
    : pillarList[0]?.id ?? 'physical';
  const effectiveEditPillar = pillarList.some((p) => p.id === editPillar)
    ? editPillar
    : pillarList[0]?.id ?? 'physical';

  const startEdit = (goal: Goal) => {
    setEditingId(goal.id);
    setEditTitle(goal.title);
    setEditPillar(
      pillarList.some((p) => p.id === goal.pillar)
        ? goal.pillar
        : pillarList[0]?.id ?? 'physical'
    );
    setEditDate(goal.targetDate);
    setEditMilestones(goal.milestones.map((m) => ({ ...m })));
    setNewMilestoneTitle('');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editTitle.trim() || !editDate) return;
    const cleanedExisting = editMilestones
      .map((m) => ({ ...m, title: m.title.trim().slice(0, 100) }))
      .filter((m) => m.title.length > 0);
    const pendingExtra =
      newMilestoneTitle.trim() && cleanedExisting.length < 30
        ? [
            ...cleanedExisting,
            {
              id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: newMilestoneTitle.trim().slice(0, 100),
              done: false,
            },
          ]
        : cleanedExisting;
    updateGoal(editingId, {
      title: editTitle.trim().slice(0, 100),
      pillar: effectiveEditPillar,
      targetDate: editDate,
      milestones: pendingExtra.slice(0, 30),
    });
    setEditingId(null);
    setNewMilestoneTitle('');
  };

  const handleAppendMilestone = () => {
    const clean = newMilestoneTitle.trim().slice(0, 100);
    if (!clean) return;
    setEditMilestones((prev) => [
      ...prev,
      {
        id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: clean,
        done: false,
      },
    ]);
    setNewMilestoneTitle('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addGoal({
      title: title.trim(),
      pillar: effectivePillar,
      targetDate,
      milestones: milestonesText.split('\n'),
      monthKey: selectedMonth,
    });
    setTitle('');
    setTargetDate(defaultTargetDate);
    setShowForm(false);
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="North Star"
        title="Goals & Milestones"
        subtitle="Break big life outcomes into verifiable checkpoints across Physical, Career, Skill, and Discipline."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MonthNavigator
              monthKey={selectedMonth}
              onChange={(next) => {
                setSelectedMonth(next);
                setEditingId(null);
              }}
            />
            <button
              onClick={() => setShowForm((v) => !v)}
              className="neu-btn px-4 py-2 rounded-xl text-xs font-semibold text-zeqon-accent flex items-center gap-2"
            >
              <GlossIcon name="plus" size={15} />
              {showForm ? 'Close' : 'New Goal'}
            </button>
          </div>
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="neu-card rounded-2xl p-4 sm:p-5 mb-4 grid grid-cols-1 md:grid-cols-12 gap-3.5"
        >
          <div className="md:col-span-5">
            <label htmlFor="goal-title-input" className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Goal Title
            </label>
            <input
              id="goal-title-input"
              name="goalTitle"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Reach $5k MRR or Run Half Marathon"
              className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="goal-pillar-select" className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Life Pillar
            </label>
            <select
              id="goal-pillar-select"
              name="goalPillar"
              value={effectivePillar}
              onChange={(e) => setPillar(e.target.value as LifePillar)}
              className="w-full neu-inset rounded-2xl px-3.5 py-2.5 text-sm text-zeqon-ink outline-none"
            >
              {pillarList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="goal-target-date" className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Target Date
            </label>
            <input
              id="goal-target-date"
              name="goalTargetDate"
              type="date"
              required
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full neu-inset rounded-2xl px-3 py-2.5 text-xs text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Fixed Bounty
            </label>
            <div
              title={`+${FIXED_MILESTONE_XP} XP per milestone + ${FIXED_GOAL_XP} XP on completion`}
              className="w-full neu-inset rounded-2xl px-3.5 py-2.5 text-xs font-semibold text-zeqon-accent tabular-nums"
            >
              +{FIXED_GOAL_XP} XP
            </div>
          </div>

          <div className="md:col-span-9">
            <label htmlFor="goal-milestones-input" className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Milestones (one per line)
            </label>
            <textarea
              id="goal-milestones-input"
              name="goalMilestones"
              rows={3}
              value={milestonesText}
              onChange={(e) => setMilestonesText(e.target.value)}
              className="w-full neu-inset rounded-2xl px-4 py-2.5 text-xs text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3 flex items-end">
            <button
              type="submit"
              className="w-full py-3 rounded-2xl text-xs font-bold neu-action"
            >
              Lock Goal
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {monthGoals.length === 0 && (
          <div className="lg:col-span-2 neu-card rounded-2xl p-8 text-center space-y-2.5">
            <p className="font-semibold tracking-tight text-lg text-zeqon-ink">
              No goals locked for {formatMonthKeyLabel(selectedMonth)}
            </p>
            <p className="text-xs text-zeqon-muted max-w-md mx-auto">
              Goals are isolated per month so previous months keep their exact
              record and XP history.
            </p>
            <button
              onClick={() => setShowForm(true)}
              className="neu-action px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <GlossIcon name="plus" size={14} />
              Create First Goal
            </button>
          </div>
        )}

        {monthGoals.map((goal) => {
          const isEditing = editingId === goal.id;
          const doneCount = goal.milestones.filter((m) => m.done).length;
          const pct =
            goal.milestones.length > 0
              ? Math.round((doneCount / goal.milestones.length) * 100)
              : 0;

          if (isEditing) {
            return (
              <form
                key={goal.id}
                onSubmit={handleSaveEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setEditingId(null);
                }}
                className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zeqon-accent">
                    Edit Goal &amp; Deadline
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="p-1 text-zeqon-subtle hover:text-zeqon-ink"
                    title="Cancel editing"
                    aria-label="Cancel editing"
                  >
                    <GlossIcon name="close" size={14} />
                  </button>
                </div>

                <div>
                  <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                    Goal Title
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full neu-inset rounded-xl px-3.5 py-2 text-sm text-zeqon-ink outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                      Life Pillar
                    </label>
                    <select
                      value={effectiveEditPillar}
                      onChange={(e) =>
                        setEditPillar(e.target.value as LifePillar)
                      }
                      className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
                    >
                      {pillarList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                      Deadline (Target Date)
                    </label>
                    <input
                      type="date"
                      required
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                    Milestones
                  </label>
                  {editMilestones.map((ms, idx) => (
                    <div key={ms.id} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditMilestones((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, done: !m.done } : m
                            )
                          )
                        }
                        aria-label={`Toggle milestone ${ms.title}`}
                        className={`w-5 h-5 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          ms.done
                            ? 'bg-zeqon-accent text-zeqon-accent-ink'
                            : 'neu-inset text-transparent'
                        }`}
                      >
                        {ms.done && (
                          <GlossIcon name="check" size={12} strokeWidth={15} />
                        )}
                      </button>
                      <input
                        type="text"
                        value={ms.title}
                        onChange={(e) =>
                          setEditMilestones((prev) =>
                            prev.map((m, i) =>
                              i === idx ? { ...m, title: e.target.value } : m
                            )
                          )
                        }
                        placeholder="Milestone title"
                        className="flex-1 min-w-0 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditMilestones((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="p-1 text-zeqon-subtle hover:text-red-500"
                        title="Remove milestone"
                        aria-label="Remove milestone"
                      >
                        <GlossIcon name="close" size={13} />
                      </button>
                    </div>
                  ))}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newMilestoneTitle}
                      onChange={(e) => setNewMilestoneTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAppendMilestone();
                        }
                      }}
                      placeholder="Add milestone..."
                      className="flex-1 min-w-0 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAppendMilestone}
                      disabled={!newMilestoneTitle.trim()}
                      className="neu-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink disabled:opacity-50"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/5 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="neu-action px-4 py-2 rounded-xl text-xs font-bold"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            );
          }

          return (
            <div
              key={goal.id}
              className={`rounded-2xl p-4 sm:p-5 transition-colors duration-100 ${
                goal.status === 'completed'
                  ? 'liquid-glass'
                  : 'neu-card neu-card-hover'
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <PillarBadge pillar={goal.pillar} />
                    <button
                      type="button"
                      onClick={() => startEdit(goal)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-zeqon-subtle hover:text-zeqon-accent transition-colors duration-75"
                      title="Edit deadline & goal"
                    >
                      <GlossIcon name="calendar" size={13} />
                      {goal.targetDate}
                    </button>
                    {goal.status === 'completed' && (
                      <span className="px-2.5 py-0.5 rounded-full neu-inset text-zeqon-accent text-[11px] font-bold">
                        Completed
                      </span>
                    )}
                  </div>
                  <h3 className="font-semibold tracking-tight text-lg text-zeqon-ink">
                    {goal.title}
                  </h3>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="px-3 py-1 rounded-full neu-inset text-xs font-semibold text-zeqon-ink tabular-nums">
                    +{goal.xpReward} XP
                  </span>
                  <button
                    type="button"
                    onClick={() => startEdit(goal)}
                    className="p-1.5 text-zeqon-subtle hover:text-zeqon-accent"
                    title="Edit goal & deadline"
                    aria-label={`Edit ${goal.title}`}
                  >
                    <GlossIcon name="sliders" size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteGoal(goal.id)}
                    className="p-1.5 text-zeqon-subtle hover:text-red-500"
                    title="Delete goal"
                    aria-label={`Delete ${goal.title}`}
                  >
                    <GlossIcon name="trash" size={15} />
                  </button>
                </div>
              </div>

              <div className="mb-4">
                <div className="flex justify-between text-xs font-semibold mb-1.5">
                  <span className="text-zeqon-muted flex items-center gap-1.5">
                    <GlossIcon name="compass" size={14} />
                    {doneCount} of {goal.milestones.length} milestones
                  </span>
                  <span className="text-zeqon-ink tabular-nums">{pct}%</span>
                </div>
                <ProgressTrack percent={pct} />
              </div>

              <div className="space-y-2">
                {goal.milestones.map((ms) => (
                  <button
                    key={ms.id}
                    onClick={() => toggleMilestone(goal.id, ms.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-left text-xs font-medium transition-colors duration-75 ${
                      ms.done ? 'neu-inset text-zeqon-subtle' : 'neu-btn text-zeqon-ink'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        ms.done
                          ? 'bg-zeqon-accent text-zeqon-accent-ink'
                          : 'neu-inset text-transparent'
                      }`}
                    >
                      {ms.done && (
                        <GlossIcon name="check" size={13} strokeWidth={15} />
                      )}
                    </span>
                    <span className={ms.done ? 'line-through' : ''}>
                      {ms.title}
                    </span>
                  </button>
                ))}
              </div>

              {(() => {
                const linkedHabits = state.habits.filter((h) => h.goalId === goal.id);
                const linkedTodos = (state.todos ?? []).filter((t) => t.goalId === goal.id);
                const linkedBench = state.benchmarks.filter((b) => b.goalId === goal.id);
                if (
                  linkedHabits.length === 0 &&
                  linkedTodos.length === 0 &&
                  linkedBench.length === 0
                ) {
                  return null;
                }
                return (
                  <div className="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-wrap gap-1.5">
                    {linkedHabits.map((h) => (
                      <span
                        key={h.id}
                        className="neu-inset rounded-lg px-2 py-1 text-[10px] font-semibold text-zeqon-accent"
                      >
                        Habit: {h.title} ({h.streak}d)
                      </span>
                    ))}
                    {linkedTodos.map((t) => (
                      <span
                        key={t.id}
                        className={`neu-inset rounded-lg px-2 py-1 text-[10px] font-semibold ${
                          t.done ? 'text-zeqon-subtle line-through' : 'text-zeqon-muted'
                        }`}
                      >
                        Task: {t.title}
                      </span>
                    ))}
                    {linkedBench.map((b) => (
                      <span
                        key={b.id}
                        className="neu-inset rounded-lg px-2 py-1 text-[10px] font-semibold text-zeqon-warm"
                      >
                        Target: {b.current}/{b.target} {b.unit}
                      </span>
                    ))}
                  </div>
                );
              })()}
            </div>
          );
        })}
      </div>
    </div>
  );
};
