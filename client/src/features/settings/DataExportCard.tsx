import React, { useCallback, useEffect, useState } from 'react';
import { toDateKey } from '../../../../shared/dateUtils';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { workspaceApi } from '../../lib/api';

interface BackupItem {
  id: string;
  reason: string;
  schemaVersion: number;
  summary: {
    habits: number;
    workouts: number;
    workoutTemplates?: number;
    goals: number;
    benchmarks: number;
    todos: number;
    calibrations: number;
    focusSessions: number;
    byteSize: number;
  };
  createdAt: string;
}

const REASON_LABELS: Record<string, string> = {
  manual: 'Manual',
  'auto-daily': 'Auto Daily',
  'pre-reset': 'Before Reset',
  'pre-clear': 'Before Clear',
  'pre-demo': 'Before Demo',
  'pre-restore': 'Before Restore',
  'cli-bulk': 'Full DB Backup',
};

function escapeCsvCell(value: unknown): string {
  let s = String(value ?? '');
  // Neutralize spreadsheet formula injection including leading-whitespace variants
  if (/^\s*[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const DataExportCard: React.FC = () => {
  const { state, authMode, syncNow, getSessionEpoch } = useZeqon();
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadBackups = useCallback(async () => {
    if (authMode !== 'authenticated') return;
    const epoch = getSessionEpoch();
    try {
      const res = await workspaceApi.listBackups();
      if (getSessionEpoch() !== epoch) return;
      setBackups(res.backups);
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setStatusMsg(
        err instanceof Error && err.message
          ? `Could not load snapshots: ${err.message}`
          : 'Could not load cloud backup snapshots.'
      );
    }
  }, [authMode, getSessionEpoch]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleExportJson = () => {
    const today = toDateKey();
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Zeqon',
      version: 2,
      data: {
        settings: state.settings,
        habits: state.habits,
        workouts: state.workouts,
        goals: state.goals,
        benchmarks: state.benchmarks,
        todos: state.todos,
        calibrations: state.calibrations ?? [],
        focusSessions: state.focusSessions ?? [],
      },
    };
    triggerDownload(
      `zeqon-backup-${today}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  };

  const handleExportHabitsCsv = () => {
    const today = toDateKey();
    const header = [
      'Month',
      'Type',
      'Phase',
      'Title',
      'Pillar',
      'Cue',
      'FloorVersion',
      'AnchorHabitId',
      'GoalId',
      'LinkedWorkoutCategory',
      'Streak',
      'Created',
      'CompletedDates',
      'FloorDates',
      'ShieldDates',
      'MissedDates',
      'TriggerCount',
      'UrgeSurfCount',
    ];
    const rows = state.habits.map((h) => [
      h.monthKey ?? '',
      h.habitType ?? 'build',
      h.phase ?? 'anytime',
      h.title,
      h.pillar,
      h.cue ?? '',
      h.floorVersion ?? '',
      h.anchorHabitId ?? '',
      h.goalId ?? '',
      h.linkedWorkoutCategory ?? '',
      h.streak,
      h.createdAt ?? '',
      (h.completedDates ?? []).join(' '),
      (h.floorDates ?? []).join(' '),
      (h.shieldDates ?? []).join(' '),
      (h.missedDates ?? []).join(' '),
      h.triggers?.length ?? 0,
      h.urgeSurfs?.length ?? 0,
    ]);
    const csv = `\uFEFF${[header, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n')}`;
    triggerDownload(
      `zeqon-habits-${today}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleCreateSnapshot = async () => {
    if (busy) return;
    const epoch = getSessionEpoch();
    setBusy(true);
    setStatusMsg(null);
    try {
      await workspaceApi.createBackup();
      if (getSessionEpoch() !== epoch) return;
      await loadBackups();
      if (getSessionEpoch() !== epoch) return;
      setStatusMsg('Latest cloud backup snapshot saved.');
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setStatusMsg(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      if (getSessionEpoch() === epoch) setBusy(false);
    }
  };

  const handleDownloadSnapshot = async (id: string) => {
    if (downloadingId) return;
    const epoch = getSessionEpoch();
    setDownloadingId(id);
    try {
      const res = await workspaceApi.getBackup(id);
      if (getSessionEpoch() !== epoch) return;
      triggerDownload(
        `zeqon-snapshot-${id}.json`,
        JSON.stringify(res.payload, null, 2),
        'application/json;charset=utf-8'
      );
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setStatusMsg(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      if (getSessionEpoch() === epoch) setDownloadingId(null);
    }
  };

  const handleRestoreSnapshot = async (id: string) => {
    if (busy) return;
    const epoch = getSessionEpoch();
    setBusy(true);
    setStatusMsg(null);
    try {
      await workspaceApi.restoreBackup(id);
      if (getSessionEpoch() !== epoch) return;
      setConfirmRestoreId(null);
      await syncNow();
      if (getSessionEpoch() !== epoch) return;
      await loadBackups();
      if (getSessionEpoch() !== epoch) return;
      setStatusMsg('Snapshot restored (a pre-restore safety backup was saved).');
    } catch (err) {
      if (getSessionEpoch() !== epoch) return;
      setStatusMsg(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      if (getSessionEpoch() === epoch) setBusy(false);
    }
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
          Backups & Data Export
        </h2>
        <p className="text-xs text-zeqon-muted mt-0.5">
          Automatic daily snapshots keep your latest data safe (plus pre-reset/clear safety copies). Export v2 includes habits, floor/shield logs, triggers, urge surfs, calibrations, focus blocks, workouts, goals, benchmarks, and todos.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={handleExportJson}
          className="neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-ink flex items-center justify-center gap-2"
        >
          <GlossIcon name="database" size={14} className="text-zeqon-accent" />
          Export JSON (v2)
        </button>
        <button
          type="button"
          onClick={handleExportHabitsCsv}
          className="neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-ink flex items-center justify-center gap-2"
        >
          <GlossIcon name="calendar-check" size={14} className="text-zeqon-muted" />
          Export Habits CSV
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreateSnapshot()}
          className="neu-action py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <GlossIcon name="shield-check" size={14} />
          {busy ? 'Saving...' : 'Save Snapshot Now'}
        </button>
      </div>

      {statusMsg && (
        <p className="text-[11px] font-medium text-zeqon-accent">{statusMsg}</p>
      )}

      {backups.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-zeqon-subtle">
            Cloud Snapshots (Latest {backups.length} / 10)
          </p>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {backups.map((b) => (
              <div
                key={b.id}
                className="neu-inset rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-zeqon-ink">
                    {REASON_LABELS[b.reason] ?? b.reason}
                  </span>
                  <span className="text-[10.5px] text-zeqon-subtle ml-2 tabular-nums">
                    {new Date(b.createdAt).toLocaleString()}
                  </span>
                  <p className="text-[10px] text-zeqon-muted tabular-nums">
                    {b.summary.habits} habits • {b.summary.todos} tasks •{' '}
                    {b.summary.workouts} workouts
                    {typeof b.summary.workoutTemplates === 'number'
                      ? ` • ${b.summary.workoutTemplates} templates`
                      : ''}{' '}
                    • {b.summary.goals} goals •{' '}
                    {b.summary.calibrations} check-ins • {b.summary.focusSessions} focus
                  </p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    disabled={downloadingId === b.id}
                    onClick={() => void handleDownloadSnapshot(b.id)}
                    className="neu-btn px-2.5 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-ink disabled:opacity-50"
                  >
                    {downloadingId === b.id ? 'Downloading...' : 'Download'}
                  </button>
                  {confirmRestoreId === b.id ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRestoreSnapshot(b.id)}
                        className="px-2.5 py-1 rounded-lg bg-zeqon-accent text-zeqon-accent-ink text-[10.5px] font-semibold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRestoreId(null)}
                        className="text-[10.5px] font-semibold text-zeqon-muted px-1"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRestoreId(b.id)}
                      className="neu-btn px-2.5 py-1 rounded-lg text-[10.5px] font-semibold text-zeqon-warm"
                    >
                      Restore
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
