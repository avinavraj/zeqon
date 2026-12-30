import React, { useMemo } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { ScenicThemeToggle, TactileToggle } from '../../components/ui/TactileControls';

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export const SurfacePracticeCard: React.FC = () => {
  const { state, updateSettings } = useZeqon();

  const browserTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }, []);

  const timezoneOptions = useMemo(() => {
    const set = new Set<string>([browserTz, ...COMMON_TIMEZONES]);
    if (state.settings.timezone) set.add(state.settings.timezone);
    return Array.from(set).sort();
  }, [browserTz, state.settings.timezone]);

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
      <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
        Surface &amp; Practice
      </h2>

      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-zeqon-ink">
            Neumorphic Surface Mode
          </p>
          <p className="text-[11px] text-zeqon-muted">
            Switch between Mineral Light &amp; Obsidian Dark
          </p>
        </div>
        <ScenicThemeToggle
          theme={state.settings.theme}
          onChange={(theme) => updateSettings({ theme })}
        />
      </div>

      <div className="flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/5">
        <div>
          <p className="text-xs font-semibold text-zeqon-ink">Primary Practice</p>
          <p className="text-[11px] text-zeqon-muted">
            Show only Calisthenics, only Yoga, or both across Workout Logger
          </p>
        </div>
        <div className="neu-inset rounded-xl p-1 flex gap-1">
          {(['both', 'calisthenics', 'yoga'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => updateSettings({ primaryPractice: mode })}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                state.settings.primaryPractice === mode
                  ? 'neu-card text-zeqon-accent'
                  : 'text-zeqon-muted'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-3 border-t border-black/5 dark:border-white/5">
        <div>
          <p className="text-xs font-semibold text-zeqon-ink">Timezone</p>
          <p className="text-[11px] text-zeqon-muted">
            Saved preference (detected: {browserTz})
          </p>
        </div>
        <select
          id="settings-timezone"
          name="timezone"
          aria-label="Timezone"
          value={state.settings.timezone || browserTz}
          onChange={(e) => updateSettings({ timezone: e.target.value })}
          className="neu-inset rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-zeqon-ink outline-none max-w-[180px]"
        >
          {timezoneOptions.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between gap-4 pt-3 border-t border-black/5 dark:border-white/5">
        <div>
          <p className="text-xs font-semibold text-zeqon-ink">Compact Sidebar</p>
          <p className="text-[11px] text-zeqon-muted">
            Keep navigation collapsed to icon rail by default.
          </p>
        </div>
        <TactileToggle
          checked={state.settings.compactSidebar}
          onChange={(compactSidebar) => updateSettings({ compactSidebar })}
          label="Toggle compact sidebar"
        />
      </div>

      <div className="flex items-center justify-between gap-4 pt-3 border-t border-black/5 dark:border-white/5">
        <div>
          <p className="text-xs font-semibold text-zeqon-ink">
            Squad Nudge Alerts
          </p>
          <p className="text-[11px] text-zeqon-muted">
            Show live accountability nudges from your squad.
          </p>
        </div>
        <TactileToggle
          checked={state.settings.nudgeNotifications}
          onChange={(nudgeNotifications) => {
            updateSettings({ nudgeNotifications });
            if (
              nudgeNotifications &&
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'default'
            ) {
              Notification.requestPermission().catch(() => {});
            }
          }}
          label="Toggle squad nudge alerts"
        />
      </div>
    </div>
  );
};
