import React, { useState } from 'react';
import { getRankTitle, useZeqon } from '../../context/ZeqonContext';
import { LifePillar, ModuleId, TodoHorizon } from '../../types/zeqon';
import {
  DistributionPieChart,
  WeeklyExecutionBarChart,
} from '../charts/DashboardCharts';
import { GlossIcon } from '../icons/GlossIcon';
import { ZeqonLogo } from '../icons/ZeqonLogo';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../ui/Primitives';

export const DashboardModule: React.FC<{
  onNavigate: (id: ModuleId) => void;
}> = ({ onNavigate }) => {
  const {
    state,
    pillars,
    userTotalXp,
    todayXpEarned,
    userStreak,
    squadLeaderboard,
    currentUserRank,
    detectedGaps,
    pillarScores,
    squadInfo,
    joinSquadByCode,
    createSquad,
    leaveSquad,
    toggleTodo,
    addTodo,
  } = useZeqon();

  const [pinnedPillar, setPinnedPillar] = useState<LifePillar | null>(null);
  const [todoHorizon, setTodoHorizon] = useState<TodoHorizon>('weekly');
  const [quickTodoTitle, setQuickTodoTitle] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [squadPanel, setSquadPanel] = useState<'create' | 'join' | null>(null);
  const [squadInput, setSquadInput] = useState('');
  const [squadBusy, setSquadBusy] = useState(false);
  const [squadErr, setSquadErr] = useState('');

  const rank = getRankTitle(userTotalXp);
  const allTodos = state.todos ?? [];
  const horizonTodos = allTodos.filter((t) => {
    const horizonMatch = t.horizon === todoHorizon;
    const pillarMatch = !pinnedPillar || t.pillar === pinnedPillar;
    return horizonMatch && pillarMatch;
  });
  const sortedHorizonTodos = [
    ...horizonTodos.filter((t) => !t.done),
    ...horizonTodos.filter((t) => t.done),
  ];
  const openCountForHorizon = (h: TodoHorizon) =>
    allTodos.filter((t) => t.horizon === h && !t.done).length;

  const handleQuickTodoAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTodoTitle.trim()) return;
    addTodo({
      title: quickTodoTitle.trim(),
      horizon: todoHorizon,
      priority: 'medium',
      pillar: pinnedPillar ?? 'productivity',
    });
    setQuickTodoTitle('');
  };
  const dailyPct = Math.min(
    100,
    Math.round((todayXpEarned / Math.max(1, state.settings.dailyXpTarget)) * 100)
  );
  const habitsDone = state.habits.filter((h) => h.completedToday).length;
  const leader = squadLeaderboard[0];
  const xpToFirst = Math.max(0, leader.totalXp - userTotalXp);
  const topGap = detectedGaps[0];
  const openSlots = Math.max(0, 4 - squadLeaderboard.length);
  const activeGoals = state.goals.filter((g) => g.status !== 'completed');
  const displayGoals = (activeGoals.length > 0 ? activeGoals : state.goals).slice(0, 3);
  const latestWorkout = state.workouts[0] ?? null;

  const handleCopyInvite = async () => {
    if (!squadInfo?.inviteCode || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(squadInfo.inviteCode);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const handleSquadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = squadInput.trim();
    if (!val || !squadPanel) return;
    setSquadErr('');
    setSquadBusy(true);
    try {
      if (squadPanel === 'create') {
        await createSquad(val);
      } else {
        await joinSquadByCode(val.toUpperCase());
      }
      setSquadInput('');
      setSquadPanel(null);
    } catch (err) {
      setSquadErr(err instanceof Error ? err.message : 'Could not update squad.');
    } finally {
      setSquadBusy(false);
    }
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Command Center"
        title={`Good momentum, ${state.settings.displayName}.`}
        subtitle="Track today’s non-negotiables, inspect weekly velocity, and climb the squad ladder."
        actions={
          <button
            onClick={() => onNavigate('workouts')}
            className="neu-action px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2"
          >
            <GlossIcon name="activity" size={15} />
            Log Practice
          </button>
        }
      />

      {/* Row 1: Compact Hero + Squad Ladder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
        <div className="xl:col-span-8 liquid-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2 max-w-md">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full neu-inset text-[10px] font-semibold uppercase tracking-wider text-zeqon-muted">
              <ZeqonLogo size={12} className="text-zeqon-accent" />
              Level {rank.level} • {rank.tier}
            </div>
            <h2 className="font-bold tracking-tight text-xl sm:text-2xl text-zeqon-ink leading-snug">
              {dailyPct >= 100
                ? 'Daily XP Target Locked.'
                : `${Math.max(
                  0,
                  state.settings.dailyXpTarget - todayXpEarned
                )} XP left to lock today’s target.`}
            </h2>
            <p className="text-xs text-zeqon-muted leading-relaxed">
              {!squadInfo
                ? 'Solo mode — join a squad by invite code or create one on the right.'
                : currentUserRank === 1
                ? 'You hold #1 in the squad right now. Defend your lead.'
                : `You’re #${currentUserRank} in ${state.settings.squadName} — ${xpToFirst} XP behind ${leader.name}.`}
            </p>
          </div>

          <div className="neu-card rounded-2xl p-4 min-w-[195px] flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Today’s Output
              </span>
              <GlossIcon name="chat-bolt" size={14} className="text-zeqon-warm" />
            </div>
            <div className="flex items-baseline gap-1.5 mb-2 tabular-nums">
              <span className="text-2xl font-bold tracking-tight text-zeqon-ink">
                {todayXpEarned}
              </span>
              <span className="text-[11px] font-semibold text-zeqon-subtle">
                / {state.settings.dailyXpTarget} XP
              </span>
            </div>
            <ProgressTrack
              percent={dailyPct}
              color="var(--accent-primary)"
              height="sm"
            />
            <div className="flex justify-between text-[10.5px] text-zeqon-muted mt-2 font-medium tabular-nums">
              <span>{dailyPct}%</span>
              <span>
                {habitsDone}/{state.habits.length} habits
              </span>
            </div>
          </div>
        </div>

        {/* Squad Ladder */}
        <div className="xl:col-span-4 neu-card rounded-2xl p-4 flex flex-col justify-between gap-2.5">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <GlossIcon name="trophy" size={15} className="text-zeqon-muted flex-shrink-0" />
                <h3 className="text-sm font-semibold text-zeqon-ink truncate">
                  {squadInfo?.name || 'Squad Ladder'}
                </h3>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSquadErr('');
                    setSquadInput('');
                    setSquadPanel((prev) => (prev ? null : 'create'));
                  }}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold transition-colors duration-75 ${squadPanel
                    ? 'neu-inset text-zeqon-accent'
                    : 'neu-btn text-zeqon-ink'
                    }`}
                >
                  {squadPanel ? 'Close' : '+ Squad'}
                </button>
                <button
                  onClick={() => onNavigate('leaderboard')}
                  className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent flex items-center gap-1"
                >
                  Board <GlossIcon name="arrow-right" size={13} />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              {squadLeaderboard.map((member, index) => {
                const isMe = member.isCurrentUser;
                return (
                  <div
                    key={member.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl transition-colors duration-75 ${isMe ? 'neu-highlight' : 'neu-inset'
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ${isMe
                          ? 'bg-white/20 text-white'
                          : index === 0
                            ? 'text-zeqon-warm'
                            : 'text-zeqon-subtle'
                          }`}
                      >
                        {index + 1}
                      </span>
                      {member.avatarUrl && (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="w-6 h-6 rounded-lg object-cover flex-shrink-0 border border-white/15"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`text-xs font-semibold truncate ${isMe ? 'text-white' : 'text-zeqon-ink'
                              }`}
                          >
                            {member.name}
                          </p>
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-white text-[9px] font-bold uppercase tracking-wider">
                              You
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-[10px] tabular-nums ${isMe ? 'text-white/75' : 'text-zeqon-subtle'
                            }`}
                        >
                          {member.streakDays}d streak
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums ${isMe ? 'text-white' : 'text-zeqon-ink'
                        }`}
                    >
                      {member.totalXp.toLocaleString()} XP
                    </span>
                  </div>
                );
              })}

              {openSlots > 0 && !squadPanel && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.015] dark:bg-white/[0.015]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-zeqon-ink">
                      {openSlots} open {openSlots === 1 ? 'slot' : 'slots'} in squad
                    </p>
                    <p className="text-[10px] text-zeqon-subtle">
                      Invite up to 3 teammates or join theirs
                    </p>
                  </div>
                  {squadInfo?.inviteCode ? (
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="neu-btn px-2.5 py-1 rounded-lg text-[10.5px] font-mono font-bold tracking-wider text-zeqon-accent flex-shrink-0"
                      title="Copy invite code"
                    >
                      {copiedInvite ? 'Copied!' : squadInfo.inviteCode}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSquadPanel('create')}
                      className="neu-action px-2.5 py-1 rounded-lg text-[10.5px] font-semibold flex-shrink-0"
                    >
                      Create
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {squadPanel && (
            <form
              onSubmit={handleSquadSubmit}
              className="neu-inset rounded-xl p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex gap-1">
                  {(['create', 'join'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setSquadPanel(mode);
                        setSquadInput('');
                        setSquadErr('');
                      }}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold capitalize ${squadPanel === mode
                        ? 'neu-card text-zeqon-accent'
                        : 'text-zeqon-muted'
                        }`}
                    >
                      {mode === 'create' ? 'Create Squad' : 'Join Code'}
                    </button>
                  ))}
                </div>
                {squadInfo?.inviteCode && (
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="text-[10px] font-mono font-semibold text-zeqon-muted hover:text-zeqon-accent"
                  >
                    {copiedInvite ? 'Copied!' : `Code: ${squadInfo.inviteCode}`}
                  </button>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={squadInput}
                  onChange={(e) =>
                    setSquadInput(
                      squadPanel === 'join'
                        ? e.target.value.toUpperCase()
                        : e.target.value
                    )
                  }
                  placeholder={
                    squadPanel === 'create'
                      ? 'New squad name (e.g. Dawn Crew)'
                      : '8-char invite code'
                  }
                  maxLength={squadPanel === 'join' ? 12 : 50}
                  className="flex-1 min-w-0 bg-transparent border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-1 focus:ring-zeqon-accent/40"
                />
                <button
                  type="submit"
                  disabled={squadBusy || !squadInput.trim()}
                  className="neu-action px-3 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-50"
                >
                  {squadBusy
                    ? '...'
                    : squadPanel === 'create'
                      ? 'Create'
                      : 'Join'}
                </button>
              </div>
              {squadErr && (
                <p className="text-[10.5px] text-zeqon-warm font-medium">
                  {squadErr}
                </p>
              )}
              {squadInfo && (
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    disabled={squadBusy}
                    onClick={async () => {
                      setSquadBusy(true);
                      setSquadErr('');
                      try {
                        await leaveSquad();
                        setSquadPanel(null);
                      } catch (err) {
                        setSquadErr(
                          err instanceof Error
                            ? err.message
                            : 'Could not leave squad.'
                        );
                      } finally {
                        setSquadBusy(false);
                      }
                    }}
                    className="text-[10.5px] font-semibold text-zeqon-warm hover:underline disabled:opacity-50"
                  >
                    Leave Current Squad
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      {/* Row 2: Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
        <div className="neu-card neu-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-zeqon-subtle mb-1">
            <span className="font-semibold">Total XP</span>
            <GlossIcon name="sparkles" size={14} className="text-zeqon-muted" />
          </div>
          <p className="text-xl font-bold text-zeqon-ink tabular-nums">
            {userTotalXp.toLocaleString()}
          </p>
          <p className="text-[10.5px] text-zeqon-muted font-medium mt-0.5">
            Level {rank.level} • {rank.tier}
          </p>
        </div>

        <div className="neu-card neu-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-zeqon-subtle mb-1">
            <span className="font-semibold">Active Streak</span>
            <GlossIcon name="clock" size={14} className="text-zeqon-warm" />
          </div>
          <p className="text-xl font-bold text-zeqon-ink tabular-nums">
            {userStreak} Days
          </p>
          <p className="text-[10.5px] text-zeqon-muted mt-0.5">
            Keep 2+ habits daily
          </p>
        </div>

        <div className="neu-card neu-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-zeqon-subtle mb-1">
            <span className="font-semibold">Sessions Logged</span>
            <GlossIcon name="activity" size={14} className="text-zeqon-muted" />
          </div>
          <p className="text-xl font-bold text-zeqon-ink tabular-nums">
            {state.workouts.length}
          </p>
          <p className="text-[10.5px] text-zeqon-muted mt-0.5 tabular-nums">
            {state.workouts.reduce((s, w) => s + w.durationMin, 0)} total mins
          </p>
        </div>

        <div className="neu-card neu-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-zeqon-subtle mb-1">
            <span className="font-semibold">Active Gaps</span>
            <GlossIcon name="chart-line" size={14} className="text-zeqon-muted" />
          </div>
          <p className="text-xl font-bold text-zeqon-ink tabular-nums">
            {detectedGaps.length}
          </p>
          <button
            onClick={() => onNavigate('gaps')}
            className="text-[10.5px] text-zeqon-accent font-semibold mt-0.5 hover:underline"
          >
            Inspect leaks →
          </button>
        </div>
      </div>

      {/* Row 3: Interactive Bar Chart & Pie Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4">
        <div className="lg:col-span-7">
          <WeeklyExecutionBarChart
            habits={state.habits}
            dailyTarget={state.settings.dailyXpTarget}
          />
        </div>
        <div className="lg:col-span-5">
          <DistributionPieChart
            pillarScores={pillarScores}
            activePillars={state.settings.activePillars}
            pinnedPillar={pinnedPillar}
            onTogglePin={setPinnedPillar}
          />
        </div>
      </div>

      {/* Row 4: Execution Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 neu-card rounded-2xl p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  To-Do List
                </h3>
                {pinnedPillar && pillars[pinnedPillar] && (
                  <button
                    type="button"
                    onClick={() => setPinnedPillar(null)}
                    className="px-2 py-0.5 rounded-full neu-inset text-[10px] font-semibold text-zeqon-accent"
                  >
                    {pillars[pinnedPillar].shortLabel} ×
                  </button>
                )}
              </div>
              <button
                onClick={() => onNavigate('todos')}
                className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent"
              >
                Open List ({allTodos.filter((t) => !t.done).length})
              </button>
            </div>

            {/* Horizon Switcher */}
            <div className="neu-inset rounded-xl p-1 grid grid-cols-4 gap-1 mb-2.5">
              {(
                [
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'yearly', label: 'Yearly' },
                  { id: 'lifetime', label: 'Lifetime' },
                ] as const
              ).map((h) => {
                const openCnt = openCountForHorizon(h.id);
                const active = todoHorizon === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setTodoHorizon(h.id)}
                    className={`py-1 px-1.5 rounded-lg text-[10.5px] font-semibold transition-colors duration-100 truncate ${
                      active
                        ? 'neu-card text-zeqon-accent'
                        : 'text-zeqon-muted hover:text-zeqon-ink'
                    }`}
                  >
                    {h.label}
                    {openCnt > 0 ? ` (${openCnt})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              {sortedHorizonTodos.length === 0 ? (
                <div className="neu-inset rounded-xl p-4 text-center space-y-1.5">
                  <p className="text-xs text-zeqon-muted">
                    No {todoHorizon} tasks
                    {pinnedPillar && pillars[pinnedPillar]
                      ? ` in ${pillars[pinnedPillar].label}`
                      : ''}{' '}
                    yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('todos')}
                    className="text-[11px] font-semibold text-zeqon-accent hover:underline"
                  >
                    Open full To-Do planner →
                  </button>
                </div>
              ) : (
                sortedHorizonTodos.slice(0, 5).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => toggleTodo(task.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left transition-[background-color,opacity] duration-150 ${
                      task.done ? 'neu-inset opacity-80' : 'neu-btn'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 active:scale-90 transition-[transform,background-color] duration-150 ${
                          task.done
                            ? 'bg-zeqon-accent text-white'
                            : 'neu-inset text-transparent'
                        }`}
                      >
                        {task.done && (
                          <GlossIcon name="check" size={13} strokeWidth={15} />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-medium truncate ${
                            task.done
                              ? 'line-through text-zeqon-subtle'
                              : 'text-zeqon-ink'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-[10px] text-zeqon-subtle capitalize">
                          {pillars[task.pillar]?.label ?? 'General'} •{' '}
                          {task.priority}
                          {task.dueDate ? ` • ${task.dueDate}` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider ml-2 flex-shrink-0 ${
                        task.priority === 'high'
                          ? 'text-zeqon-warm'
                          : 'text-zeqon-subtle'
                      }`}
                    >
                      {task.priority}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          <form onSubmit={handleQuickTodoAdd} className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={quickTodoTitle}
              onChange={(e) => setQuickTodoTitle(e.target.value)}
              maxLength={140}
              placeholder={`Quick add ${todoHorizon} task...`}
              className="flex-1 min-w-0 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none"
            />
            <button
              type="submit"
              disabled={!quickTodoTitle.trim()}
              className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold flex-shrink-0 disabled:opacity-50"
            >
              Add
            </button>
          </form>
        </div>

        <div className="lg:col-span-4 neu-card rounded-2xl p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <GlossIcon name="compass" size={15} className="text-zeqon-muted" />
                <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  Active Goals
                </h3>
              </div>
              <button
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent"
              >
                All Goals ({state.goals.length})
              </button>
            </div>

            {displayGoals.length === 0 ? (
              <div className="neu-inset rounded-xl p-4 text-center space-y-2">
                <p className="text-xs text-zeqon-muted">
                  No milestones underway yet. Lock a clear target with checkpoints.
                </p>
                <button
                  onClick={() => onNavigate('goals')}
                  className="neu-action px-3.5 py-1.5 rounded-xl text-[11px] font-semibold"
                >
                  Create Goal
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {displayGoals.map((goal) => {
                  const doneMs = goal.milestones.filter((m) => m.done).length;
                  const totalMs = Math.max(1, goal.milestones.length);
                  const pct = Math.round((doneMs / totalMs) * 100);
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => onNavigate('goals')}
                      className="w-full text-left neu-inset rounded-xl px-3 py-2.5 hover:opacity-95 transition-opacity duration-75"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-zeqon-ink truncate">
                          {goal.title}
                        </span>
                        <PillarBadge pillar={goal.pillar} compact />
                      </div>
                      <ProgressTrack
                        percent={pct}
                        color="var(--accent-primary)"
                        height="sm"
                      />
                      <div className="flex items-center justify-between text-[10px] text-zeqon-subtle mt-1.5 tabular-nums">
                        <span>
                          {doneMs}/{goal.milestones.length} milestones
                        </span>
                        <span>+{goal.xpReward} XP</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="liquid-glass rounded-2xl p-4 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zeqon-warm">
                  Priority Gap
                </span>
                {topGap && <PillarBadge pillar={topGap.pillar} compact />}
              </div>
              {topGap ? (
                <>
                  <h4 className="text-sm font-semibold text-zeqon-ink mb-1">
                    {topGap.title}
                  </h4>
                  <p className="text-xs text-zeqon-muted leading-relaxed">
                    {topGap.suggestedFix}
                  </p>
                </>
              ) : (
                <p className="text-xs text-zeqon-accent font-semibold">
                  Zero critical leaks detected today.
                </p>
              )}
            </div>
            <button
              onClick={() => onNavigate('gaps')}
              className="mt-3 w-full neu-btn py-2 rounded-xl text-xs font-semibold text-zeqon-ink"
            >
              Open Gaps Engine
            </button>
          </div>

          <div className="neu-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zeqon-subtle flex items-center gap-1.5">
                <GlossIcon
                  name="activity"
                  size={14}
                  className="text-zeqon-muted"
                />
                Latest Practice
              </span>
              <button
                onClick={() => onNavigate('workouts')}
                className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent"
              >
                Log
              </button>
            </div>
            {latestWorkout ? (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-zeqon-ink truncate">
                  {latestWorkout.title}
                </p>
                <p className="text-[10.5px] text-zeqon-muted capitalize tabular-nums">
                  {latestWorkout.category} • {latestWorkout.durationMin} min • +
                  {latestWorkout.xpEarned} XP
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-zeqon-muted">
                  No Yoga or Calisthenics session logged yet.
                </p>
                <button
                  onClick={() => onNavigate('workouts')}
                  className="w-full neu-btn py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink"
                >
                  Log First Session
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
