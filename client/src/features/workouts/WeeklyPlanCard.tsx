import React, { useState } from 'react';
import type { WorkoutTemplate } from '../../types/zeqon';
import {
  DAY_PLAN_META,
  getTodayWeekdayIndex,
  readWeeklyPlan,
  saveWeeklyPlan,
  WEEKDAY_LABELS,
  type DayPlanEntry,
  type DayPlanType,
  type WeekdayIndex,
  type WeeklyPlanMap,
} from './weeklyPlan';

const PLAN_TYPE_ORDER: DayPlanType[] = [
  'calisthenics',
  'yoga',
  'cardio',
  'recovery',
  'rest',
  'unset',
];

export const WeeklyPlanCard: React.FC<{
  templates?: WorkoutTemplate[];
  compact?: boolean;
  practice?: 'both' | 'calisthenics' | 'yoga';
  onStartLive?: (tpl?: WorkoutTemplate | null) => void;
  onStartYogaFlow?: () => void;
  onLogCardio?: (label: string) => void;
  onOpenWorkouts?: () => void;
}> = ({
  templates = [],
  compact = false,
  practice = 'both',
  onStartLive,
  onStartYogaFlow,
  onLogCardio,
  onOpenWorkouts,
}) => {
  const allowedPlanTypes = PLAN_TYPE_ORDER.filter((t) => {
    if (practice === 'calisthenics' && t === 'yoga') return false;
    if (practice === 'yoga' && t === 'calisthenics') return false;
    return true;
  });
  const [plan, setPlan] = useState<WeeklyPlanMap>(() => readWeeklyPlan());
  const [editing, setEditing] = useState(false);

  const todayIdx = getTodayWeekdayIndex();
  const todayMeta = WEEKDAY_LABELS[todayIdx];
  const todayEntry = plan[todayIdx];
  const todayTypeInfo = DAY_PLAN_META[todayEntry.type];
  const linkedTemplate = todayEntry.templateId
    ? templates.find((t) => t.id === todayEntry.templateId)
    : undefined;

  const updateDay = (day: WeekdayIndex, patch: Partial<DayPlanEntry>) => {
    setPlan((prev) => {
      const next: WeeklyPlanMap = {
        ...prev,
        [day]: {
          ...prev[day],
          ...patch,
        },
      };
      if (patch.type && patch.type !== 'calisthenics' && patch.type !== 'yoga') {
        next[day].templateId = undefined;
      }
      saveWeeklyPlan(next);
      return next;
    });
  };

  const handlePrimaryAction = () => {
    if (linkedTemplate && onStartLive) {
      onStartLive(linkedTemplate);
      return;
    }
    if (todayEntry.type === 'yoga' || todayEntry.type === 'recovery') {
      if (practice !== 'calisthenics' && onStartYogaFlow) {
        onStartYogaFlow();
        return;
      }
      if (onStartLive) {
        onStartLive(null);
        return;
      }
    }
    if (todayEntry.type === 'cardio' && onLogCardio) {
      onLogCardio(todayEntry.label || 'Cardio / Walk');
      return;
    }
    if (todayEntry.type === 'calisthenics' && onStartLive) {
      onStartLive(null);
      return;
    }
    if (onOpenWorkouts) {
      onOpenWorkouts();
    }
  };

  const primaryLabel = linkedTemplate
    ? `Start ${linkedTemplate.name.slice(0, 18)}`
    : todayEntry.type === 'yoga' ||
        (todayEntry.type === 'recovery' && practice !== 'calisthenics')
      ? 'Start Flow'
      : todayEntry.type === 'cardio'
        ? 'Log Cardio'
        : todayEntry.type === 'calisthenics' || todayEntry.type === 'recovery'
          ? 'Start Live'
          : null;

  const displayHeadline =
    linkedTemplate?.name ||
    todayEntry.label ||
    todayTypeInfo.label;

  return (
    <div className="neu-card rounded-2xl px-4 py-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Today&apos;s Plan · {todayMeta.short}
            </span>
            {todayEntry.type !== 'unset' && (
              <span className="px-1.5 py-0.5 rounded bg-black/[0.06] dark:bg-white/[0.08] text-[9.5px] font-semibold text-zeqon-muted">
                {todayTypeInfo.short}
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-zeqon-ink truncate mt-0.5">
            {todayEntry.type === 'unset'
              ? 'No workout split set for today'
              : displayHeadline}
          </p>
          {!compact && (
            <p className="text-[11px] text-zeqon-subtle">
              {todayEntry.type === 'rest'
                ? 'Take full recovery — or log light cardio/walking if you prefer.'
                : todayTypeInfo.defaultSub}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {primaryLabel && (
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="neu-action min-h-[34px] px-3.5 rounded-xl text-[11px] font-semibold"
            >
              {primaryLabel}
            </button>
          )}
          {todayEntry.type === 'rest' && onLogCardio && (
            <button
              type="button"
              onClick={() => onLogCardio('Light Cardio / Walk')}
              className="neu-btn min-h-[34px] px-3 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-ink"
            >
              + Light Cardio
            </button>
          )}
          {!compact ? (
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="neu-btn min-h-[34px] px-3 rounded-xl text-[11px] font-semibold text-zeqon-ink"
            >
              {editing ? 'Done' : 'Weekly Plan'}
            </button>
          ) : (
            onOpenWorkouts && (
              <button
                type="button"
                onClick={onOpenWorkouts}
                className="neu-btn min-h-[34px] px-3 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-ink"
              >
                Plan
              </button>
            )
          )}
        </div>
      </div>

      {/* Compact week overview pills (when not editing on /workouts) */}
      {!compact && !editing && (
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_LABELS.map((d) => {
            const entry = plan[d.index];
            const isToday = d.index === todayIdx;
            const info = DAY_PLAN_META[entry.type];
            return (
              <button
                key={d.short}
                type="button"
                onClick={() => setEditing(true)}
                className={`rounded-xl px-1.5 py-1.5 text-center transition-colors ${
                  isToday
                    ? 'bg-zeqon-accent/15 text-zeqon-ink border border-zeqon-accent/35'
                    : 'neu-inset text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                <span className="block text-[9.5px] font-semibold uppercase text-zeqon-subtle">
                  {d.short}
                </span>
                <span className="block text-[10px] font-medium truncate mt-0.5">
                  {entry.type === 'unset' ? '—' : info.short}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Flexible Mon–Sun Split Editor */}
      {!compact && editing && (
        <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
          <p className="text-[10.5px] text-zeqon-subtle">
            {practice === 'yoga'
              ? 'Customize your own rhythm — pair days with a saved Yoga routine, Cardio/Walk, Active Recovery, or Rest.'
              : practice === 'calisthenics'
                ? 'Customize your own rhythm — pair days with a saved Calisthenics routine, Cardio/Walk, Active Recovery, or Rest.'
                : 'Customize your own rhythm — pair days with a saved routine, Yoga/Mobility, Cardio/Walk, Active Recovery, or Rest.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
            {WEEKDAY_LABELS.map((d) => {
              const entry = plan[d.index];
              const isToday = d.index === todayIdx;
              const eligibleTemplates = templates.filter(
                (t) =>
                  (entry.type === 'calisthenics' && t.category === 'calisthenics') ||
                  (entry.type === 'yoga' && t.category === 'yoga')
              );
              return (
                <div
                  key={d.short}
                  className={`rounded-xl p-2.5 space-y-1.5 ${
                    isToday
                      ? 'bg-zeqon-accent/[0.08] border border-zeqon-accent/30'
                      : 'neu-inset'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-zeqon-ink">
                      {d.full}
                    </span>
                    {isToday && (
                      <span className="text-[9px] font-semibold uppercase text-zeqon-accent">
                        Today
                      </span>
                    )}
                  </div>
                  <select
                    id={`weekly-plan-type-${d.short.toLowerCase()}`}
                    name={`weeklyPlanType-${d.short}`}
                    aria-label={`${d.full} plan type`}
                    value={entry.type}
                    onChange={(e) =>
                      updateDay(d.index, {
                        type: e.target.value as DayPlanType,
                      })
                    }
                    className="w-full neu-card rounded-lg px-2 py-1 text-[11px] font-medium text-zeqon-ink outline-none"
                  >
                    {allowedPlanTypes.map((t) => (
                      <option key={t} value={t}>
                        {DAY_PLAN_META[t].label}
                      </option>
                    ))}
                  </select>
                  {entry.type !== 'unset' && (
                    <input
                      id={`weekly-plan-label-${d.short.toLowerCase()}`}
                      name={`weeklyPlanLabel-${d.short}`}
                      type="text"
                      maxLength={60}
                      aria-label={`${d.full} custom label`}
                      value={entry.label ?? ''}
                      onChange={(e) =>
                        updateDay(d.index, { label: e.target.value })
                      }
                      placeholder={
                        entry.type === 'cardio'
                          ? 'e.g. 5km easy run'
                          : entry.type === 'rest'
                            ? 'Optional: walk / stretch'
                            : 'Optional focus note'
                      }
                      className="w-full neu-card rounded-lg px-2 py-1 text-[10.5px] text-zeqon-ink outline-none placeholder:text-zeqon-subtle"
                    />
                  )}
                  {eligibleTemplates.length > 0 && (
                    <select
                      id={`weekly-plan-tpl-${d.short.toLowerCase()}`}
                      name={`weeklyPlanTpl-${d.short}`}
                      aria-label={`${d.full} linked template`}
                      value={entry.templateId ?? ''}
                      onChange={(e) =>
                        updateDay(d.index, {
                          templateId: e.target.value || undefined,
                        })
                      }
                      className="w-full neu-card rounded-lg px-2 py-1 text-[10.5px] text-zeqon-muted outline-none"
                    >
                      <option value="">No linked routine</option>
                      {eligibleTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
