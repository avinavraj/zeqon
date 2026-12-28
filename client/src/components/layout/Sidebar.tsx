import React, { useEffect, useMemo, useState } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import { toMonthKey } from '../../../../shared/dateUtils';
import { getRankTitle, useZeqon } from '../../app/providers/ZeqonContext';
import { ModuleId } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { GlossIconName } from '../icons/glosslineData';
import { ZeqonLogo } from '../icons/ZeqonLogo';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: GlossIconName;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'habits', label: 'Habit Tracker', icon: 'calendar-check' },
  { id: 'todos', label: 'To-Do List', icon: 'check' },
  { id: 'workouts', label: 'Workout Logger', icon: 'activity' },
  { id: 'goals', label: 'Goals', icon: 'compass' },
  { id: 'gaps', label: 'Gaps', icon: 'chart-line' },
  { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { id: 'achievements', label: 'Achievements', icon: 'medal' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

interface SidebarProps {
  activeModule: ModuleId;
  onSelect: (id: ModuleId) => void;
  onOpenPalette: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelect,
  onOpenPalette,
  mobileOpen,
  onCloseMobile,
}) => {
  const {
    state,
    userTotalXp,
    userStreak,
    currentUserRank,
    detectedGaps,
    achievementStatuses,
    updateSettings,
    authUser,
    logoutAccount,
  } = useZeqon();

  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useEffect(() => {
    if (!confirmSignOut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmSignOut(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmSignOut]);

  const collapsed = state.settings.compactSidebar;
  const rank = getRankTitle(userTotalXp);
  const currentMonthKey = toMonthKey();
  const { remainingHabits, openTodos, weeklyPulse } = useMemo(() => {
    const currentHabits = state.habits.filter(
      (h) => (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
    );
    const remaining = currentHabits.filter((h) => !h.completedToday).length;
    const open = (state.todos ?? []).filter((t) => {
      if (t.done) return false;
      if (t.horizon === 'yearly' || t.horizon === 'lifetime') return true;
      return !t.monthKey || t.monthKey === currentMonthKey;
    }).length;
    const pulse = Array.from({ length: 7 }, (_, dayIdx) => {
      if (currentHabits.length === 0) return 0;
      const hits = currentHabits.filter((h) => h.history7d[dayIdx]).length;
      return hits / currentHabits.length;
    });
    return { remainingHabits: remaining, openTodos: open, weeklyPulse: pulse };
  }, [state.habits, state.todos, currentMonthKey]);
  const initials =
    state.settings.displayName
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2) || 'ZQ';

  const unlockedTrophies = useMemo(
    () => achievementStatuses.filter((a) => a.unlocked).length,
    [achievementStatuses]
  );

  const getBadge = (id: ModuleId): string | null => {
    if (id === 'habits' && remainingHabits > 0) return `${remainingHabits}`;
    if (id === 'todos' && openTodos > 0) return `${openTodos}`;
    if (id === 'gaps' && detectedGaps.length > 0) return `${detectedGaps.length}`;
    if (id === 'leaderboard') return `#${currentUserRank}`;
    if (id === 'achievements' && achievementStatuses.length > 0) {
      return `${unlockedTrophies}/${achievementStatuses.length}`;
    }
    return null;
  };

  const handleNavClick = (id: ModuleId) => {
    onSelect(id);
    onCloseMobile();
  };

  const sidebarBody = (
    <div
      className={`h-full flex flex-col justify-between p-3.5 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        collapsed ? 'w-[78px]' : 'w-[228px]'
      }`}
    >
      <div>
        {/* Brand Header */}
        <div
          className={`flex items-center mb-4 ${
            collapsed
              ? 'flex-col gap-2.5 justify-center'
              : 'justify-between px-1'
          }`}
        >
          <button
            onClick={() => handleNavClick('dashboard')}
            className={`flex items-center text-left ${
              collapsed ? 'justify-center' : 'gap-2.5'
            }`}
          >
            <div className="w-9 h-9 rounded-xl neu-card flex items-center justify-center flex-shrink-0">
              <ZeqonLogo size={21} className="text-zeqon-ink" />
            </div>
            {!collapsed && (
              <div>
                <div className="font-serif font-semibold text-lg leading-none tracking-tight text-zeqon-ink">
                  Zeqon
                </div>
                <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-zeqon-subtle mt-0.5">
                  Rewire OS
                </div>
              </div>
            )}
          </button>

          <button
            onClick={() =>
              updateSettings({ compactSidebar: !state.settings.compactSidebar })
            }
            className={`hidden lg:flex rounded-xl neu-btn items-center justify-center text-zeqon-muted hover:text-zeqon-ink ${
              collapsed ? 'w-9 h-7' : 'w-7 h-7'
            }`}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <GlossIcon
              name={collapsed ? 'chevron-right' : 'chevron-left'}
              size={14}
            />
          </button>

          <button
            onClick={onCloseMobile}
            className="lg:hidden w-8 h-8 rounded-xl neu-btn flex items-center justify-center text-zeqon-muted"
            aria-label="Close navigation"
          >
            <GlossIcon name="close" size={16} />
          </button>
        </div>

        {/* User Status Card (Spline-inspired staggered pulse when expanded) */}
        {!collapsed ? (
          <div className="neu-pulse-card rounded-2xl p-3.5 mb-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {authUser?.avatarUrl && (
                  <img
                    src={authUser.avatarUrl}
                    alt={state.settings.displayName}
                    className="w-5 h-5 rounded-lg object-cover flex-shrink-0 border border-zeqon-border"
                  />
                )}
                <span className="text-[11px] font-semibold text-zeqon-muted truncate">
                  {state.settings.displayName}
                </span>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-full neu-inset text-[10.5px] font-semibold text-zeqon-warm tabular-nums flex-shrink-0">
                <GlossIcon name="sparkles" size={11} />
                {userStreak}d
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <p className="text-[20px] font-bold tracking-tight text-zeqon-ink leading-none tabular-nums">
                {userTotalXp.toLocaleString()}
                <span className="text-[11px] font-semibold text-zeqon-muted ml-1">
                  XP
                </span>
              </p>
              <span className="text-[10px] font-medium text-zeqon-subtle tabular-nums">
                {rank.nextLevelXp.toLocaleString()} next
              </span>
            </div>

            {/* Staggered 7-Day Momentum Spark Bars */}
            <div
              className="h-7 flex items-end gap-1.5 pt-0.5"
              title="7-day habit consistency pulse"
            >
              {weeklyPulse.map((ratio, idx) => {
                const isToday = idx === 6;
                const scale = ratio > 0 ? Math.max(0.24, ratio) : 0.18;
                const opacity =
                  ratio > 0
                    ? 0.4 + (idx / 6) * 0.58
                    : 0.14 + (idx / 6) * 0.18;
                return (
                  <div key={idx} className="flex-1 h-full flex items-end">
                    <span
                      className="block w-full h-full rounded-[4px] origin-bottom transition-[transform,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        transform: `scaleY(${scale.toFixed(2)})`,
                        opacity: Number(opacity.toFixed(2)),
                        backgroundColor:
                          ratio > 0 || isToday
                            ? 'var(--accent-primary)'
                            : 'var(--text-muted)',
                      }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <div className="w-full h-1 rounded-full neu-inset overflow-hidden">
                <div
                  className="h-full w-full rounded-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `scaleX(${Math.max(
                      0,
                      Math.min(1, rank.levelProgressPct / 100)
                    ).toFixed(3)})`,
                    backgroundColor: 'var(--accent-primary)',
                  }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-medium text-zeqon-muted">
                <span>
                  Lvl {rank.level} • {rank.tier}
                </span>
                <span className="tabular-nums">7D Pulse</span>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="neu-inset rounded-2xl p-2 mb-4 flex flex-col items-center gap-1.5"
            title={`${state.settings.displayName} • Lvl ${rank.level} (${userTotalXp.toLocaleString()} XP • ${userStreak}d streak)`}
          >
            <span className="text-[11px] font-bold text-zeqon-ink tracking-wide">
              {initials}
            </span>
            <div className="w-8 h-1 rounded-full neu-inset overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${rank.levelProgressPct}%`,
                  backgroundColor: 'var(--accent-primary)',
                }}
              />
            </div>
          </div>
        )}

        {/* 8 Modules */}
        <nav className="space-y-2" aria-label="Primary Modules">
          {NAV_ITEMS.map((item) => {
            const isActive = activeModule === item.id;
            const badge = getBadge(item.id);

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center transition-[transform,color] duration-150 active:scale-[0.98] ${
                  collapsed
                    ? 'w-11 h-11 mx-auto justify-center rounded-xl'
                    : 'w-full justify-between px-3 py-2 rounded-xl text-[12.5px]'
                } ${
                  isActive
                    ? 'neu-inset text-zeqon-ink font-semibold'
                    : 'neu-btn text-zeqon-muted font-medium hover:text-zeqon-ink'
                }`}
              >
                <span className="flex items-center gap-3">
                  <GlossIcon
                    name={item.icon}
                    size={17}
                    className={isActive ? 'text-zeqon-accent' : ''}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </span>

                {!collapsed && badge && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                      isActive
                        ? 'neu-action'
                        : 'neu-card text-zeqon-muted'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Controls */}
      <div className="pt-4 space-y-2">
        <button
          type="button"
          onClick={onOpenPalette}
          className={`neu-btn rounded-xl flex items-center text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink ${
            collapsed
              ? 'w-11 h-11 mx-auto justify-center'
              : 'w-full py-2 px-3 justify-start'
          }`}
          title="Quick Jump"
        >
          <span className="flex items-center gap-2">
            <GlossIcon name="search" size={14} />
            {!collapsed && <span>Quick Jump</span>}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setConfirmSignOut(true)}
          className={`neu-btn rounded-xl flex items-center text-xs font-semibold text-zeqon-ink ${
            collapsed
              ? 'w-11 h-11 mx-auto justify-center'
              : 'w-full py-2 px-3 justify-between'
          }`}
          title={collapsed ? 'Sign Out' : undefined}
        >
          <span className="flex items-center gap-2 truncate">
            <GlossIcon
              name="lock"
              size={14}
              className="text-zeqon-muted"
            />
            {!collapsed && (
              <span className="truncate">
                {authUser?.displayName || 'Sign Out'}
              </span>
            )}
          </span>
          {!collapsed && (
            <span className="text-[10px] uppercase tracking-wider text-zeqon-subtle flex-shrink-0">
              Sign Out
            </span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block self-start sticky top-4 max-h-[calc(100vh-2rem)] my-4 ml-4 flex-shrink-0 neu-card rounded-3xl overflow-y-auto overscroll-y-contain [transform:translateZ(0)]">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex p-3">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full neu-card rounded-3xl overflow-y-auto overscroll-y-contain">
            {sidebarBody}
          </aside>
        </div>
      )}

      {confirmSignOut && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-dialog-title"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setConfirmSignOut(false)}
          />
          <div className="relative z-10 w-full max-w-sm neu-card rounded-3xl p-6 space-y-4 animate-enter">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl neu-inset flex items-center justify-center text-zeqon-warm flex-shrink-0">
                <GlossIcon name="lock" size={18} />
              </div>
              <div>
                <h2
                  id="signout-dialog-title"
                  className="font-semibold tracking-tight text-base text-zeqon-ink"
                >
                  Sign out of Zeqon?
                </h2>
                <p className="text-xs text-zeqon-muted mt-1 leading-relaxed">
                  You&apos;ll need to enter your email and password to sign back in.
                  Your synced progress and habits remain safely saved.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSignOut(false)}
                className="neu-btn py-2.5 rounded-xl text-xs font-semibold text-zeqon-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmSignOut(false);
                  onCloseMobile();
                  logoutAccount();
                }}
                className="py-2.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors"
              >
                Yes, Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
