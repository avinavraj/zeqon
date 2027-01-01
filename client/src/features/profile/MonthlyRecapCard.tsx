import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  EPOCH_MONTH_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  formatMonthKeyLabel,
  getHabitEffectiveMissDates,
  getMonthBounds,
} from '../../../../shared/dateUtils';
import {
  getRankTitle,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { useClock } from '../../hooks/useClock';
import { MonthNavigator } from '../../components/ui/MonthNavigator';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const MonthlyRecapCard: React.FC = () => {
  const { state, authUser, userTotalXp, userStreak } = useZeqonData();
  const { todayKey, currentMonthKey } = useClock();
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const prevMonthKeyRef = useRef(currentMonthKey);
  useEffect(() => {
    if (prevMonthKeyRef.current !== currentMonthKey) {
      const prev = prevMonthKeyRef.current;
      prevMonthKeyRef.current = currentMonthKey;
      setSelectedMonth((curr) => (curr === prev ? currentMonthKey : curr));
    }
  }, [currentMonthKey]);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const monthLabel = useMemo(
    () => formatMonthKeyLabel(selectedMonth),
    [selectedMonth]
  );
  const rank = getRankTitle(userTotalXp);
  const displayName = state.settings.displayName || authUser?.displayName || 'User';
  const handle = state.settings.handle || authUser?.handle || '@user';

  const recap = useMemo(() => {
    const { start, end, daysInMonth } = getMonthBounds(selectedMonth);
    const habits = state.habits.filter(
      (h) => (h.monthKey || EPOCH_MONTH_KEY) === selectedMonth
    );
    const workouts = state.workouts.filter((w) =>
      w.dateISO.startsWith(selectedMonth)
    );
    const goals = state.goals.filter(
      (g) => (g.monthKey || EPOCH_MONTH_KEY) === selectedMonth
    );

    const dayXp = Array.from({ length: daysInMonth }, () => 0);
    let habitChecks = 0;
    let habitXp = 0;
    const activeDates = new Set<string>();

    for (const h of habits) {
      const doneDates = (h.completedDates ?? []).filter(
        (dt) => dt >= start && dt <= end
      );
      for (const dt of doneDates) {
        habitChecks += 1;
        habitXp += FIXED_HABIT_XP;
        activeDates.add(dt);
        const dayIdx = Number(dt.slice(8, 10)) - 1;
        if (dayIdx >= 0 && dayIdx < daysInMonth) {
          dayXp[dayIdx] += FIXED_HABIT_XP;
        }
      }
      const floorDates = (h.floorDates ?? []).filter(
        (dt) => dt >= start && dt <= end
      );
      for (const dt of floorDates) {
        habitChecks += 1;
        habitXp += FIXED_HABIT_FLOOR_XP;
        activeDates.add(dt);
        const dayIdx = Number(dt.slice(8, 10)) - 1;
        if (dayIdx >= 0 && dayIdx < daysInMonth) {
          dayXp[dayIdx] += FIXED_HABIT_FLOOR_XP;
        }
      }
      for (const u of h.urgeSurfs ?? []) {
        if (u.dateKey >= start && u.dateKey <= end) {
          habitXp += FIXED_URGE_SURF_XP;
          activeDates.add(u.dateKey);
          const dayIdx = Number(u.dateKey.slice(8, 10)) - 1;
          if (dayIdx >= 0 && dayIdx < daysInMonth) {
            dayXp[dayIdx] += FIXED_URGE_SURF_XP;
          }
        }
      }
      const misses = getHabitEffectiveMissDates({
        completedDates: h.completedDates ?? [],
        missedDates: h.missedDates ?? [],
        floorDates: h.floorDates ?? [],
        shieldDates: h.shieldDates ?? [],
        createdAt: h.createdAt,
        monthKey: selectedMonth,
        todayKey,
      });
      habitXp -= misses.length * FIXED_HABIT_MISS_XP;
    }

    let focusXp = 0;
    for (const f of state.focusSessions ?? []) {
      if (f.dateKey >= start && f.dateKey <= end) {
        const fx = getFixedFocusXp(f.durationMin);
        focusXp += fx;
        activeDates.add(f.dateKey);
        const dayIdx = Number(f.dateKey.slice(8, 10)) - 1;
        if (dayIdx >= 0 && dayIdx < daysInMonth) {
          dayXp[dayIdx] += fx;
        }
      }
    }

    let workoutXp = 0;
    let workoutMinutes = 0;
    for (const w of workouts) {
      const wXp = getFixedWorkoutXp(w.intensity);
      workoutXp += wXp;
      workoutMinutes += w.durationMin;
      activeDates.add(w.dateISO);
      const dayIdx = Number(w.dateISO.slice(8, 10)) - 1;
      if (dayIdx >= 0 && dayIdx < daysInMonth) {
        dayXp[dayIdx] += wXp;
      }
    }

    let goalXp = 0;
    for (const g of goals) {
      const doneMs = g.milestones.filter((m) => m.done).length;
      goalXp += doneMs * FIXED_MILESTONE_XP + (g.status === 'completed' ? FIXED_GOAL_XP : 0);
    }

    const monthlyXp = habitXp + workoutXp + goalXp + focusXp;
    const maxDayXp = Math.max(1, ...dayXp);
    const elapsedDays =
      selectedMonth === currentMonthKey
        ? Math.max(1, Number(todayKey.slice(8, 10)))
        : selectedMonth < currentMonthKey
          ? daysInMonth
          : 0;
    const habitRatePct =
      habits.length > 0 && elapsedDays > 0
        ? Math.min(100, Math.round((habitChecks / (habits.length * elapsedDays)) * 100))
        : 0;

    return {
      monthlyXp,
      habitChecks,
      habitCount: habits.length,
      workoutCount: workouts.length,
      workoutMinutes,
      activeDays: activeDates.size,
      daysInMonth,
      habitRatePct,
      dayXp,
      maxDayXp,
    };
  }, [state.habits, state.workouts, state.goals, state.focusSessions, selectedMonth, currentMonthKey, todayKey]);

  const handleCopyText = async () => {
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/u/${encodeURIComponent(handle.replace(/^@+/, '').toLowerCase())}`
        : '';
    const text = [
      `Zeqon ${monthLabel} Recap — ${displayName} (${handle})`,
      `• Monthly XP: ${recap.monthlyXp.toLocaleString()} XP (${rank.tier} • Lvl ${rank.level})`,
      `• Active Days: ${recap.activeDays}/${recap.daysInMonth} • Streak: ${userStreak}d`,
      `• Habits: ${recap.habitChecks} checks (${recap.habitRatePct}%) • Workouts: ${recap.workoutCount}`,
      shareUrl,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const handleDownloadPng = () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const width = 1080;
      const height = 608;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Obsidian gradient background
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#0c0e11');
      bg.addColorStop(0.6, '#101519');
      bg.addColorStop(1, '#0d1a1c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle teal radial glow
      const glow = ctx.createRadialGradient(900, 120, 40, 900, 120, 460);
      glow.addColorStop(0, 'rgba(109, 232, 227, 0.14)');
      glow.addColorStop(1, 'rgba(109, 232, 227, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Outer rounded border
      roundRect(ctx, 28, 28, width - 56, height - 56, 28);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Eyebrow & Brand
      ctx.fillStyle = '#6de8e3';
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('ZEQON  •  MONTHLY RECAP', 72, 92);

      ctx.fillStyle = '#8b95a2';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      const rightLabel = monthLabel.toUpperCase();
      const labelW = ctx.measureText(rightLabel).width;
      ctx.fillText(rightLabel, width - 72 - labelW, 92);

      // Name & rank
      ctx.fillStyle = '#edf0f2';
      ctx.font = '700 44px Georgia, serif';
      ctx.fillText(displayName, 72, 162, width - 144);

      ctx.fillStyle = '#9aa4b2';
      ctx.font = '500 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${handle}   •   Lvl ${rank.level} ${rank.tier}`, 72, 200, width - 144);

      // 4 KPI Cards
      const stats = [
        { label: 'MONTHLY XP', value: recap.monthlyXp.toLocaleString() },
        { label: 'ACTIVE DAYS', value: `${recap.activeDays}/${recap.daysInMonth}` },
        { label: 'HABIT CHECKS', value: `${recap.habitChecks} (${recap.habitRatePct}%)` },
        { label: 'WORKOUTS', value: `${recap.workoutCount} (${recap.workoutMinutes}m)` },
      ];
      const cardW = 216;
      const gap = 24;
      stats.forEach((item, idx) => {
        const x = 72 + idx * (cardW + gap);
        const y = 248;
        roundRect(ctx, x, y, cardW, 128, 20);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#8b95a2';
        ctx.font = '700 13px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.label, x + 22, y + 40);

        ctx.fillStyle = idx === 0 ? '#6de8e3' : '#edf0f2';
        ctx.font = '700 32px system-ui, -apple-system, sans-serif';
        ctx.fillText(item.value, x + 22, y + 88, cardW - 44);
      });

      // Mini daily consistency strip
      ctx.fillStyle = '#8b95a2';
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.fillText('DAILY CONSISTENCY', 72, 434);

      const stripW = width - 144;
      const barGap = 8;
      const barW = (stripW - barGap * (recap.daysInMonth - 1)) / recap.daysInMonth;
      const barBaseY = 516;
      const maxBarH = 62;

      recap.dayXp.forEach((val, idx) => {
        const x = 72 + idx * (barW + barGap);
        const ratio = val > 0 ? Math.max(0.22, val / recap.maxDayXp) : 0.14;
        const h = Math.round(maxBarH * ratio);
        roundRect(ctx, x, barBaseY - h, barW, h, 5);
        ctx.fillStyle =
          val > 0
            ? `rgba(109, 232, 227, ${0.35 + 0.65 * (val / recap.maxDayXp)})`
            : 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
      });

      // Footer
      ctx.fillStyle = '#78828e';
      ctx.font = '500 16px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Current Streak: ${userStreak}d   •   All-Time XP: ${userTotalXp.toLocaleString()}`, 72, 556);
      const footerUrl =
        typeof window !== 'undefined' && window.location.host
          ? window.location.host
          : 'zeqon.vercel.app';
      const fw = ctx.measureText(footerUrl).width;
      ctx.fillText(footerUrl, width - 72 - fw, 556);

      const link = document.createElement('a');
      link.download = `zeqon-recap-${selectedMonth}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Shareable Card
          </p>
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Monthly Recap — {monthLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MonthNavigator monthKey={selectedMonth} onChange={setSelectedMonth} />
          <button
            type="button"
            onClick={handleCopyText}
            className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink"
          >
            {copied ? 'Copied!' : 'Copy Summary'}
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPng}
            className="neu-action px-3.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Save PNG
          </button>
        </div>
      </div>

      {/* Live Preview */}
      <div className="rounded-2xl p-4 sm:p-5 bg-[#0e1216] text-[#edf0f2] border border-white/[0.08] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#6de8e3]">
              Zeqon • {monthLabel}
            </p>
            <p className="font-serif text-lg sm:text-xl font-semibold truncate">
              {displayName}{' '}
              <span className="font-sans text-xs font-medium text-[#8b95a2]">
                {handle} • Lvl {rank.level} {rank.tier}
              </span>
            </p>
          </div>
          <span className="text-[11px] font-semibold text-[#d48938] tabular-nums flex-shrink-0">
            {userStreak}d streak
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Monthly XP', value: recap.monthlyXp.toLocaleString(), accent: true },
            { label: 'Active Days', value: `${recap.activeDays}/${recap.daysInMonth}` },
            { label: 'Habit Checks', value: `${recap.habitChecks} (${recap.habitRatePct}%)` },
            { label: 'Workouts', value: `${recap.workoutCount} (${recap.workoutMinutes}m)` },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-3 py-2.5"
            >
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#8b95a2]">
                {stat.label}
              </p>
              <p
                className={`text-base sm:text-lg font-bold tabular-nums mt-0.5 ${
                  stat.accent ? 'text-[#6de8e3]' : 'text-[#edf0f2]'
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div
          className="flex items-end gap-[3px] h-10"
          aria-label={`Daily activity bars for ${monthLabel}`}
        >
          {recap.dayXp.map((xp, idx) => {
            const pct = xp > 0 ? Math.max(22, Math.round((xp / recap.maxDayXp) * 100)) : 14;
            return (
              <div
                key={idx}
                title={`Day ${idx + 1}: ${xp} XP`}
                className="flex-1 rounded-sm transition-all"
                style={{
                  height: `${pct}%`,
                  backgroundColor:
                    xp > 0
                      ? `rgba(109, 232, 227, ${0.35 + 0.65 * (xp / recap.maxDayXp)})`
                      : 'rgba(255, 255, 255, 0.08)',
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
};
