import React from 'react';
import { getRankTitle, useZeqon } from '../context/ZeqonContext';
import { ModuleId } from '../types/zeqon';
import { GlossIcon } from './icons/GlossIcon';
import { GlossIconName } from './icons/glosslineData';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: GlossIconName;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'habits', label: 'Habit Tracker', icon: 'calendar-check' },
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
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeModule,
  onSelect,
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
  } = useZeqon();

  const collapsed = state.settings.compactSidebar;
  const rank = getRankTitle(userTotalXp);
  const remainingHabits = state.habits.filter((h) => !h.completedToday).length;

  const getBadge = (id: ModuleId): string | null => {
    if (id === 'habits' && remainingHabits > 0) return `${remainingHabits}`;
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
      className={`h-full flex flex-col justify-between p-3.5 transition-all duration-300 ${
        collapsed ? 'w-[74px]' : 'w-[228px]'
      }`}
    >
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between mb-4 px-1">
          <button
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="w-8 h-8 rounded-xl neu-card flex items-center justify-center flex-shrink-0">
              <span className="font-serif text-base font-bold text-zeqon-accent">
                Z
              </span>
            </div>
            {!collapsed && (
              <div>
                <div className="font-serif text-lg leading-none tracking-tight text-zeqon-ink">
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
            className="hidden lg:flex w-7 h-7 rounded-xl neu-btn items-center justify-center text-zeqon-muted hover:text-zeqon-ink"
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

        {/* User Status Capsule */}
        {!collapsed ? (
          <div className="liquid-glass rounded-2xl p-3 mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zeqon-ink truncate">
                  {state.settings.displayName}
                </p>
                <p className="text-[11px] font-medium text-zeqon-accent">
                  Lvl {rank.level} • {rank.tier}
                </p>
              </div>
              <div className="flex items-center gap-1 px-2 py-0.5 rounded-full neu-inset text-[11px] font-semibold text-zeqon-warm tabular-nums">
                <GlossIcon name="sparkles" size={12} />
                {userStreak}d
              </div>
            </div>
            <div className="w-full h-1.5 rounded-full neu-inset overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${rank.levelProgressPct}%`,
                  backgroundColor: 'var(--accent-primary)',
                }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-zeqon-subtle mt-1.5 font-medium tabular-nums">
              <span>{userTotalXp.toLocaleString()} XP</span>
              <span>{rank.nextLevelXp.toLocaleString()} next</span>
            </div>
          </div>
        ) : (
          <div className="flex justify-center mb-5">
            <div
              className="w-10 h-10 rounded-xl liquid-glass flex items-center justify-center text-[11px] font-bold text-zeqon-accent tabular-nums"
              title={`${state.settings.displayName} • ${userTotalXp} XP`}
            >
              L{rank.level}
            </div>
          </div>
        )}

        {/* 8 Modules */}
        <nav className="space-y-1" aria-label="Primary Modules">
          {NAV_ITEMS.map((item) => {
            const isActive = activeModule === item.id;
            const badge = getBadge(item.id);

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center px-0' : 'justify-between px-3'
                } py-2 rounded-xl text-[12.5px] transition-all duration-150 ${
                  isActive
                    ? 'neu-highlight font-semibold'
                    : 'text-zeqon-muted font-medium hover:text-zeqon-ink hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <GlossIcon
                    name={item.icon}
                    size={17}
                    className={isActive ? 'text-white' : ''}
                  />
                  {!collapsed && <span>{item.label}</span>}
                </span>

                {!collapsed && badge && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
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
          onClick={() =>
            updateSettings({
              theme: state.settings.theme === 'light' ? 'dark' : 'light',
            })
          }
          className={`w-full neu-btn rounded-xl py-2 ${
            collapsed ? 'px-0 justify-center' : 'px-3 justify-between'
          } flex items-center text-xs font-semibold text-zeqon-ink`}
        >
          <span className="flex items-center gap-2">
            <GlossIcon
              name={state.settings.theme === 'light' ? 'moon' : 'sun'}
              size={14}
              className={
                state.settings.theme === 'light'
                  ? 'text-zeqon-accent'
                  : 'text-zeqon-warm'
              }
            />
            {!collapsed && (
              <span>
                {state.settings.theme === 'light' ? 'Obsidian' : 'Mineral'}
              </span>
            )}
          </span>
          {!collapsed && (
            <span className="text-[10px] uppercase tracking-wider text-zeqon-subtle">
              Theme
            </span>
          )}
        </button>

        {!collapsed && (
          <div className="px-3 py-2 rounded-xl neu-inset flex items-center justify-between text-[11px]">
            <span className="text-zeqon-muted font-medium truncate">
              {state.settings.squadName}
            </span>
            <span className="font-semibold text-zeqon-warm flex-shrink-0">
              4 Active
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block sticky top-0 h-screen flex-shrink-0 border-r border-black/[0.06] dark:border-white/[0.06] bg-zeqon-base/90 backdrop-blur-xl">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full bg-zeqon-base shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
};
