import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { WorkoutSession } from '../../types/zeqon';

function computeSummaryStats(workout: WorkoutSession) {
  let completedSets = 0;
  let totalReps = 0;
  let totalHoldSec = 0;
  let tonnageKg = 0;
  for (const ex of workout.exercises) {
    if (ex.setEntries && ex.setEntries.length > 0) {
      const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
      if (done.length === 0) continue;
      completedSets += done.length;
      for (const s of done) {
        if (ex.unit === 'reps') {
          totalReps += s.value;
          if (s.weightKg && s.weightKg > 0) tonnageKg += s.value * s.weightKg;
        } else if (ex.unit === 'sec') {
          totalHoldSec += s.value;
        } else if (ex.unit === 'min') {
          totalHoldSec += s.value * 60;
        } else if (ex.unit === 'kg' && s.value > 0) {
          tonnageKg += s.value;
        }
      }
    } else {
      completedSets += ex.sets;
      if (ex.unit === 'reps') totalReps += ex.sets * ex.amount;
      else if (ex.unit === 'sec') totalHoldSec += ex.sets * ex.amount;
      else if (ex.unit === 'min') totalHoldSec += ex.sets * ex.amount * 60;
      else if (ex.unit === 'kg' && ex.amount > 0) tonnageKg += ex.sets * ex.amount;
    }
  }
  return {
    completedSets,
    totalReps,
    totalHoldSec,
    tonnageKg: Math.round(tonnageKg),
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderCardToCanvas(
  canvas: HTMLCanvasElement,
  workout: WorkoutSession,
  prExerciseIds: string[],
  weekStreak: number
) {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontSans =
    'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const stats = computeSummaryStats(workout);

  // Matte charcoal background
  ctx.fillStyle = '#0e1013';
  ctx.fillRect(0, 0, W, H);

  // Outer card frame (hairline border, zero glow)
  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 40);
  ctx.fillStyle = '#14171c';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.stroke();

  // Top header row
  ctx.fillStyle = '#5eead4';
  ctx.beginPath();
  ctx.arc(118, 134, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `600 24px ${fontSans}`;
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.fillText(
    `${workout.category.toUpperCase()}  ·  ${workout.dateISO}`,
    142,
    142
  );

  if (weekStreak > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f97316';
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`${weekStreak}W STREAK`, W - 112, 142);
    ctx.textAlign = 'left';
  }

  // Title (auto-fit font size so full title fits cleanly)
  ctx.fillStyle = '#f4f6f8';
  const rawTitle = workout.title || 'Workout Session';
  let titleFontPx = 64;
  ctx.font = `600 ${titleFontPx}px ${fontSans}`;
  const maxTitleW = W - 224;
  while (titleFontPx > 38 && ctx.measureText(rawTitle).width > maxTitleW) {
    titleFontPx -= 4;
    ctx.font = `600 ${titleFontPx}px ${fontSans}`;
  }
  ctx.fillText(rawTitle, 112, 248, maxTitleW);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = `500 28px ${fontSans}`;
  ctx.fillText(
    `${workout.durationMin} min  ·  ${workout.intensity} effort  ·  +${workout.xpEarned} XP`,
    112,
    302
  );

  // Divider
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(112, 348, W - 224, 2);

  // 3-stat matte strip
  const boxW = (W - 224 - 40) / 3;
  const statItems = [
    { label: 'SETS', value: String(stats.completedSets) },
    {
      label: stats.totalReps > 0 ? 'REPS' : 'HOLD TIME',
      value:
        stats.totalReps > 0
          ? String(stats.totalReps)
          : `${Math.round(stats.totalHoldSec)}s`,
    },
    {
      label: stats.tonnageKg > 0 ? 'ADDED LOAD' : 'MOVEMENTS',
      value:
        stats.tonnageKg > 0
          ? `${stats.tonnageKg} kg`
          : String(workout.exercises.length),
    },
  ];
  statItems.forEach((item, i) => {
    const x = 112 + i * (boxW + 20);
    drawRoundedRect(ctx, x, 388, boxW, 148, 24);
    ctx.fillStyle = '#0e1013';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = `600 20px ${fontSans}`;
    ctx.fillText(item.label, x + 28, 434);

    ctx.fillStyle = '#f4f6f8';
    ctx.font = `600 54px ${fontSans}`;
    ctx.fillText(item.value, x + 28, 502, boxW - 56);
  });

  // Movements list
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.font = `600 20px ${fontSans}`;
  ctx.fillText('MOVEMENTS LOGGED', 112, 608);

  const shown = workout.exercises.slice(0, 7);
  shown.forEach((ex, i) => {
    const y = 640 + i * 76;
    drawRoundedRect(ctx, 112, y, W - 224, 64, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.025)';
    ctx.fill();

    const isPr = prExerciseIds.includes(ex.id);
    const nameStr = ex.name.length > 30 ? `${ex.name.slice(0, 29)}…` : ex.name;
    ctx.fillStyle = '#eef1f4';
    ctx.font = `500 28px ${fontSans}`;
    ctx.fillText(nameStr, 138, y + 42);

    if (isPr) {
      const nameW = ctx.measureText(nameStr).width;
      drawRoundedRect(ctx, 152 + nameW, y + 17, 56, 30, 8);
      ctx.fillStyle = 'rgba(249, 152, 32, 0.2)';
      ctx.fill();
      ctx.fillStyle = '#f99820';
      ctx.font = `700 18px ${fontSans}`;
      ctx.fillText('PR', 168, y + 38);
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.font = `600 26px ${fontSans}`;
    let rightLabel = `${ex.sets}×${ex.amount} ${ex.unit}`;
    if (ex.setEntries && ex.setEntries.length > 0 && ex.setEntries.length <= 4) {
      const done = ex.setEntries.filter((s) => s.completed && s.value > 0);
      const pool = done.length > 0 ? done : ex.setEntries;
      const vals = pool.map((s) => s.value);
      const allSame = vals.every((v) => v === vals[0]);
      if (!allSame) {
        rightLabel = `${vals.join(' / ')} ${ex.unit}`;
      }
    }
    ctx.fillText(rightLabel, W - 138, y + 41);
    ctx.textAlign = 'left';
  });

  if (workout.exercises.length > 7) {
    ctx.fillStyle = 'rgba(255,255,255,0.36)';
    ctx.font = `500 22px ${fontSans}`;
    ctx.fillText(
      `+ ${workout.exercises.length - 7} more exercises`,
      138,
      640 + 7 * 76 + 24
    );
  }

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(112, H - 156, W - 224, 2);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `600 24px ${fontSans}`;
  ctx.fillText('ZEQON', 112, H - 102);

  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.font = `500 22px ${fontSans}`;
  ctx.textAlign = 'right';
  ctx.fillText('REWIRE OS', W - 112, H - 102);
  ctx.textAlign = 'left';
}

export const WorkoutSummaryShareModal: React.FC<{
  workout: WorkoutSession | null;
  prExerciseIds: string[];
  weekStreak: number;
  onClose: () => void;
}> = ({ workout, prExerciseIds, weekStreak, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [canShareFile, setCanShareFile] = useState(false);
  useDialogA11y(Boolean(workout), onClose, dialogRef);

  useEffect(() => {
    if (!workout || !canvasRef.current) return;
    renderCardToCanvas(canvasRef.current, workout, prExerciseIds, weekStreak);
    let shareable = false;
    try {
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        typeof File === 'function'
      ) {
        const probe = new File([new Uint8Array([0])], 'probe.png', {
          type: 'image/png',
        });
        shareable = navigator.canShare({ files: [probe] });
      }
    } catch {
      shareable = false;
    }
    setCanShareFile(shareable);
  }, [workout, prExerciseIds, weekStreak]);

  if (!workout) return null;

  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(workout.dateISO)
    ? workout.dateISO
    : 'session';
  const slug =
    workout.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'workout';
  const fileName = `zeqon-${safeDate}-${slug}.png`;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = fileName;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleShare = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) {
        handleDownload();
        return;
      }
      try {
        const file = new File([blob], fileName, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: workout.title,
            text: `Logged ${workout.title} on Zeqon`,
          });
          return;
        }
      } catch (err) {
        if ((err as { name?: string } | null)?.name === 'AbortError') {
          return;
        }
      }
      handleDownload();
    }, 'image/png');
  };

  return createPortal(
    <div className="fixed inset-0 h-[100dvh] z-[130] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/65 animate-fade-in"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Share workout summary card"
        className="relative z-10 w-full max-w-md bg-zeqon-base border border-black/[0.08] dark:border-white/[0.08] rounded-3xl p-4 space-y-3 animate-enter"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Summary Card
            </p>
            <h3 className="text-sm font-semibold text-zeqon-ink truncate">
              {workout.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl neu-btn flex items-center justify-center text-zeqon-muted hover:text-zeqon-ink"
            aria-label="Close share card"
          >
            <GlossIcon name="close" size={14} />
          </button>
        </div>

        <div className="rounded-2xl overflow-hidden border border-black/[0.08] dark:border-white/[0.08] bg-[#0e1013]">
          <canvas
            ref={canvasRef}
            className="w-full h-auto block"
            aria-label="Workout summary card preview"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="flex-1 min-h-[42px] rounded-xl neu-action text-xs font-semibold"
          >
            Download PNG
          </button>
          {canShareFile && (
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[42px] px-4 rounded-xl neu-btn text-xs font-semibold text-zeqon-ink"
            >
              Share
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
