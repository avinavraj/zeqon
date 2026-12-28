import React, { useEffect, useState } from 'react';
import { getRankTitle, useZeqon } from '../../app/providers/ZeqonContext';
import { LifePillar, ModuleId, TodoHorizon } from '../../types/zeqon';
import {
  DistributionPieChart,
  WeeklyExecutionBarChart,
} from './DashboardCharts';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../../components/ui/Primitives';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  formatMonthKeyLabel,
  monthKeyFromDate,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';

export const DashboardModule: React.FC<{
  onNavigate: (id: ModuleId) => void;
}> = ({ onNavigate }) => {
  const {
    state,
    pillars,
    userTotalXp,
    userStreak,
    squadLeaderboard,
    detectedGaps,
    pillarScores,
    squadInfo,
    joinSquadByCode,
    createSquad,
    leaveSquad,
    toggleTodo,
    addTodo,
    refreshSquad,
  } = useZeqon();

  useEffect(() => {
    void refreshSquad();
  }, [refreshSquad]);

  const [pinnedPillar, setPinnedPillar] = useState<LifePillar | null>(null);
  const [todoHorizon, setTodoHorizon] = useState<TodoHorizon>('daily');
  const [quickTodoTitle, setQuickTodoTitle] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [squadPanel, setSquadPanel] = useState<'create' | 'join' | null>(null);
  const [squadInput, setSquadInput] = useState('');
  const [squadBusy, setSquadBusy] = useState(false);
  const [squadErr, setSquadErr] = useState('');

  const rank = getRankTitle(userTotalXp);
  const todayKey = toDateKey();
  const currentMonthKey = toMonthKey();
  const allTodos = state.todos ?? [];
  const currentMonthHabits = state.habits.filter(
    (h) => (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
  );
  const currentMonthGoals = state.goals.filter(
    (g) => (g.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
  );
  const currentMonthWorkouts = state.workouts.filter((w) =>
    w.dateISO.startsWith(currentMonthKey)
  );
  const matchesDashboardHorizon = (t: (typeof allTodos)[number], h: TodoHorizon) => {
    if (t.horizon !== h) return false;
    if (h === 'daily') {
      return !t.dueDate || t.dueDate === todayKey;
    }
    const mk =
      t.monthKey || (t.dueDate ? monthKeyFromDate(t.dueDate) : EPOCH_MONTH_KEY);
    return mk === currentMonthKey;
  };
  const horizonTodos = allTodos.filter((t) => {
    const horizonMatch = matchesDashboardHorizon(t, todoHorizon);
    const pillarMatch = !pinnedPillar || t.pillar === pinnedPillar;
    return horizonMatch && pillarMatch;
  });
  const byTimeOrder = (a: (typeof allTodos)[number], b: (typeof allTodos)[number]) =>
    (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99');
  const sortedHorizonTodos = [
    ...horizonTodos.filter((t) => !t.done).sort(byTimeOrder),
    ...horizonTodos.filter((t) => t.done).sort(byTimeOrder),
  ];
  const openCountForHorizon = (h: TodoHorizon) =>
    allTodos.filter((t) => matchesDashboardHorizon(t, h) && !t.done).length;

  const handleQuickTodoAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTodoTitle.trim()) return;
    addTodo({
      title: quickTodoTitle.trim(),
      horizon: todoHorizon,
      priority: 'medium',
      pillar: pinnedPillar ?? 'productivity',
      dueDate: todoHorizon === 'daily' ? todayKey : undefined,
      monthKey: currentMonthKey,
    });
    setQuickTodoTitle('');
  };
  const topGap = detectedGaps[0];
  const openSlots = Math.max(0, 4 - squadLeaderboard.length);
  const activeGoals = currentMonthGoals.filter((g) => g.status !== 'completed');
  const displayGoals = (
    activeGoals.length > 0 ? activeGoals : currentMonthGoals
  ).slice(0, 3);
  const latestWorkout = currentMonthWorkouts[0] ?? null;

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
        subtitle={`Track ${formatMonthKeyLabel(currentMonthKey)} non-negotiables, inspect weekly velocity, and climb the squad ladder.`}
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

      {/* Row 1: To-Do List + Active Goals + Squad Ladder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4">
        <div className="lg:col-span-6 xl:col-span-4 neu-card rounded-2xl p-4 flex flex-col justify-between gap-3">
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

            {/* Horizon Switcher (Daily / Weekly / Monthly on Dashboard) */}
            <div className="neu-inset rounded-xl p-1 grid grid-cols-3 gap-1 mb-2.5">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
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
                            ? 'bg-zeqon-accent text-zeqon-accent-ink'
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
                          {task.scheduledTime ? `${task.scheduledTime} • ` : ''}
                          {pillars[task.pillar]?.label ?? 'General'} •{' '}
                          {task.priority}
                          {task.dueDate && task.horizon !== 'daily'
                            ? ` • ${task.dueDate}`
                            : ''}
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

        <div className="lg:col-span-6 xl:col-span-4 neu-card rounded-2xl p-4 flex flex-col justify-between">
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
                All Goals ({currentMonthGoals.length})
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

        {/* Squad Ladder */}
        <div className="lg:col-span-12 xl:col-span-4 neu-card rounded-2xl p-4 flex flex-col justify-between gap-2.5">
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
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="w-6 h-6 rounded-lg object-cover flex-shrink-0 border border-white/15"
                        />
                      ) : (
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                            isMe
                              ? 'bg-white/20 text-white'
                              : 'bg-black/[0.06] dark:bg-white/[0.08] text-zeqon-ink'
                          }`}
                          aria-hidden="true"
                        >
                          {member.avatarInitials || member.name.slice(0, 1).toUpperCase()}
                        </span>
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
            {currentMonthWorkouts.length}
          </p>
          <p className="text-[10.5px] text-zeqon-muted mt-0.5 tabular-nums">
            {currentMonthWorkouts.reduce((s, w) => s + w.durationMin, 0)} total mins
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
            habits={currentMonthHabits}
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

      {/* Row 4: Priority Gap & Latest Practice */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 liquid-glass rounded-2xl p-4 flex flex-col justify-between">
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

        <div className="lg:col-span-6 neu-card rounded-2xl p-4 flex flex-col justify-between">
          <div>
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
              <p className="text-xs text-zeqon-muted">
                No Yoga or Calisthenics session logged yet.
              </p>
            )}
          </div>
          {!latestWorkout && (
            <button
              onClick={() => onNavigate('workouts')}
              className="mt-3 w-full neu-btn py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink"
            >
              Log First Session
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
