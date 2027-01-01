import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRankTitle,
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { getPublicProfilePath, navigateSpa } from '../../app/routes';
import { workspaceApi } from '../../lib/api';
import { SquadMember } from '../../types/zeqon';
import { GlossBadge, GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, ProgressTrack } from '../../components/ui/Primitives';
import { UserAvatar } from '../../components/ui/UserAvatar';
import { SquadQuestsCard } from './SquadQuestsCard';

type LeaderboardScope = 'squad' | 'all';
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
    squadInfo,
  } = useZeqonData();
  const {
    nudgeFriend,
    joinSquadByCode,
    createSquad,
    leaveSquad,
    rotateSquadInvite,
    refreshSquad,
    getSessionEpoch,
  } = useZeqonActions();

  const [scope, setScope] = useState<LeaderboardScope>('squad');
  // Default to All-Time so standings match Dashboard squad ladder & sidebar XP immediately
  const [sortMode, setSortMode] = useState<SortMode>('totalXp');
  const [allMembers, setAllMembers] = useState<SquadMember[] | null>(null);
  const [allLoading, setAllLoading] = useState(false);
  const [allError, setAllError] = useState<string | null>(null);
  const squadRivals = useMemo(
    () => squadLeaderboard.filter((m) => !m.isCurrentUser),
    [squadLeaderboard]
  );
  const [rivalId, setRivalId] = useState<string>(squadRivals[0]?.id ?? '');
  const [squadTab, setSquadTab] = useState<'join' | 'create'>('join');
  const [squadField, setSquadField] = useState('');
  const [squadBusy, setSquadBusy] = useState(false);
  const [squadMsg, setSquadMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const loadAllLeaderboard = useCallback(async () => {
    const epoch = getSessionEpoch();
    setAllLoading(true);
    setAllError(null);
    try {
      const res = await workspaceApi.leaderboardAll();
      if (getSessionEpoch() !== epoch) return;
      setAllMembers(res.members);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setAllError(
        err instanceof Error ? err.message : 'Failed to load all members.'
      );
    } finally {
      if (getSessionEpoch() === epoch) setAllLoading(false);
    }
  }, [getSessionEpoch]);

  useEffect(() => {
    void refreshSquad();
  }, [refreshSquad]);

  useEffect(() => {
    if (scope === 'all' && allMembers === null && !allLoading) {
      void loadAllLeaderboard();
    }
  }, [scope, allMembers, allLoading, loadAllLeaderboard]);

  const getMetric = (
    m: typeof currentUserMember | undefined,
    mode: SortMode
  ): number => Number(m?.[mode] ?? 0);

  const squadMemberIds = useMemo(
    () => new Set(squadRivals.map((f) => f.id)),
    [squadRivals]
  );

  const sourceMembers = useMemo(() => {
    if (scope === 'squad') return squadLeaderboard;
    if (!allMembers) return [currentUserMember];
    return allMembers.map((m) =>
      m.isCurrentUser ? currentUserMember : m
    );
  }, [scope, squadLeaderboard, allMembers, currentUserMember]);

  const sortedMembers = useMemo(
    () =>
      [...sourceMembers].sort(
        (a, b) => getMetric(b, sortMode) - getMetric(a, sortMode)
      ),
    [sourceMembers, sortMode]
  );

  const ranked = scope === 'squad' ? sortedMembers.slice(0, 4) : sortedMembers;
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

  const rivalPool = useMemo(
    () =>
      scope === 'squad'
        ? squadRivals
        : ranked.filter((m) => !m.isCurrentUser),
    [scope, squadRivals, ranked]
  );
  const selectedRival =
    rivalPool.find((f) => f.id === rivalId) ?? rivalPool[0];

  return (
    <div>
      <ModuleHeader
        eyebrow={scope === 'squad' ? state.settings.squadName : 'All Members'}
        title={scope === 'squad' ? 'Top 4 Leaderboard' : 'All Leaderboard'}
        subtitle={
          scope === 'squad'
            ? 'Top 4 squad standings across All-Time, Monthly, Weekly, and Streak.'
            : 'All-user standings across All-Time, Monthly, Weekly, and Streak.'
        }
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (scope === 'all') void loadAllLeaderboard();
                else void refreshSquad();
              }}
              className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink"
              title="Refresh live leaderboard standings"
            >
              Refresh
            </button>
            <div
              role="tablist"
              aria-label="Leaderboard scope"
              className="neu-inset rounded-xl p-1 inline-flex items-center gap-1"
            >
              {(['squad', 'all'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="tab"
                  aria-selected={scope === opt}
                  onClick={() => setScope(opt)}
                  className={`px-3.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors duration-75 ${
                    scope === opt
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted hover:text-zeqon-ink'
                  }`}
                >
                  {opt === 'squad' ? 'Squad' : 'All'}
                </button>
              ))}
            </div>
          </div>
        }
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
              {SORT_LABELS[sortMode]} Standing: #{activeRank} of {ranked.length}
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
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors duration-75 ${sortMode === key
                ? 'neu-card text-zeqon-accent'
                : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
            >
              {SORT_LABELS[key]}
            </button>
          ))}
        </div>
      </div>

      {/* Ladder + Head-to-Head */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 space-y-2.5">
          {scope === 'all' && allLoading && (
            <div className="neu-card rounded-2xl p-6 flex flex-col items-center justify-center gap-3">
              <div className="zeqon-boot-bar" />
              <p className="text-xs text-zeqon-muted">
                Loading all leaderboard standings...
              </p>
            </div>
          )}

          {scope === 'all' && allError && (
            <div className="neu-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <p className="text-xs text-red-500 font-medium">{allError}</p>
              <button
                type="button"
                onClick={() => void loadAllLeaderboard()}
                className="neu-btn px-3 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-ink"
              >
                Retry
              </button>
            </div>
          )}

          {!(scope === 'all' && allLoading) &&
            ranked.map((member, index) => {
            const rankInfo = getRankTitle(member.totalXp);
            const isNudged = state.nudgedFriendIds.includes(member.id);
            const isMe = member.isCurrentUser;
            const canNudge = !isMe && squadMemberIds.has(member.id);

            return (
              <div
                key={member.id}
                className={`rounded-2xl px-4 py-3 transition-colors duration-75 ${isMe ? 'neu-highlight' : 'neu-card neu-card-hover'
                  }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      navigateSpa(
                        isMe ? '/profile' : getPublicProfilePath(member.handle)
                      )
                    }
                    title={`View ${member.name}'s profile`}
                    className="flex items-center gap-3 min-w-0 text-left hover:opacity-85 transition-opacity"
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm flex-shrink-0 tabular-nums ${isMe
                        ? 'bg-white/15 text-white'
                        : index === 0
                          ? 'neu-card text-zeqon-warm'
                          : 'neu-inset text-zeqon-muted'
                        }`}
                    >
                      #{index + 1}
                    </div>

                    <UserAvatar
                      src={member.avatarUrl}
                      name={member.name}
                      initials={member.avatarInitials}
                      sizeClass="w-9 h-9"
                      className="rounded-xl object-cover flex-shrink-0 border border-black/10 dark:border-white/15"
                      fallbackClassName="rounded-xl flex items-center justify-center font-bold text-xs flex-shrink-0 border border-black/10 dark:border-white/15"
                      fallbackStyle={{
                        backgroundColor: isMe
                          ? 'rgba(255,255,255,0.16)'
                          : 'var(--bg-base)',
                        color: isMe ? '#ffffff' : 'var(--text-primary)',
                      }}
                    />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3
                          className={`text-[13px] font-bold truncate ${isMe ? 'text-white' : 'text-zeqon-ink'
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
                        className={`text-[10.5px] ${isMe ? 'text-white/80' : 'text-zeqon-subtle'
                          }`}
                      >
                        {member.handle} • Lvl {rankInfo.level} {rankInfo.tier}
                      </p>
                      <p
                        className={`text-[11px] mt-0.5 truncate ${isMe ? 'text-white/75' : 'text-zeqon-muted'
                          }`}
                      >
                        {member.lastAction}
                      </p>
                    </div>
                  </button>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 flex-shrink-0">
                    <div className="text-left sm:text-right">
                      <p
                        className={`font-bold tracking-tight text-xl leading-none tabular-nums ${isMe ? 'text-white' : 'text-zeqon-ink'
                          }`}
                      >
                        {getMetric(member, sortMode).toLocaleString()}
                        <span
                          className={`font-sans text-[11px] font-semibold ml-1 ${isMe ? 'text-white/75' : 'text-zeqon-subtle'
                            }`}
                        >
                          {unitLabel}
                        </span>
                      </p>
                      <p
                        className={`text-[10.5px] mt-1 flex items-center sm:justify-end gap-2 tabular-nums ${isMe ? 'text-white/80' : 'text-zeqon-muted'
                          }`}
                      >
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${isMe ? 'text-white' : 'text-zeqon-warm'
                            }`}
                        >
                          <GlossIcon name="sparkles" size={11} />
                          {member.streakDays}d
                        </span>
                        <span>• {member.habitRatePct}%</span>
                      </p>
                    </div>

                    {canNudge && (
                      <button
                        onClick={() => nudgeFriend(member.id)}
                        disabled={isNudged}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 ${isNudged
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

        {/* Compact Head-to-Head + Squad Controls */}
        <div className="xl:col-span-5 space-y-4 h-fit">
          {selectedRival ? (
            <div className="neu-card rounded-2xl p-4 sm:p-5">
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
                  id="leaderboard-rival-select"
                  name="leaderboardRival"
                  aria-label="Select rival for head-to-head comparison"
                  value={selectedRival.id}
                  onChange={(e) => setRivalId(e.target.value)}
                  className="neu-inset rounded-lg px-2.5 py-1 text-[11px] font-semibold text-zeqon-ink outline-none"
                >
                  {rivalPool.map((f) => (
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
                  const theirs = selectedRival.pillarScores[p.id] ?? 0;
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
                        <ProgressTrack percent={theirs} height="sm" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="neu-card rounded-2xl p-5 space-y-2.5">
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
                {squadInfo
                  ? 'No teammates in your squad yet. Share your invite code below to add up to 3 squad members, or join another squad.'
                  : 'You are in Solo Mode. Join an existing squad with an invite code or create a new one below.'}
              </p>
            </div>
          )}

          {/* Squad Membership Controls (Join / Create / Leave) */}
          <div className="neu-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zeqon-subtle">
                Squad Membership
              </span>
              {squadInfo ? (
                !confirmLeave ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="text-[11px] font-semibold text-zeqon-warm hover:underline"
                  >
                    Leave Squad
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={squadBusy}
                      onClick={async () => {
                        setSquadBusy(true);
                        setSquadMsg(null);
                        try {
                          await leaveSquad();
                          setConfirmLeave(false);
                        } catch (err) {
                          setSquadMsg(
                            err instanceof Error
                              ? err.message
                              : 'Could not leave squad'
                          );
                        } finally {
                          setSquadBusy(false);
                        }
                      }}
                      className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10.5px] font-semibold"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(false)}
                      className="text-[10.5px] font-semibold text-zeqon-muted"
                    >
                      Cancel
                    </button>
                  </div>
                )
              ) : (
                <span className="text-[10.5px] font-semibold text-zeqon-muted">
                  Solo Mode
                </span>
              )}
            </div>

            {squadInfo?.inviteCode && (
              <div className="neu-inset rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-[10.5px] text-zeqon-muted block truncate">
                    {squadInfo.name} Invite Code
                  </span>
                  <span className="font-mono font-bold tracking-widest text-zeqon-ink">
                    {squadInfo.inviteCode}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    disabled={squadBusy}
                    onClick={async () => {
                      setSquadBusy(true);
                      setSquadMsg(null);
                      try {
                        await rotateSquadInvite();
                      } catch (err) {
                        setSquadMsg(
                          err instanceof Error
                            ? err.message
                            : 'Only the squad owner can rotate the invite code.'
                        );
                      } finally {
                        setSquadBusy(false);
                      }
                    }}
                    title="Generate a new invite code (squad owner only)"
                    className="neu-btn px-2 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-muted hover:text-zeqon-ink disabled:opacity-50"
                  >
                    Rotate
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        if (!navigator.clipboard?.writeText) return;
                        await navigator.clipboard.writeText(squadInfo.inviteCode);
                        setCopiedInvite(true);
                        window.setTimeout(() => setCopiedInvite(false), 1800);
                      } catch {
                        // clipboard unavailable or denied
                      }
                    }}
                    className="neu-btn px-2.5 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-ink"
                  >
                    {copiedInvite ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <div className="neu-inset rounded-xl p-1 grid grid-cols-2 gap-1">
              {(['join', 'create'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setSquadTab(tab);
                    setSquadField('');
                    setSquadMsg(null);
                  }}
                  className={`py-1 rounded-lg text-[11px] font-semibold ${
                    squadTab === tab
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted'
                  }`}
                >
                  {tab === 'join' ? 'Join by Code' : 'Create Squad'}
                </button>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const val = squadField.trim();
                if (!val) return;
                setSquadBusy(true);
                setSquadMsg(null);
                try {
                  if (squadTab === 'join') {
                    await joinSquadByCode(val.toUpperCase());
                  } else {
                    await createSquad(val);
                  }
                  setSquadField('');
                } catch (err) {
                  setSquadMsg(
                    err instanceof Error ? err.message : 'Squad action failed'
                  );
                } finally {
                  setSquadBusy(false);
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                id="leaderboard-squad-input"
                name="squadField"
                type="text"
                aria-label={squadTab === 'join' ? 'Squad invite code' : 'New squad name'}
                value={squadField}
                onChange={(e) =>
                  setSquadField(
                    squadTab === 'join'
                      ? e.target.value.toUpperCase()
                      : e.target.value
                  )
                }
                maxLength={squadTab === 'join' ? 12 : 50}
                placeholder={
                  squadTab === 'join'
                    ? 'Enter invite code...'
                    : 'New squad name...'
                }
                className="flex-1 min-w-0 neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none"
              />
              <button
                type="submit"
                disabled={squadBusy || !squadField.trim()}
                className="neu-action px-3.5 py-2 rounded-xl text-[11px] font-semibold disabled:opacity-60"
              >
                {squadBusy ? '...' : squadTab === 'join' ? 'Join' : 'Create'}
              </button>
            </form>

            {squadMsg && (
              <p className="text-[11px] font-medium text-red-500">{squadMsg}</p>
            )}
          </div>
        </div>
      </div>

      <SquadQuestsCard hasSquad={Boolean(squadInfo)} />
    </div>
  );
};
