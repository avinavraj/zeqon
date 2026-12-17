import React, { useState } from 'react';
import { getRankTitle, useZeqon } from '../../context/ZeqonContext';
import { GlossBadge, GlossIcon } from '../icons/GlossIcon';
import { ModuleHeader, ProgressTrack } from '../ui/Primitives';

type SortMode = 'totalXp' | 'monthlyXp' | 'weeklyXp' | 'streakDays';

const SORT_LABELS: Record<SortMode, string> = {
  totalXp: 'All-Time',
  monthlyXp: 'Monthly',
  weeklyXp: 'Weekly',
  streakDays: 'Streak',
};

export const LeaderboardModule: React.FC = () => {
  const {
    state,
    pillarList,
    squadLeaderboard,
    currentUserMember,
    nudgeFriend,
    squadInfo,
  } = useZeqon();

  const [sortMode, setSortMode] = useState<SortMode>('monthlyXp');
  const [rivalId, setRivalId] = useState<string>(state.friends[0]?.id ?? '');

  const getMetric = (
    m: typeof currentUserMember | undefined,
    mode: SortMode
  ): number => Number(m?.[mode] ?? 0);

  const ranked = [...squadLeaderboard]
    .sort((a, b) => getMetric(b, sortMode) - getMetric(a, sortMode))
    .slice(0, 4);

  const activeRank = Math.max(
    1,
    ranked.findIndex((m) => m.isCurrentUser) + 1
  );
  const topMember = ranked[0] ?? currentUserMember;
  const deltaToFirst = Math.max(
    0,
    getMetric(topMember, sortMode) - getMetric(currentUserMember, sortMode)
  );
  const unitLabel = sortMode === 'streakDays' ? 'days' : 'XP';

  const selectedRival =
    state.friends.find((f) => f.id === rivalId) ?? state.friends[0];

  return (
    <div>
      <ModuleHeader
        eyebrow={state.settings.squadName}
        title="Top 4 Leaderboard"
        subtitle="Top 4 squad standings across All-Time, Monthly, Weekly, and Streak."
      />

      {/* Compact Competitive Chase Banner */}
      <div className="liquid-glass rounded-2xl p-4 sm:p-5 mb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl neu-card flex items-center justify-center flex-shrink-0">
            <GlossBadge
              name={activeRank === 1 ? 'crown' : 'trophy'}
              size={28}
              tone="warm"
            />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-zeqon-subtle">
              {SORT_LABELS[sortMode]} Standing: #{activeRank} of 4
            </p>
            <h2 className="font-bold tracking-tight text-xl sm:text-2xl text-zeqon-ink leading-tight">
              {activeRank === 1
                ? `You lead the ${SORT_LABELS[sortMode]} board.`
                : `${deltaToFirst.toLocaleString()} ${unitLabel} behind ${topMember.name}`}
            </h2>
          </div>
        </div>

        {/* Period & Sort Tabs */}
        <div className="neu-inset rounded-xl p-1 flex flex-wrap items-center gap-1 self-start md:self-auto">
          {(Object.keys(SORT_LABELS) as SortMode[]).map((key) => (
            <button
              key={key}
              onClick={() => setSortMode(key)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors duration-75 ${
                sortMode === key
                  ? 'neu-card text-zeqon-accent'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              {SORT_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Player Ladder + Head-to-Head */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 space-y-2.5">
          {ranked.map((member, index) => {
            const rankInfo = getRankTitle(member.totalXp);
            const isNudged = state.nudgedFriendIds.includes(member.id);
            const isMe = member.isCurrentUser;

            return (
              <div
                key={member.id}
                className={`rounded-2xl px-4 py-3 transition-colors duration-75 ${
                  isMe ? 'neu-highlight' : 'neu-card neu-card-hover'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm flex-shrink-0 tabular-nums ${
                        isMe
                          ? 'bg-white/15 text-white'
                          : index === 0
                          ? 'neu-card text-zeqon-warm'
                          : 'neu-inset text-zeqon-muted'
                      }`}
                    >
                      #{index + 1}
                    </div>

                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs flex-shrink-0 border border-black/10 dark:border-white/15"
                      style={{
                        backgroundColor: isMe
                          ? 'rgba(255,255,255,0.16)'
                          : 'var(--bg-base)',
                        color: isMe ? '#ffffff' : 'var(--text-primary)',
                      }}
                    >
                      {member.avatarInitials}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3
                          className={`text-[13px] font-bold truncate ${
                            isMe ? 'text-white' : 'text-zeqon-ink'
                          }`}
                        >
                          {member.name}
                        </h3>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-white text-[9px] font-bold tracking-wider">
                            YOU
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[10.5px] ${
                          isMe ? 'text-white/80' : 'text-zeqon-subtle'
                        }`}
                      >
                        {member.handle} • Lvl {rankInfo.level} {rankInfo.tier}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 truncate ${
                          isMe ? 'text-white/75' : 'text-zeqon-muted'
                        }`}
                      >
                        {member.lastAction}
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 flex-shrink-0">
                    <div className="text-left sm:text-right">
                      <p
                        className={`font-bold tracking-tight text-xl leading-none tabular-nums ${
                          isMe ? 'text-white' : 'text-zeqon-ink'
                        }`}
                      >
                        {getMetric(member, sortMode).toLocaleString()}
                        <span
                          className={`font-sans text-[11px] font-semibold ml-1 ${
                            isMe ? 'text-white/75' : 'text-zeqon-subtle'
                          }`}
                        >
                          {unitLabel}
                        </span>
                      </p>
                      <p
                        className={`text-[10.5px] mt-1 flex items-center sm:justify-end gap-2 tabular-nums ${
                          isMe ? 'text-white/80' : 'text-zeqon-muted'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            isMe ? 'text-white' : 'text-zeqon-warm'
                          }`}
                        >
                          <GlossIcon name="sparkles" size={11} />
                          {member.streakDays}d
                        </span>
                        <span>• {member.habitRatePct}%</span>
                      </p>
                    </div>

                    {!isMe && (
                      <button
                        onClick={() => nudgeFriend(member.id)}
                        disabled={isNudged}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 ${
                          isNudged
                            ? 'neu-inset text-zeqon-accent'
                            : 'neu-btn text-zeqon-ink'
                        }`}
                      >
                        <GlossIcon name="bell" size={11} />
                        {isNudged ? 'Nudged' : 'Nudge'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Compact Head-to-Head */}
        {selectedRival ? (
          <div className="xl:col-span-5 neu-card rounded-2xl p-4 sm:p-5 h-fit">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <GlossIcon
                  name="users"
                  size={15}
                  className="text-zeqon-accent"
                />
                <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  Head-to-Head
                </h3>
              </div>

              <select
                value={selectedRival.id}
                onChange={(e) => setRivalId(e.target.value)}
                className="neu-inset rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zeqon-ink outline-none"
              >
                {state.friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    vs {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold text-zeqon-muted mb-3 pb-2 border-b border-black/5 dark:border-white/5">
              <span className="text-zeqon-accent">
                {currentUserMember.name} (You)
              </span>
              <span>{selectedRival.name}</span>
            </div>

            <div className="space-y-3">
              {pillarList.map((p) => {
                const mine = currentUserMember.pillarScores[p.id] ?? 0;
                const theirs = selectedRival.pillarScores[p.id] ?? 65;
                const winning = mine >= theirs;

                return (
                  <div key={p.id}>
                    <div className="flex justify-between text-[11px] font-semibold mb-1">
                      <span
                        className={`tabular-nums ${
                          winning ? 'text-zeqon-accent' : 'text-zeqon-muted'
                        }`}
                      >
                        {mine}%
                      </span>
                      <span className="text-zeqon-ink">{p.label}</span>
                      <span
                        className={`tabular-nums ${
                          !winning ? 'text-zeqon-warm' : 'text-zeqon-muted'
                        }`}
                      >
                        {theirs}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <ProgressTrack
                        percent={mine}
                        color="var(--accent-primary)"
                        height="sm"
                      />
                      <ProgressTrack
                        percent={theirs}
                        height="sm"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="xl:col-span-5 neu-card rounded-2xl p-5 h-fit space-y-3">
            <div className="flex items-center gap-2">
              <GlossIcon
                name="users"
                size={15}
                className="text-zeqon-accent"
              />
              <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
                Head-to-Head
              </h3>
            </div>
            <p className="text-xs text-zeqon-muted leading-relaxed">
              No teammates in your squad yet. Share your invite code from{' '}
              <span className="font-semibold text-zeqon-ink">Settings</span> to
              add up to 3 squad members and compare pillar scores live.
            </p>
            {squadInfo?.inviteCode && (
              <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-zeqon-muted">Squad Invite Code</span>
                <span className="font-mono font-bold tracking-widest text-zeqon-ink">
                  {squadInfo.inviteCode}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
