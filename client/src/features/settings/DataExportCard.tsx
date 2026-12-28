import React from 'react';
import { toDateKey } from '../../../../shared/dateUtils';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { useZeqon } from '../../app/providers/ZeqonContext';

function escapeCsvCell(value: unknown): string {
  const s = String(value ?? '');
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
  URL.revokeObjectURL(url);
}

export const DataExportCard: React.FC = () => {
  const { state } = useZeqon();

  const handleExportJson = () => {
    const today = toDateKey();
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Zeqon',
      version: 1,
      data: {
        settings: state.settings,
        habits: state.habits,
        workouts: state.workouts,
        goals: state.goals,
        benchmarks: state.benchmarks,
        todos: state.todos,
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
      'Title',
      'Pillar',
      'Cue',
      'Streak',
      'Created',
      'CompletedDates',
      'MissedDates',
    ];
    const rows = state.habits.map((h) => [
      h.monthKey ?? '',
      h.title,
      h.pillar,
      h.cue ?? '',
      h.streak,
      h.createdAt ?? '',
      (h.completedDates ?? []).join(' '),
      (h.missedDates ?? []).join(' '),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    triggerDownload(
      `zeqon-habits-${today}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
      <div>
        <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
          Export Your Data
        </h2>
        <p className="text-xs text-zeqon-muted mt-0.5">
          Download a complete JSON backup or monthly habits CSV straight from your browser.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={handleExportJson}
          className="neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-ink flex items-center justify-center gap-2"
        >
          <GlossIcon name="database" size={14} className="text-zeqon-accent" />
          Export JSON Backup
        </button>
        <button
          type="button"
          onClick={handleExportHabitsCsv}
          className="neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-ink flex items-center justify-center gap-2"
        >
          <GlossIcon name="calendar-check" size={14} className="text-zeqon-muted" />
          Export Habits CSV
        </button>
      </div>
    </div>
  );
};
