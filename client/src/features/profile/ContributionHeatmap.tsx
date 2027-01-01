import React, { memo, useMemo, useState } from 'react';
import { FIXED_HABIT_XP } from '../../../../shared/constants';
import { toDateKey } from '../../../../shared/dateUtils';
import { useZeqonData } from '../../app/providers/ZeqonContext';
import { useClock } from '../../hooks/useClock';
import type { PublicDailyActivity } from '../../lib/api';

interface ContributionHeatmapProps {
  /** Optional anonymized activity feed when viewing another user's public profile */
  externalActivity?: PublicDailyActivity[];
}

type ActivityFilter = 'all' | 'habits' | 'workouts';
type RangeMode = '6m' | '12m';

interface DaySummary {
  dateKey: string;
  dayOfWeek: number; // 0=Sun..6=Sat
  monthIdx: number;
  dayNum: number;
  habitCount: number;
  workoutCount: number;
  workoutTitles: string[];
  xp: number;
  isFuture: boolean;
  isToday: boolean;
  score: number;
  level: 0 | 1 | 2 | 3 | 4;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function computeLongestStreak(sortedDates: string[]): number {
  if (sortedDates.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sortedDates.length; i++) {
    const prev = new Date(`${sortedDates[i - 1]}T12:00:00Z`).getTime();
    const next = new Date(`${sortedDates[i]}T12:00:00Z`).getTime();
    const diffDays = Math.round((next - prev) / 86400000);
    if (diffDays === 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else if (diffDays > 1) {
      cur = 1;
    }
  }
  return best;
}

function formatReadableDate(dateKey: string): string {
  const dt = new Date(`${dateKey}T12:00:00`);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getIntensityLevel(score: number, maxScore: number): 0 | 1 | 2 | 3 | 4 {
  if (score <= 0) return 0;
  const denom = Math.max(4, maxScore);
  const ratio = score / denom;
  if (ratio >= 0.78) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

const LEVEL_STYLES: Record<0 | 1 | 2 | 3 | 4, React.CSSProperties> = {
  0: {},
  1: { backgroundColor: 'var(--accent-primary)', opacity: 0.24 },
  2: { backgroundColor: 'var(--accent-primary)', opacity: 0.48 },
  3: { backgroundColor: 'var(--accent-primary)', opacity: 0.74 },
  4: { backgroundColor: 'var(--accent-primary)', opacity: 1 },
};

export const ContributionHeatmap: React.FC<ContributionHeatmapProps> = memo(({
  externalActivity,
}) => {
  const { state } = useZeqonData();
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [range, setRange] = useState<RangeMode>('6m');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { todayKey } = useClock();

  const { weeks, monthLabels, stats, byDate } = useMemo(() => {
    const habitMap = new Map<string, { count: number; xp: number }>();
    const workoutMap = new Map<string, { count: number; xp: number; titles: string[] }>();

    if (externalActivity) {
      for (const entry of externalActivity) {
        if (entry.habitCount > 0) {
          habitMap.set(entry.dateKey, {
            count: entry.habitCount,
            xp: entry.habitCount * FIXED_HABIT_XP,
          });
        }
        if (entry.workoutCount > 0) {
          workoutMap.set(entry.dateKey, {
            count: entry.workoutCount,
            xp: Math.max(0, entry.xp - entry.habitCount * FIXED_HABIT_XP),
            titles: [],
          });
        }
      }
    } else {
      for (const h of state.habits) {
        for (const dt of h.completedDates ?? []) {
          const cur = habitMap.get(dt) ?? { count: 0, xp: 0 };
          cur.count += 1;
          cur.xp += h.xp;
          habitMap.set(dt, cur);
        }
        for (const dt of h.floorDates ?? []) {
          const cur = habitMap.get(dt) ?? { count: 0, xp: 0 };
          cur.count += 1;
          cur.xp += 10;
          habitMap.set(dt, cur);
        }
        for (const dt of h.shieldDates ?? []) {
          const cur = habitMap.get(dt) ?? { count: 0, xp: 0 };
          cur.count += 1;
          habitMap.set(dt, cur);
        }
        for (const u of h.urgeSurfs ?? []) {
          const cur = habitMap.get(u.dateKey) ?? { count: 0, xp: 0 };
          cur.xp += u.xpEarned || 15;
          habitMap.set(u.dateKey, cur);
        }
      }

      for (const f of state.focusSessions ?? []) {
        const cur = habitMap.get(f.dateKey) ?? { count: 0, xp: 0 };
        cur.xp += f.xpEarned || 0;
        habitMap.set(f.dateKey, cur);
      }

      for (const w of state.workouts) {
        const cur = workoutMap.get(w.dateISO) ?? { count: 0, xp: 0, titles: [] };
        cur.count += 1;
        cur.xp += w.xpEarned;
        cur.titles.push(w.title);
        workoutMap.set(w.dateISO, cur);
      }
    }

    const totalWeeks = range === '6m' ? 26 : 52;
    const today = new Date(`${todayKey}T12:00:00`);
    const endSaturday = new Date(today);
    endSaturday.setDate(today.getDate() + (6 - today.getDay()));

    const startSunday = new Date(endSaturday);
    startSunday.setDate(endSaturday.getDate() - (totalWeeks * 7 - 1));

    const rawDays: Array<Omit<DaySummary, 'level'>> = [];
    let maxScore = 0;

    for (let i = 0; i < totalWeeks * 7; i++) {
      const dt = new Date(startSunday);
      dt.setDate(startSunday.getDate() + i);
      const key = toDateKey(dt);
      const isFuture = key > todayKey;
      const hab = habitMap.get(key);
      const wo = workoutMap.get(key);
      const habitCount = hab?.count ?? 0;
      const workoutCount = wo?.count ?? 0;
      const xp =
        filter === 'habits'
          ? hab?.xp ?? 0
          : filter === 'workouts'
            ? wo?.xp ?? 0
            : (hab?.xp ?? 0) + (wo?.xp ?? 0);
      const score =
        filter === 'habits'
          ? habitCount
          : filter === 'workouts'
            ? workoutCount * 3
            : habitCount + workoutCount * 3;
      if (!isFuture && score > maxScore) maxScore = score;
      rawDays.push({
        dateKey: key,
        dayOfWeek: dt.getDay(),
        monthIdx: dt.getMonth(),
        dayNum: dt.getDate(),
        habitCount,
        workoutCount,
        workoutTitles: wo?.titles ?? [],
        xp,
        isFuture,
        isToday: key === todayKey,
        score,
      });
    }

    const cols: DaySummary[][] = [];
    const map = new Map<string, DaySummary>();
    const labels: Array<{ colIdx: number; label: string }> = [];
    let lastMonth = -1;

    let activeDays = 0;
    let totalChecks = 0;
    let totalSessions = 0;
    const activeDates: string[] = [];

    for (let w = 0; w < totalWeeks; w++) {
      const col: DaySummary[] = [];
      for (let d = 0; d < 7; d++) {
        const raw = rawDays[w * 7 + d];
        const summary: DaySummary = {
          ...raw,
          level: raw.isFuture ? 0 : getIntensityLevel(raw.score, maxScore),
        };
        col.push(summary);
        map.set(summary.dateKey, summary);
        if (!summary.isFuture && summary.score > 0) {
          activeDays += 1;
          activeDates.push(summary.dateKey);
        }
        if (!summary.isFuture) {
          totalChecks += summary.habitCount;
          totalSessions += summary.workoutCount;
        }
      }
      const firstOfWeek = col[0];
      if (firstOfWeek.monthIdx !== lastMonth) {
        if (labels.length === 0 || w - labels[labels.length - 1].colIdx >= 2) {
          labels.push({ colIdx: w, label: MONTH_SHORT[firstOfWeek.monthIdx] });
        }
        lastMonth = firstOfWeek.monthIdx;
      }
      cols.push(col);
    }

    activeDates.sort();
    return {
      weeks: cols,
      monthLabels: labels,
      byDate: map,
      stats: {
        activeDays,
        totalChecks,
        totalSessions,
        longestStreak: computeLongestStreak(activeDates),
      },
    };
  }, [externalActivity, state.habits, state.workouts, filter, range, todayKey]);

  const inspected = selectedKey ? byDate.get(selectedKey) : byDate.get(todayKey);

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Consistency Matrix
          </p>
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Activity Heatmap
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="neu-inset rounded-xl p-1 flex gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'habits', label: 'Habits' },
                { id: 'workouts', label: 'Workouts' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold transition-colors ${
                  filter === opt.id
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="neu-inset rounded-xl p-1 flex gap-1">
            {(['6m', '12m'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold uppercase transition-colors ${
                  range === r
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="neu-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Active Days
          </p>
          <p className="text-lg font-bold text-zeqon-ink tabular-nums">
            {stats.activeDays}
          </p>
        </div>
        <div className="neu-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Habit Checks
          </p>
          <p className="text-lg font-bold text-zeqon-ink tabular-nums">
            {stats.totalChecks}
          </p>
        </div>
        <div className="neu-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Sessions
          </p>
          <p className="text-lg font-bold text-zeqon-ink tabular-nums">
            {stats.totalSessions}
          </p>
        </div>
        <div className="neu-inset rounded-xl px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Longest Streak
          </p>
          <p className="text-lg font-bold text-zeqon-accent tabular-nums">
            {stats.longestStreak}d
          </p>
        </div>
      </div>

      {/* Heatmap Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-2 min-w-max">
          {/* Weekday labels */}
          <div className="grid grid-rows-7 gap-[4px] pt-5 pr-1 text-[9.5px] font-medium text-zeqon-subtle">
            <span className="h-[13px] leading-[13px]" />
            <span className="h-[13px] leading-[13px]">Mon</span>
            <span className="h-[13px] leading-[13px]" />
            <span className="h-[13px] leading-[13px]">Wed</span>
            <span className="h-[13px] leading-[13px]" />
            <span className="h-[13px] leading-[13px]">Fri</span>
            <span className="h-[13px] leading-[13px]" />
          </div>

          <div>
            {/* Month labels */}
            <div className="relative h-5 mb-0">
              {monthLabels.map((m) => (
                <span
                  key={`${m.colIdx}-${m.label}`}
                  className="absolute top-0 text-[10px] font-semibold text-zeqon-muted whitespace-nowrap"
                  style={{ left: `${m.colIdx * 17}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            {/* Week columns */}
            <div className="flex gap-[4px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-[4px]">
                  {week.map((day) => {
                    const isSelected = inspected?.dateKey === day.dateKey;
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        disabled={day.isFuture}
                        onMouseEnter={() => setSelectedKey(day.dateKey)}
                        onFocus={() => setSelectedKey(day.dateKey)}
                        onClick={() => setSelectedKey(day.dateKey)}
                        aria-label={`${day.dateKey}: ${day.habitCount} habits, ${day.workoutCount} workouts`}
                        className={`w-[13px] h-[13px] rounded-[3.5px] transition-transform duration-100 ${
                          day.isFuture
                            ? 'opacity-20 bg-black/5 dark:bg-white/[0.04] cursor-default'
                            : day.level === 0
                              ? 'bg-black/[0.06] dark:bg-white/[0.055] hover:scale-125'
                              : 'hover:scale-125'
                        } ${
                          isSelected && !day.isFuture
                            ? 'ring-1 ring-zeqon-ink/60'
                            : day.isToday
                              ? 'ring-1 ring-zeqon-accent/70'
                              : ''
                        }`}
                        style={!day.isFuture ? LEVEL_STYLES[day.level] : undefined}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Day Inspector + Legend */}
      <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] text-zeqon-muted flex flex-wrap items-center gap-2 min-w-0">
          {inspected ? (
            <>
              <span className="font-semibold text-zeqon-ink">
                {formatReadableDate(inspected.dateKey)}
              </span>
              <span className="text-zeqon-subtle">•</span>
              <span className="tabular-nums">
                {inspected.habitCount}{' '}
                {inspected.habitCount === 1 ? 'habit' : 'habits'}
              </span>
              {inspected.workoutCount > 0 && (
                <>
                  <span className="text-zeqon-subtle">•</span>
                  <span className="truncate max-w-[260px]">
                    {inspected.workoutCount}{' '}
                    {inspected.workoutCount === 1 ? 'session' : 'sessions'}
                    {inspected.workoutTitles.length > 0
                      ? ` (${inspected.workoutTitles.join(', ')})`
                      : ''}
                  </span>
                </>
              )}
              {inspected.xp > 0 && (
                <span className="text-zeqon-accent font-semibold tabular-nums">
                  +{inspected.xp} XP
                </span>
              )}
            </>
          ) : (
            <span>Hover or tap any day square to inspect details.</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] text-zeqon-subtle">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={`w-[11px] h-[11px] rounded-[3px] ${
                lvl === 0 ? 'bg-black/[0.06] dark:bg-white/[0.055]' : ''
              }`}
              style={LEVEL_STYLES[lvl]}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
});
