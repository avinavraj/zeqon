import React from 'react';
import { getRankTitle, useZeqon } from '../context/ZeqonContext';
import { ModuleId } from '../types/zeqon';
import { GlossIcon } from './icons/GlossIcon';
import { GlossIconName } from './icons/glosslineData';
import { ZeqonLogo } from './icons/ZeqonLogo';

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
    updateSettings,
    authUser,
    logoutAccount,
  } = useZeqon();

  const collapsed = state.settings.compactSidebar;
  const rank = getRankTitle(userTotalXp);
  const remainingHabits = state.habits.filter((h) => !h.completedToday).length;
  const openTodos = (state.todos ?? []).filter((t) => !t.done).length;
  const weeklyPulse = Array.from({ length: 7 }, (_, dayIdx) => {
    if (state.habits.length === 0) return 0;
    const hits = state.habits.filter((h) => h.history7d[dayIdx]).length;
    return hits / state.habits.length;
  });
  const initials =
    state.settings.displayName
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2) || 'ZQ';

  const getBadge = (id: ModuleId): string | null => {
    if (id === 'habits' && remainingHabits > 0) return `${remainingHabits}`;
    if (id === 'todos' && openTodos > 0) return `${openTodos}`;
    if (id === 'gaps' && detectedGaps.length > 0) return `${detectedGaps.length}`;
    if (id === 'leaderboard') return `#${currentUserRank}`;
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
                  Transform OS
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
              : 'w-full py-2 px-3 justify-between'
          }`}
          title="Quick Command (⌘K / Ctrl+K)"
        >
          <span className="flex items-center gap-2">
            <GlossIcon name="search" size={14} />
            {!collapsed && <span>Quick Jump</span>}
          </span>
          {!collapsed && (
            <kbd className="px-1.5 py-0.5 rounded-md neu-inset text-[10px] font-semibold text-zeqon-ink">
              ⌘K
            </kbd>
          )}
        </button>

        {collapsed ? (
          <button
            type="button"
            onClick={() =>
              updateSettings({
                theme: state.settings.theme === 'light' ? 'dark' : 'light',
              })
            }
            className="w-11 h-11 mx-auto rounded-xl neu-btn flex items-center justify-center text-zeqon-ink active:scale-95 transition-transform duration-150"
            title={`Switch to ${
              state.settings.theme === 'light' ? 'Obsidian' : 'Mineral'
            } theme`}
            aria-label="Toggle theme"
          >
            <GlossIcon
              name={state.settings.theme === 'light' ? 'moon' : 'sun'}
              size={16}
              className={`transition-transform duration-200 ${
                state.settings.theme === 'light'
                  ? 'text-zeqon-accent'
                  : 'text-zeqon-warm'
              }`}
            />
          </button>
        ) : (
          <div
            role="group"
            aria-label="Theme switcher"
            className="relative neu-inset rounded-xl p-1 grid grid-cols-2"
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg neu-card transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                state.settings.theme === 'dark' ? 'translate-x-full' : 'translate-x-0'
              }`}
            />
            <button
              type="button"
              onClick={() => updateSettings({ theme: 'light' })}
              aria-pressed={state.settings.theme === 'light'}
              className={`relative z-10 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                state.settings.theme === 'light'
                  ? 'text-zeqon-ink'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              <GlossIcon
                name="sun"
                size={13}
                className={
                  state.settings.theme === 'light' ? 'text-zeqon-warm' : ''
                }
              />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ theme: 'dark' })}
              aria-pressed={state.settings.theme === 'dark'}
              className={`relative z-10 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                state.settings.theme === 'dark'
                  ? 'text-zeqon-ink'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              <GlossIcon
                name="moon"
                size={13}
                className={
                  state.settings.theme === 'dark' ? 'text-zeqon-accent' : ''
                }
              />
              <span>Dark</span>
            </button>
          </div>
        )}

        <button
          onClick={logoutAccount}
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
      <aside className="hidden lg:block sticky top-4 h-[calc(100vh-2rem)] my-4 ml-4 flex-shrink-0 neu-card rounded-3xl overflow-y-auto">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex p-3">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full neu-card rounded-3xl overflow-y-auto">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};
