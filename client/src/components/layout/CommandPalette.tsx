import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { EPOCH_MONTH_KEY } from '../../../../shared/constants';
import { toMonthKey } from '../../../../shared/dateUtils';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { ModuleId } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { GlossIconName } from '../icons/glosslineData';

interface CommandItem {
  id: string;
  group: 'Modules' | 'Habits' | 'To-Do' | 'Actions';
  label: string;
  hint?: string;
  icon: GlossIconName;
  active?: boolean;
  run: () => void;
}

const MODULE_COMMANDS: Array<{ id: ModuleId; label: string; icon: GlossIconName }> = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home' },
  { id: 'habits', label: 'Habit Tracker', icon: 'calendar-check' },
  { id: 'todos', label: 'To-Do List', icon: 'check' },
  { id: 'workouts', label: 'Workout Logger', icon: 'activity' },
  { id: 'goals', label: 'Goals', icon: 'compass' },
  { id: 'gaps', label: 'Gaps', icon: 'chart-line' },
  { id: 'leaderboard', label: 'Leaderboard', icon: 'trophy' },
  { id: 'achievements', label: 'Achievements', icon: 'medal' },
  { id: 'profile', label: 'Profile', icon: 'shield-check' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
];

export const CommandPalette: React.FC<{
  open: boolean;
  onClose: () => void;
  onNavigate: (id: ModuleId) => void;
  onOpenFocus?: () => void;
}> = memo(({ open, onClose, onNavigate, onOpenFocus }) => {
  const { state, pillars, toggleHabitToday, toggleTodo, updateSettings } = useZeqon();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIdx(0);
    }
  }, [open]);

  const items: CommandItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: CommandItem[] = [];

    MODULE_COMMANDS.forEach((m) => {
      list.push({
        id: `mod-${m.id}`,
        group: 'Modules',
        label: `Go to ${m.label}`,
        hint: 'Module',
        icon: m.icon,
        run: () => {
          onNavigate(m.id);
          onClose();
        },
      });
    });

    const currentMonthKey = toMonthKey();
    state.habits
      .filter((h) => (h.monthKey || EPOCH_MONTH_KEY) === currentMonthKey)
      .forEach((h) => {
      list.push({
        id: `hab-${h.id}`,
        group: 'Habits',
        label: `${h.completedToday ? 'Uncheck' : 'Check'}: ${h.title}`,
        hint: `${pillars[h.pillar]?.shortLabel ?? ''} +${h.xp} XP`,
        icon: h.completedToday ? 'check' : 'calendar-check',
        active: h.completedToday,
        run: () => {
          toggleHabitToday(h.id);
        },
      });
    });

    (state.todos ?? []).forEach((t) => {
      list.push({
        id: `todo-${t.id}`,
        group: 'To-Do',
        label: `${t.done ? 'Reopen' : 'Complete'}: ${t.title}`,
        hint: `${t.horizon} • ${t.priority}`,
        icon: 'check',
        active: t.done,
        run: () => {
          toggleTodo(t.id);
        },
      });
    });

    if (onOpenFocus) {
      list.push({
        id: 'act-focus',
        group: 'Actions',
        label: 'Open Focus / Deep Work Timer',
        hint: 'Focus',
        icon: 'sparkles',
        run: () => {
          onOpenFocus();
          onClose();
        },
      });
    }

    list.push({
      id: 'act-theme',
      group: 'Actions',
      label: `Switch to ${
        state.settings.theme === 'light' ? 'Obsidian Dark' : 'Mineral Light'
      } theme`,
      hint: 'Theme',
      icon: state.settings.theme === 'light' ? 'moon' : 'sun',
      run: () => {
        updateSettings({
          theme: state.settings.theme === 'light' ? 'dark' : 'light',
        });
        onClose();
      },
    });

    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.hint?.toLowerCase().includes(q) ?? false)
    );
  }, [query, state.habits, state.todos, state.settings.theme, pillars, onNavigate, onClose, onOpenFocus, toggleHabitToday, toggleTodo, updateSettings]);

  useEffect(() => {
    if (selectedIdx >= items.length) {
      setSelectedIdx(Math.max(0, items.length - 1));
    }
  }, [items.length, selectedIdx]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIdx]?.scrollIntoView({ block: 'nearest' });
  }, [open, selectedIdx]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && items[selectedIdx]) {
      e.preventDefault();
      items[selectedIdx].run();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4"
      onKeyDown={handleKeyDown}
    >
      <div
        className="fixed inset-0 bg-black/45 animate-fade-in"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg liquid-glass-strong rounded-2xl overflow-hidden animate-enter">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-black/[0.06] dark:border-white/[0.08]">
          <GlossIcon name="search" size={16} className="text-zeqon-subtle" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder="Jump to module, tick a habit, or switch theme..."
            className="flex-1 bg-transparent text-sm text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
          />
          <kbd className="px-2 py-0.5 rounded-md neu-inset text-[10px] font-semibold text-zeqon-ink">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-2 space-y-1">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-zeqon-muted">
              No matching commands.
            </p>
          ) : (
            items.map((item, idx) => {
              const selected = idx === selectedIdx;
              const showGroupHeader =
                idx === 0 || items[idx - 1].group !== item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-3 pt-2 pb-0.5 text-[10px] font-bold uppercase tracking-widest text-zeqon-subtle">
                      {item.group}
                    </div>
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => {
                      if (selectedIdx !== idx) setSelectedIdx(idx);
                    }}
                    onClick={item.run}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left ${
                      selected
                        ? 'bg-black/[0.06] dark:bg-white/[0.09] text-zeqon-ink'
                        : 'text-zeqon-muted'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <GlossIcon
                        name={item.icon}
                        size={15}
                        className={
                          item.active || selected ? 'text-zeqon-accent' : ''
                        }
                      />
                      <span className="text-xs font-medium truncate">
                        {item.label}
                      </span>
                    </span>
                    {item.hint && (
                      <span className="text-[10px] font-semibold text-zeqon-subtle ml-2 flex-shrink-0">
                        {item.hint}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
});
