import React, { useCallback, useEffect, useState } from 'react';
import { useZeqonActions } from '../../app/providers/ZeqonContext';
import { workspaceApi } from '../../lib/api';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ProgressTrack } from '../../components/ui/Primitives';
import type { SquadActivityItem, SquadQuest } from '../../types/zeqon';

const METRIC_LABELS: Record<SquadQuest['metricType'], string> = {
  habit_rate: '% avg habit rate',
  workout_count: 'workouts',
  xp_total: 'weekly XP',
  active_days: 'active member-days',
};

export const SquadQuestsCard: React.FC<{ hasSquad: boolean }> = ({
  hasSquad,
}) => {
  const { getSessionEpoch } = useZeqonActions();
  const [quests, setQuests] = useState<SquadQuest[]>([]);
  const [activity, setActivity] = useState<SquadActivityItem[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [metricType, setMetricType] =
    useState<SquadQuest['metricType']>('workout_count');
  const [targetValue, setTargetValue] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!hasSquad) {
      setQuests([]);
      setActivity([]);
      return;
    }
    const epoch = getSessionEpoch();
    try {
      const res = await workspaceApi.squadQuests();
      if (getSessionEpoch() !== epoch) return;
      setQuests(res.quests);
      setActivity(res.activity);
    } catch {
      // ignore transient errors
    }
  }, [hasSquad, getSessionEpoch]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!hasSquad) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2 || busy) {
      setError('Quest title must be at least 2 characters.');
      return;
    }
    const epoch = getSessionEpoch();
    setBusy(true);
    setError(null);
    try {
      const id = `qst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const res = await workspaceApi.createSquadQuest({
        id,
        title: cleanTitle,
        metricType,
        targetValue: Math.max(1, Math.min(100000, Math.round(Number(targetValue) || 10))),
      });
      if (getSessionEpoch() !== epoch) return;
      setQuests(res.quests);
      setActivity(res.activity);
      setTitle('');
      setShowAdd(false);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to create quest.'
      );
    } finally {
      if (getSessionEpoch() === epoch) setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    const epoch = getSessionEpoch();
    const prev = quests;
    setError(null);
    setQuests((list) => list.filter((q) => q.id !== id));
    try {
      await workspaceApi.deleteSquadQuest(id);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setQuests(prev);
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to delete quest.'
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mt-4">
      {/* Co-op Squad Quests */}
      <div className="lg:col-span-7 neu-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GlossIcon name="compass" size={15} className="text-zeqon-accent" />
            <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
              Co-op Weekly Quests
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="neu-btn px-3 py-1 rounded-xl text-[11px] font-semibold text-zeqon-accent"
          >
            {showAdd ? 'Close' : '+ New Quest'}
          </button>
        </div>

        {error && (
          <p className="text-[11px] font-medium text-zeqon-warm px-1" role="alert">
            {error}
          </p>
        )}

        {showAdd && (
          <form onSubmit={handleCreate} className="neu-inset rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              aria-label="Quest title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Combined 10 workouts this week"
              className="sm:col-span-5 bg-transparent border border-black/10 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zeqon-ink outline-none"
            />
            <select
              aria-label="Quest metric"
              value={metricType}
              onChange={(e) =>
                setMetricType(e.target.value as SquadQuest['metricType'])
              }
              className="sm:col-span-3 bg-transparent border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-zeqon-ink outline-none"
            >
              <option value="workout_count">Workouts</option>
              <option value="habit_rate">Avg Habit %</option>
              <option value="active_days">Active Days</option>
              <option value="xp_total">Weekly XP</option>
            </select>
            <input
              type="number"
              min={1}
              max={100000}
              step={1}
              aria-label="Quest target value"
              value={targetValue}
              onChange={(e) => setTargetValue(Number(e.target.value))}
              className="sm:col-span-2 bg-transparent border border-black/10 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs text-zeqon-ink outline-none tabular-nums"
            />
            <button
              type="submit"
              disabled={busy}
              className="sm:col-span-2 neu-action py-1.5 rounded-lg text-[11px] font-semibold"
            >
              Add
            </button>
          </form>
        )}

        {quests.length === 0 ? (
          <p className="text-xs text-zeqon-muted neu-inset rounded-xl p-4 text-center">
            No shared quests yet. Launch a weekly team contract to push together.
          </p>
        ) : (
          <div className="space-y-2.5">
            {quests.map((q) => {
              const pct = Math.min(
                100,
                Math.round((q.currentValue / Math.max(1, q.targetValue)) * 100)
              );
              const done = q.currentValue >= q.targetValue;
              return (
                <div key={q.id} className="neu-inset rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-zeqon-ink truncate">
                      {q.title}
                    </span>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span
                        className={`text-[10.5px] font-semibold tabular-nums ${
                          done ? 'text-zeqon-accent' : 'text-zeqon-muted'
                        }`}
                      >
                        {q.currentValue} / {q.targetValue} {METRIC_LABELS[q.metricType]}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDelete(q.id)}
                        className="text-zeqon-subtle hover:text-zeqon-warm"
                        aria-label="Delete quest"
                      >
                        <GlossIcon name="trash" size={12} />
                      </button>
                    </div>
                  </div>
                  <ProgressTrack
                    percent={pct}
                    color={done ? 'var(--accent-primary)' : undefined}
                    height="sm"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Squad Activity Ticker */}
      <div className="lg:col-span-5 neu-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GlossIcon name="activity" size={15} className="text-zeqon-warm" />
            <h3 className="font-semibold tracking-tight text-base text-zeqon-ink">
              Squad Pulse
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-accent"
          >
            Refresh
          </button>
        </div>

        {activity.length === 0 ? (
          <p className="text-xs text-zeqon-muted neu-inset rounded-xl p-4 text-center">
            Teammate workouts, habit sweeps, and nudges appear here live.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {activity.map((item) => (
              <div
                key={item.id}
                className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-zeqon-ink">
                    {item.userName}
                  </span>{' '}
                  <span className="text-zeqon-muted">{item.summary}</span>
                </div>
                <span className="text-[10px] text-zeqon-subtle flex-shrink-0 tabular-nums">
                  {new Date(item.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
