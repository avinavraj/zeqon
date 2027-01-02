import React, { useEffect, useState } from 'react';
import {
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { getPublicProfilePath, navigateSpa } from '../../app/routes';
import { LifePillar, ModuleId, TodoHorizon } from '../../types/zeqon';
import { DistributionPieChart } from './DashboardCharts';
import { CalibrationModal } from './CalibrationModal';
import { OnboardingChecklist } from './OnboardingChecklist';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../../components/ui/Primitives';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { WeeklyPlanCard } from '../workouts/WeeklyPlanCard';
import { useClock } from '../../hooks/useClock';
import { dispatchQuickAction } from '../../lib/quickActions';
import { EPOCH_MONTH_KEY, MAX_SQUAD_SIZE } from '../../../../shared/constants';
import {
  formatMonthKeyLabel,
  monthKeyFromDate,
} from '../../../../shared/dateUtils';

export const DashboardModule: React.FC<{
  onNavigate: (id: ModuleId) => void;
}> = ({ onNavigate }) => {
  const {
    state,
    pillars,
    squadLeaderboard,
    detectedGaps,
    pillarScores,
    squadInfo,
  } = useZeqonData();
  const {
    joinSquadByCode,
    createSquad,
    leaveSquad,
    toggleTodo,
    addTodo,
    refreshSquad,
  } = useZeqonActions();

  useEffect(() => {
    void refreshSquad();
  }, [refreshSquad]);

  const { todayKey, currentMonthKey, isEvening } = useClock();
  const [pinnedPillar, setPinnedPillar] = useState<LifePillar | null>(null);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [calibrationMode, setCalibrationMode] = useState<'morning' | 'evening'>(
    () => (isEvening ? 'evening' : 'morning')
  );
  const [todoHorizon, setTodoHorizon] = useState<TodoHorizon>('daily');
  const [quickTodoTitle, setQuickTodoTitle] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [squadPanel, setSquadPanel] = useState<'create' | 'join' | null>(null);
  const [squadInput, setSquadInput] = useState('');
  const [squadBusy, setSquadBusy] = useState(false);
  const [squadErr, setSquadErr] = useState('');
  const allTodos = state.todos ?? [];
  const currentMonthGoals = state.goals.filter(
    (g) => (g.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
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
      pillar:
        pinnedPillar ??
        state.settings.activePillars[0] ??
        Object.keys(pillars)[0] ??
        'productivity',
      dueDate: todoHorizon === 'daily' ? todayKey : undefined,
      monthKey: currentMonthKey,
    });
    setQuickTodoTitle('');
  };
  const openSlots = Math.max(0, MAX_SQUAD_SIZE - squadLeaderboard.length);
  const displayGaps = detectedGaps.slice(0, 3);
  const activeGoals = currentMonthGoals.filter((g) => g.status !== 'completed');
  const displayGoals = (
    activeGoals.length > 0 ? activeGoals : currentMonthGoals
  ).slice(0, 3);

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
        subtitle={`Track ${formatMonthKeyLabel(currentMonthKey)} non-negotiables and climb the squad ladder.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCalibrationMode(isEvening ? 'evening' : 'morning');
                setCalibrationOpen(true);
              }}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-accent flex items-center gap-1.5"
            >
              <GlossIcon
                name={isEvening ? 'moon' : 'sun'}
                size={14}
              />
              {isEvening ? 'Evening Shutdown' : 'Morning Check-in'}
            </button>
            <button
              onClick={() => onNavigate('workouts')}
              className="neu-action px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2"
            >
              <GlossIcon name="activity" size={15} />
              Log Practice
            </button>
          </div>
        }
      />

      {/* First-run empty state guide (auto-hides once complete or dismissed) */}
      <OnboardingChecklist onNavigate={onNavigate} />

      {/* Today's Plan + Habit/Workout Link Banner */}
      <div className="mb-4 space-y-2">
        <WeeklyPlanCard
          compact
          practice={state.settings.primaryPractice ?? 'both'}
          onStartLive={() => {
            dispatchQuickAction({ type: 'workout:live' });
            onNavigate('workouts');
          }}
          onStartYogaFlow={() => {
            dispatchQuickAction({ type: 'workout:yoga-flow' });
            onNavigate('workouts');
          }}
          onOpenWorkouts={() => onNavigate('workouts')}
        />
        {(() => {
          const todayWorkouts = state.workouts.filter((w) => w.dateISO === todayKey);
          if (todayWorkouts.length === 0) return null;
          const workoutByCategory = new Map<string, (typeof todayWorkouts)[number]>();
          for (const w of todayWorkouts) {
            if (!workoutByCategory.has(w.category)) {
              workoutByCategory.set(w.category, w);
            }
          }
          const syncedGroups = Array.from(workoutByCategory.entries())
            .map(([category, workout]) => ({
              category,
              workoutTitle: workout.title,
              habits: state.habits.filter(
                (h) =>
                  (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey &&
                  h.linkedWorkoutCategory === category &&
                  h.completedToday
              ),
            }))
            .filter((group) => group.habits.length > 0);
          if (syncedGroups.length === 0) return null;
          return (
            <div className="neu-inset rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-2 text-[11px] text-zeqon-muted">
              <span className="font-semibold text-zeqon-accent">Synced today</span>
              <span>
                {syncedGroups.map((group, idx) => (
                  <React.Fragment key={group.category}>
                    {idx > 0 ? ' · ' : ''}
                    {group.workoutTitle} auto-checked{' '}
                    <span className="font-medium text-zeqon-ink">
                      {group.habits.map((h) => h.title).join(', ')}
                    </span>
                  </React.Fragment>
                ))}
              </span>
            </div>
          );
        })()}
      </div>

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
                <span className="text-[9.5px] font-medium uppercase tracking-wider text-zeqon-subtle flex-shrink-0">
                  All-Time
                </span>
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
              {squadLeaderboard.map((user, index) => {
                const isMe = user.isCurrentUser;
                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() =>
                      navigateSpa(isMe ? '/profile' : getPublicProfilePath(user.handle))
                    }
                    title={`View ${user.name}'s profile`}
                    className={`w-full text-left flex items-center justify-between px-3 py-2 rounded-xl transition-[colors,opacity] duration-75 hover:opacity-95 ${isMe ? 'neu-highlight' : 'neu-inset'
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
                      <UserAvatar
                        src={user.avatarUrl}
                        name={user.name}
                        initials={user.avatarInitials || user.name.slice(0, 1).toUpperCase()}
                        sizeClass="w-6 h-6"
                        className="rounded-lg object-cover flex-shrink-0 border border-white/15"
                        fallbackClassName={`rounded-lg flex items-center justify-center text-[10px] font-bold flex-shrink-0 ${
                          isMe
                            ? 'bg-white/20 text-white'
                            : 'bg-black/[0.06] dark:bg-white/[0.08] text-zeqon-ink'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`text-xs font-semibold truncate ${isMe ? 'text-white' : 'text-zeqon-ink'
                              }`}
                          >
                            {user.name}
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
                          {user.streakDays}d streak
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums ${isMe ? 'text-white' : 'text-zeqon-ink'
                        }`}
                    >
                      {user.totalXp.toLocaleString()} XP
                    </span>
                  </button>
                );
              })}

              {openSlots > 0 && !squadPanel && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-black/15 dark:border-white/15 bg-black/[0.015] dark:bg-white/[0.015]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-zeqon-ink">
                      {openSlots} open {openSlots === 1 ? 'slot' : 'slots'} in squad
                    </p>
                    <p className="text-[10px] text-zeqon-subtle">
                      Invite up to {Math.max(1, MAX_SQUAD_SIZE - 1)} teammates or join theirs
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

      {/* Row 2: Transformation Progress & Gaps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6">
          <DistributionPieChart
            pillarScores={pillarScores}
            activePillars={state.settings.activePillars}
            pinnedPillar={pinnedPillar}
            onTogglePin={setPinnedPillar}
          />
        </div>

        <div className="lg:col-span-6 neu-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <GlossIcon name="chart-line" size={15} className="text-zeqon-warm" />
                <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  Gaps
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('gaps')}
                className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent"
              >
                All Gaps ({detectedGaps.length})
              </button>
            </div>

            {displayGaps.length === 0 ? (
              <div className="neu-inset rounded-xl p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-zeqon-accent">
                  Zero active leaks detected.
                </p>
                <p className="text-[11px] text-zeqon-muted">
                  All tracked pillars and habits are holding steady.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {displayGaps.map((gap) => (
                  <button
                    key={gap.id}
                    type="button"
                    onClick={() => onNavigate('gaps')}
                    className="w-full text-left neu-inset rounded-xl px-3.5 py-2.5 hover:opacity-95 transition-opacity duration-75"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-zeqon-ink truncate">
                        {gap.title}
                      </span>
                      <PillarBadge pillar={gap.pillar} compact />
                    </div>
                    <p className="text-[11px] text-zeqon-muted line-clamp-2 leading-relaxed">
                      {gap.suggestedFix}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('gaps')}
            className="mt-3 w-full neu-btn py-2 rounded-xl text-xs font-semibold text-zeqon-ink"
          >
            Open Gaps Engine
          </button>
        </div>
      </div>

      <CalibrationModal
        open={calibrationOpen}
        initialMode={calibrationMode}
        onClose={() => setCalibrationOpen(false)}
      />
    </div>
  );
};
