import React, { useMemo } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import {
  getRankTitle,
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { ModuleId } from '../../types/zeqon';
import { useClock } from '../../hooks/useClock';
import { getPaletteShortcutLabel } from '../../lib/quickActions';
import { GlossIcon } from '../icons/GlossIcon';
import { GlossIconName } from '../icons/glosslineData';
import { ZeqonLogo } from '../icons/ZeqonLogo';
import { UserAvatar } from '../ui/UserAvatar';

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
    authUser,
  } = useZeqonData();
  const { updateSettings } = useZeqonActions();

  const collapsed = state.settings.compactSidebar;
  const rank = getRankTitle(userTotalXp);
  const { currentMonthKey } = useClock();
  const { remainingHabits, openTodos, weeklyPulse } = useMemo(() => {
    const currentHabits = state.habits.filter(
      (h) => (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey
    );
    const remaining = currentHabits.filter(
      (h) => !(h.completedToday || h.floorToday || h.shieldToday)
    ).length;
    const open = (state.todos ?? []).filter((t) => {
      if (t.done) return false;
      if (t.horizon === 'yearly' || t.horizon === 'lifetime') return true;
      return !t.monthKey || t.monthKey === currentMonthKey;
    }).length;
    const pulse = Array.from({ length: 7 }, (_, dayIdx) => {
      if (currentHabits.length === 0) return 0;
      const hits = currentHabits.filter((h) => {
        const offset = 7 - h.history7d.length;
        return dayIdx >= offset ? Boolean(h.history7d[dayIdx - offset]) : false;
      }).length;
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
            type="button"
            onClick={() =>
              updateSettings({ compactSidebar: !state.settings.compactSidebar })
            }
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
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

        {/* User Status Card — clicks open Profile module */}
        {!collapsed ? (
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            title="Open Profile & Activity Heatmap"
            className={`w-full text-left neu-pulse-card rounded-2xl p-3.5 mb-4 space-y-2.5 transition-opacity hover:opacity-95 ${
              activeModule === 'profile' ? 'ring-1 ring-zeqon-accent/45' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {authUser?.avatarUrl && (
                  <UserAvatar
                    src={authUser.avatarUrl}
                    name={state.settings.displayName}
                    initials={initials}
                    sizeClass="w-5 h-5"
                    className="rounded-lg flex-shrink-0 text-[9px]"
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
                      className="block w-full h-full rounded-[4px] origin-bottom transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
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
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            className={`w-full neu-inset rounded-2xl p-2 mb-4 flex flex-col items-center gap-1.5 hover:opacity-90 transition-opacity ${
              activeModule === 'profile' ? 'ring-1 ring-zeqon-accent/45' : ''
            }`}
            title={`${state.settings.displayName} • Lvl ${rank.level} (${userTotalXp.toLocaleString()} XP • ${userStreak}d streak) — Open Profile`}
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
          </button>
        )}

        {/* Primary Modules */}
        <nav className="space-y-2" aria-label="Primary Modules">
          {NAV_ITEMS.map((item) => {
            const isActive = activeModule === item.id;
            const badge = getBadge(item.id);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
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
              : 'w-full py-2 px-3 justify-between'
          }`}
          title={`Quick Jump (${getPaletteShortcutLabel()})`}
        >
          <span className="flex items-center gap-2">
            <GlossIcon name="search" size={14} />
            {!collapsed && <span>Quick Jump</span>}
          </span>
          {!collapsed && (
            <kbd className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] text-[9.5px] font-semibold text-zeqon-subtle">
              {getPaletteShortcutLabel()}
            </kbd>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('profile')}
          className={`rounded-xl flex items-center text-xs font-semibold transition-colors ${
            activeModule === 'profile'
              ? 'neu-inset text-zeqon-accent'
              : 'neu-btn text-zeqon-ink'
          } ${
            collapsed
              ? 'w-11 h-11 mx-auto justify-center'
              : 'w-full py-2 px-3 justify-between'
          }`}
          title={collapsed ? 'Open Profile' : undefined}
        >
          <span className="flex items-center gap-2 truncate">
            {authUser?.avatarUrl ? (
              <UserAvatar
                src={authUser.avatarUrl}
                name={state.settings.displayName}
                initials={initials}
                sizeClass="w-4 h-4"
                className="rounded-md flex-shrink-0 text-[8px]"
              />
            ) : (
              <GlossIcon
                name="shield-check"
                size={14}
                className="text-zeqon-muted"
              />
            )}
            {!collapsed && (
              <span className="truncate">
                {state.settings.displayName || authUser?.displayName || 'Profile'}
              </span>
            )}
          </span>
          {!collapsed && (
            <span className="text-[10px] uppercase tracking-wider text-zeqon-subtle flex-shrink-0">
              Profile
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
    </>
  );
};
