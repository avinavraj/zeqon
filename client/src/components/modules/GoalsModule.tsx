import React, { useState } from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import { LifePillar } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../ui/Primitives';

export const GoalsModule: React.FC = () => {
  const { state, pillarList, toggleMilestone, addGoal, deleteGoal } = useZeqon();
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [pillar, setPillar] = useState<LifePillar>(
    () => pillarList[0]?.id ?? 'physical'
  );
  const [targetDate, setTargetDate] = useState('2027-02-01');
  const [xpReward, setXpReward] = useState(250);
  const [milestonesText, setMilestonesText] = useState(
    'Define clear scope\nExecute 50% milestone\nShip final outcome'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addGoal({
      title: title.trim(),
      pillar: pillarList.some((p) => p.id === pillar)
        ? pillar
        : pillarList[0]?.id ?? 'physical',
      targetDate,
      xpReward: Number(xpReward) || 200,
      milestones: milestonesText.split('\n'),
    });
    setTitle('');
    setShowForm(false);
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="North Star"
        title="Goals & Milestones"
        subtitle="Break big life outcomes into verifiable checkpoints across Physical, Business, Skill, and Discipline."
        actions={
          <button
            onClick={() => setShowForm((v) => !v)}
            className="neu-btn px-4 py-2.5 rounded-2xl text-xs font-semibold text-zeqon-accent flex items-center gap-2"
          >
            <GlossIcon name="plus" size={15} />
            {showForm ? 'Close' : 'New Goal'}
          </button>
        }
      />

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="neu-card rounded-2xl p-4 sm:p-5 mb-4 grid grid-cols-1 md:grid-cols-12 gap-3.5"
        >
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Goal Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Reach $5k MRR or Run Half Marathon"
              className="w-full neu-inset rounded-2xl px-4 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Life Pillar
            </label>
            <select
              value={pillar}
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
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Target Date
            </label>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full neu-inset rounded-2xl px-3 py-2.5 text-xs text-zeqon-ink outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              XP Bounty
            </label>
            <input
              type="number"
              min={50}
              max={1000}
              value={xpReward}
              onChange={(e) => setXpReward(Number(e.target.value))}
              className="w-full neu-inset rounded-2xl px-3.5 py-2.5 text-sm text-zeqon-ink outline-none"
            />
          </div>

          <div className="md:col-span-9">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1.5">
              Milestones (one per line)
            </label>
            <textarea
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
        {state.goals.length === 0 && (
          <div className="lg:col-span-2 neu-card rounded-2xl p-8 text-center space-y-2.5">
            <p className="font-semibold tracking-tight text-lg text-zeqon-ink">
              No goals locked yet
            </p>
            <p className="text-xs text-zeqon-muted max-w-md mx-auto">
              Create your first milestone-driven goal across Physical, Skill, or
              Business pillars.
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

        {state.goals.map((goal) => {
          const doneCount = goal.milestones.filter((m) => m.done).length;
          const pct =
            goal.milestones.length > 0
              ? Math.round((doneCount / goal.milestones.length) * 100)
              : 0;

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
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zeqon-subtle">
                      <GlossIcon name="calendar" size={13} />
                      {goal.targetDate}
                    </span>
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

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full neu-inset text-xs font-semibold text-zeqon-ink tabular-nums">
                    +{goal.xpReward} XP
                  </span>
                  <button
                    onClick={() => deleteGoal(goal.id)}
                    className="p-1.5 text-zeqon-subtle hover:text-red-500"
                    title="Delete goal"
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
                          ? 'bg-zeqon-accent text-white'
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
            </div>
          );
        })}
      </div>
    </div>
  );
};
