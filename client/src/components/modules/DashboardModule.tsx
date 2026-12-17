import React, { useState } from 'react';
import { getRankTitle, useZeqon } from '../../context/ZeqonContext';
import { LifePillar, ModuleId } from '../../types/zeqon';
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
    pillarList,
    userTotalXp,
    todayXpEarned,
    userStreak,
    squadLeaderboard,
    currentUserRank,
    detectedGaps,
    pillarScores,
    toggleHabitToday,
  } = useZeqon();

  const [pinnedPillar, setPinnedPillar] = useState<LifePillar | null>(null);
  const rank = getRankTitle(userTotalXp);
  const protocolHabits = pinnedPillar
    ? state.habits.filter((h) => h.pillar === pinnedPillar)
    : state.habits;
  const dailyPct = Math.min(
    100,
    Math.round((todayXpEarned / Math.max(1, state.settings.dailyXpTarget)) * 100)
  );
  const habitsDone = state.habits.filter((h) => h.completedToday).length;
  const leader = squadLeaderboard[0];
  const xpToFirst = Math.max(0, leader.totalXp - userTotalXp);
  const topGap = detectedGaps[0];

  return (
    <div>
      <ModuleHeader
        eyebrow="Command Center"
        title={`Good momentum, ${state.settings.displayName}.`}
        subtitle="Track today’s non-negotiables, inspect weekly velocity, and climb the squad ladder."
        actions={
          <button
            onClick={() => onNavigate('workouts')}
            className="coss-btn-primary h-8 px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2"
          >
            <GlossIcon name="activity" size={14} />
            Log Practice
          </button>
        }
      />

      {/* Row 1: coss Frame Hero + Squad Ladder */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-4">
        <div className="xl:col-span-8 coss-frame rounded-2xl p-1 grid grid-cols-1 sm:grid-cols-12 gap-1">
          <div className="sm:col-span-8 coss-panel rounded-xl p-4 sm:p-5 flex flex-col justify-center gap-2">
            <div className="inline-flex w-fit items-center gap-1.5 px-2 py-0.5 rounded-md coss-badge text-[10px] font-semibold uppercase tracking-wider text-zeqon-muted">
              <ZeqonLogo size={12} className="text-zeqon-accent" />
              Level {rank.level} • {rank.tier}
            </div>
            <h2 className="font-serif text-xl sm:text-2xl text-zeqon-ink leading-snug">
              {dailyPct >= 100
                ? 'Daily XP Target Locked.'
                : `${Math.max(
                    0,
                    state.settings.dailyXpTarget - todayXpEarned
                  )} XP left to lock today’s target.`}
            </h2>
            <p className="text-xs text-zeqon-muted leading-relaxed">
              {currentUserRank === 1
                ? 'You hold #1 in the squad right now. Defend your lead.'
                : `You’re #${currentUserRank} in ${state.settings.squadName} — ${xpToFirst} XP behind ${leader.name}.`}
            </p>
          </div>

          <div className="sm:col-span-4 coss-panel rounded-xl p-4 flex flex-col justify-between">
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

        {/* Squad Ladder Frame */}
        <div className="xl:col-span-4 coss-frame rounded-2xl p-1 flex flex-col">
          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2">
              <GlossIcon name="trophy" size={14} className="text-zeqon-muted" />
              <h3 className="text-xs font-semibold text-zeqon-ink">
                Squad Ladder
              </h3>
            </div>
            <button
              onClick={() => onNavigate('leaderboard')}
              className="text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-accent flex items-center gap-1"
            >
              Full Board <GlossIcon name="arrow-right" size={12} />
            </button>
          </div>

          <div className="coss-panel rounded-xl p-2 space-y-1 flex-1">
            {squadLeaderboard.map((member, index) => {
              const isMe = member.isCurrentUser;
              return (
                <div
                  key={member.id}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-all ${
                    isMe ? 'coss-highlight' : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ${
                        isMe
                          ? 'bg-white/20 text-white'
                          : index === 0
                          ? 'text-zeqon-warm'
                          : 'text-zeqon-subtle'
                      }`}
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isMe ? 'text-white' : 'text-zeqon-ink'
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
                        className={`text-[10px] tabular-nums ${
                          isMe ? 'text-white/75' : 'text-zeqon-subtle'
                        }`}
                      >
                        {member.streakDays}d streak
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      isMe ? 'text-white' : 'text-zeqon-ink'
                    }`}
                  >
                    {member.totalXp.toLocaleString()} XP
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 2: coss Stat Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div className="coss-card coss-card-hover rounded-xl p-3.5">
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

        <div className="coss-card coss-card-hover rounded-xl p-3.5">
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

        <div className="coss-card coss-card-hover rounded-xl p-3.5">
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

        <div className="coss-card coss-card-hover rounded-xl p-3.5">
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
        <div className="lg:col-span-5 coss-frame rounded-2xl p-1 flex flex-col">
          <div className="flex items-center justify-between px-3 py-2">
            <div className="flex items-center gap-2">
              <h3 className="font-serif text-base text-zeqon-ink">
                Today’s Protocol
              </h3>
              {pinnedPillar && pillars[pinnedPillar] && (
                <button
                  type="button"
                  onClick={() => setPinnedPillar(null)}
                  className="px-2 py-0.5 rounded-md coss-badge text-[10px] font-semibold text-zeqon-accent"
                >
                  {pillars[pinnedPillar].shortLabel} ×
                </button>
              )}
            </div>
            <button
              onClick={() => onNavigate('habits')}
              className="text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-accent"
            >
              Open Sheet ({state.habits.length})
            </button>
          </div>
          <div className="coss-panel rounded-xl p-2.5 space-y-1.5 flex-1">
            {protocolHabits.length === 0 ? (
              <div className="coss-well rounded-lg p-4 text-center space-y-2.5">
                <p className="text-xs text-zeqon-muted">
                  {pinnedPillar
                    ? `No habits in ${pillars[pinnedPillar]?.label ?? 'this pillar'} yet.`
                    : 'No daily habits yet. Add your non-negotiables to start earning XP.'}
                </p>
                <button
                  onClick={() => onNavigate('habits')}
                  className="coss-btn-primary h-7 px-3 rounded-lg text-[11px] font-semibold"
                >
                  Add Habit
                </button>
              </div>
            ) : (
              protocolHabits.slice(0, 5).map((habit) => (
                <button
                  key={habit.id}
                  onClick={() => toggleHabitToday(habit.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-all ${
                    habit.completedToday
                      ? 'coss-well opacity-85'
                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-4.5 h-4.5 w-[18px] h-[18px] rounded-[5px] flex items-center justify-center flex-shrink-0 transition-colors ${
                        habit.completedToday
                          ? 'bg-zeqon-accent text-white'
                          : 'coss-input text-transparent'
                      }`}
                    >
                      {habit.completedToday && (
                        <GlossIcon name="check" size={11} strokeWidth={16} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium truncate ${
                          habit.completedToday
                            ? 'line-through text-zeqon-subtle'
                            : 'text-zeqon-ink'
                        }`}
                      >
                        {habit.title}
                      </p>
                      <p className="text-[10px] text-zeqon-subtle">
                        {pillars[habit.pillar]?.label ?? 'General'} • {habit.streak}d
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-zeqon-muted ml-2 flex-shrink-0 tabular-nums">
                    +{habit.xp} XP
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 coss-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-base text-zeqon-ink">
              Life Pillar Balance
            </h3>
            <span className="text-[10.5px] font-semibold text-zeqon-subtle">
              Live Index
            </span>
          </div>
          <div className="space-y-2.5">
            {pillarList.filter((p) =>
              state.settings.activePillars.includes(p.id)
            ).map((pillar) => {
              const score = pillarScores[pillar.id] ?? 0;
              return (
                <div key={pillar.id}>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-zeqon-ink">{pillar.label}</span>
                    <span className="font-semibold text-zeqon-muted tabular-nums">
                      {score}%
                    </span>
                  </div>
                  <ProgressTrack percent={score} height="sm" />
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-4">
          <div className="coss-card rounded-2xl p-4 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zeqon-warm">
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
              className="mt-3 w-full coss-btn h-8 rounded-lg text-xs font-semibold text-zeqon-ink"
            >
              Open Gaps Engine
            </button>
          </div>

          <div className="coss-card rounded-2xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zeqon-subtle flex items-center gap-1.5">
                <GlossIcon
                  name="compass"
                  size={14}
                  className="text-zeqon-muted"
                />
                Next Goal
              </span>
              <button
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent"
              >
                All
              </button>
            </div>
            {state.goals[0] ? (
              <>
                <p className="text-xs font-semibold text-zeqon-ink mb-2">
                  {state.goals[0].title}
                </p>
                <ProgressTrack
                  percent={Math.round(
                    (state.goals[0].milestones.filter((m) => m.done).length /
                      Math.max(1, state.goals[0].milestones.length)) *
                      100
                  )}
                  height="sm"
                />
              </>
            ) : (
              <p className="text-xs text-zeqon-muted">
                No active goal yet. Set a target in Goals.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
