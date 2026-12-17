import React, { useMemo, useState } from 'react';
import { useZeqon } from '../../context/ZeqonContext';
import { PILLAR_LIST, PILLARS } from '../../data/seedData';
import { LifePillar } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { ModuleHeader, PillarBadge, ProgressTrack } from '../ui/Primitives';

const DAY_COLUMNS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];

export const HabitsModule: React.FC = () => {
  const {
    state,
    toggleHabitDay,
    checkAllHabitsToday,
    addHabit,
    deleteHabit,
  } = useZeqon();

  const [filter, setFilter] = useState<LifePillar | 'all'>('all');
  const [query, setQuery] = useState('');

  // Quick-add spreadsheet row state
  const [newTitle, setNewTitle] = useState('');
  const [newPillar, setNewPillar] = useState<LifePillar>('discipline');
  const [newXp, setNewXp] = useState(25);
  const [newCue, setNewCue] = useState('');

  const visibleHabits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.habits.filter((h) => {
      const pillarOk = filter === 'all' || h.pillar === filter;
      const queryOk =
        !q ||
        h.title.toLowerCase().includes(q) ||
        (h.cue?.toLowerCase().includes(q) ?? false);
      return pillarOk && queryOk;
    });
  }, [state.habits, filter, query]);

  const completedToday = state.habits.filter((h) => h.completedToday).length;
  const pctToday =
    state.habits.length > 0
      ? Math.round((completedToday / state.habits.length) * 100)
      : 0;

  const weeklyRatePct =
    state.habits.length > 0
      ? Math.round(
          (state.habits.reduce(
            (sum, h) => sum + h.history7d.filter(Boolean).length / 7,
            0
          ) /
            state.habits.length) *
            100
        )
      : 0;

  const todayXp = state.habits
    .filter((h) => h.completedToday)
    .reduce((sum, h) => sum + h.xp, 0);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addHabit({
      title: newTitle.trim(),
      pillar: newPillar,
      xp: Math.max(5, Number(newXp) || 25),
      targetDaysPerWeek: 6,
      cue: newCue.trim() || undefined,
    });
    setNewTitle('');
    setNewCue('');
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="Habit Matrix"
        title="Habit Tracker"
        subtitle="Sheet-style check-in built for 10–20+ daily habits. Click any day cell to toggle completion or append a row below."
        actions={
          <button
            onClick={checkAllHabitsToday}
            disabled={completedToday === state.habits.length}
            className={`px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
              completedToday === state.habits.length
                ? 'neu-inset text-zeqon-subtle cursor-default'
                : 'neu-btn text-zeqon-accent'
            }`}
          >
            <GlossIcon name="calendar-check" size={15} />
            Check All Today
          </button>
        }
      />

      {/* Compact Metrics + Filter Toolbar */}
      <div className="liquid-glass rounded-2xl p-3.5 sm:p-4 mb-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 flex items-center gap-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Today
              </p>
              <p className="font-serif text-2xl text-zeqon-ink tabular-nums">
                {completedToday}/{state.habits.length}
              </p>
            </div>
            <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                7D Consistency
              </p>
              <p className="font-serif text-2xl text-zeqon-accent tabular-nums">
                {weeklyRatePct}%
              </p>
            </div>
            <div className="h-8 w-px bg-black/10 dark:bg-white/10" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                Habit XP
              </p>
              <p className="font-serif text-2xl text-zeqon-warm tabular-nums">
                +{todayXp}
              </p>
            </div>
          </div>

          <div className="md:col-span-3">
            <ProgressTrack percent={pctToday} color="var(--accent-primary)" height="sm" />
          </div>

          <div className="md:col-span-4">
            <div className="neu-inset rounded-2xl px-3.5 py-2 flex items-center gap-2">
              <GlossIcon name="search" size={14} className="text-zeqon-subtle flex-shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter 10–20 habits..."
                className="w-full bg-transparent text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
              filter === 'all'
                ? 'neu-action'
                : 'neu-btn text-zeqon-muted'
            }`}
          >
            All ({state.habits.length})
          </button>
          {PILLAR_LIST.map((p) => (
            <button
              key={p.id}
              onClick={() => setFilter(p.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                filter === p.id
                  ? 'neu-action'
                  : 'neu-btn text-zeqon-muted'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Google Sheets–style Habit Matrix */}
      <div className="neu-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left min-w-[820px]">
            <thead>
              <tr className="border-b border-black/[0.07] dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle">
                <th className="py-3 pl-4 pr-2 w-10 text-center">#</th>
                <th className="py-3 px-3">Habit</th>
                <th className="py-3 px-3 w-28">Pillar</th>
                <th className="py-3 px-2 w-16 text-right">XP</th>
                {DAY_COLUMNS.map((day, idx) => (
                  <th
                    key={day}
                    className={`py-3 px-1.5 w-12 text-center ${
                      idx === 6
                        ? 'text-zeqon-accent bg-black/[0.025] dark:bg-white/[0.03]'
                        : ''
                    }`}
                  >
                    {day}
                  </th>
                ))}
                <th className="py-3 px-3 w-20 text-center">Streak</th>
                <th className="py-3 px-3 w-20 text-right">Rate</th>
                <th className="py-3 pl-2 pr-4 w-10" />
              </tr>
            </thead>

            <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
              {visibleHabits.map((habit, rowIdx) => {
                const hits = habit.history7d.filter(Boolean).length;
                const ratePct = Math.round((hits / 7) * 100);
                const pColor = PILLARS[habit.pillar].color;

                return (
                  <tr
                    key={habit.id}
                    className="group hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="py-2 pl-4 pr-2 text-center text-[11px] font-medium text-zeqon-subtle tabular-nums">
                      {rowIdx + 1}
                    </td>

                    <td className="py-2 px-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[13px] font-medium ${
                            habit.completedToday
                              ? 'text-zeqon-muted'
                              : 'text-zeqon-ink'
                          }`}
                        >
                          {habit.title}
                        </span>
                        {habit.cue && (
                          <span className="text-[10px] text-zeqon-subtle hidden sm:inline flex-shrink-0">
                            {habit.cue}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2 px-3">
                      <PillarBadge pillar={habit.pillar} compact />
                    </td>

                    <td className="py-2 px-2 text-right text-xs font-semibold text-zeqon-accent tabular-nums">
                      +{habit.xp}
                    </td>

                    {habit.history7d.map((checked, dayIdx) => {
                      const isTodayCol = dayIdx === 6;
                      return (
                        <td
                          key={dayIdx}
                          className={`py-1.5 px-1.5 text-center ${
                            isTodayCol
                              ? 'bg-black/[0.025] dark:bg-white/[0.03]'
                              : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleHabitDay(habit.id, dayIdx)}
                            aria-label={`${habit.title} — ${DAY_COLUMNS[dayIdx]}`}
                            className={`w-7 h-7 mx-auto rounded-lg flex items-center justify-center transition-all ${
                              checked
                                ? 'text-white shadow-sm'
                                : isTodayCol
                                ? 'neu-btn text-transparent hover:border-zeqon-accent'
                                : 'neu-inset text-transparent opacity-70 hover:opacity-100'
                            }`}
                            style={
                              checked
                                ? {
                                    backgroundColor: isTodayCol
                                      ? pColor
                                      : 'var(--accent-primary)',
                                    opacity: isTodayCol ? 1 : 0.78,
                                  }
                                : {}
                            }
                          >
                            <GlossIcon name="check" size={14} />
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-2 px-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-zeqon-warm tabular-nums">
                        <GlossIcon name="sparkles" size={12} />
                        {habit.streak}d
                      </span>
                    </td>

                    <td className="py-2 px-3 text-right">
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          ratePct >= 80
                            ? 'text-zeqon-accent'
                            : ratePct < 55
                            ? 'text-zeqon-warm'
                            : 'text-zeqon-muted'
                        }`}
                      >
                        {ratePct}%
                      </span>
                    </td>

                    <td className="py-2 pl-2 pr-4 text-right">
                      <button
                        onClick={() => deleteHabit(habit.id)}
                        className="p-1.5 rounded-lg text-zeqon-subtle opacity-40 group-hover:opacity-100 hover:text-zeqon-warm transition-all"
                        title="Delete row"
                      >
                        <GlossIcon name="trash" size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {/* Inline Spreadsheet Quick-Add Row */}
              <tr className="bg-black/[0.015] dark:bg-white/[0.015]">
                <td className="py-2.5 pl-4 pr-2 text-center text-zeqon-accent">
                  <GlossIcon name="plus" size={14} className="mx-auto" />
                </td>
                <td colSpan={12} className="py-2 px-3 pr-4">
                  <form
                    onSubmit={handleQuickAdd}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="Add new habit row and press Enter..."
                      className="flex-1 min-w-[200px] neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
                    />
                    <input
                      type="text"
                      value={newCue}
                      onChange={(e) => setNewCue(e.target.value)}
                      placeholder="Time / Cue (optional)"
                      className="w-36 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
                    />
                    <select
                      value={newPillar}
                      onChange={(e) => setNewPillar(e.target.value as LifePillar)}
                      className="neu-inset rounded-xl px-2.5 py-1.5 text-xs text-zeqon-ink outline-none"
                    >
                      {PILLAR_LIST.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={5}
                      max={150}
                      step={5}
                      value={newXp}
                      onChange={(e) => setNewXp(Number(e.target.value))}
                      title="XP per check"
                      className="w-16 neu-inset rounded-xl px-2.5 py-1.5 text-xs text-center text-zeqon-ink outline-none tabular-nums"
                    />
                    <button
                      type="submit"
                      className="neu-action px-3.5 py-1.5 rounded-xl text-xs font-semibold flex-shrink-0"
                    >
                      Add Row
                    </button>
                  </form>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
