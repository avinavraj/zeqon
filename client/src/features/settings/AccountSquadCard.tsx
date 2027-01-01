import React from 'react';
import { useZeqon, useZeqonStatus } from '../../app/providers/ZeqonContext';
import { navigateSpa } from '../../app/routes';
import { GlossIcon } from '../../components/icons/GlossIcon';

export const AccountSquadCard: React.FC = () => {
  const { authUser, logoutAccount, syncNow } = useZeqon();
  const { syncStatus, lastSyncedAt, realtimeStatus, liveNudgeCount } =
    useZeqonStatus();

  return (
    <div className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GlossIcon name="database" size={16} className="text-zeqon-accent" />
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Account &amp; Sync
          </h2>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full neu-inset text-[10px] font-bold uppercase ${
            syncStatus === 'error' || realtimeStatus === 'error'
              ? 'text-zeqon-warm'
              : 'text-zeqon-accent'
          }`}
        >
          {syncStatus === 'saving'
            ? 'Syncing...'
            : syncStatus === 'error'
              ? 'Sync Error'
              : realtimeStatus === 'error'
                ? 'Live Offline'
                : 'Connected'}
        </span>
      </div>

      {authUser && (
        <div className="space-y-2.5 text-xs">
          <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-zeqon-muted flex items-center gap-2">
              <GlossIcon
                name="shield-check"
                size={14}
                className="text-zeqon-accent"
              />
              Account
            </span>
            <span className="font-semibold text-zeqon-ink truncate">
              {authUser.email} ({authUser.handle})
            </span>
          </div>

          <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
            <span className="text-zeqon-muted flex items-center gap-2">
              <GlossIcon
                name="activity"
                size={14}
                className={
                  realtimeStatus === 'live'
                    ? 'text-zeqon-accent'
                    : 'text-zeqon-muted'
                }
              />
              Live Sync
            </span>
            <span className="font-semibold text-zeqon-ink">
              {realtimeStatus === 'live'
                ? `Live (${liveNudgeCount} nudges)`
                : realtimeStatus === 'connecting'
                  ? 'Connecting...'
                  : realtimeStatus === 'error'
                    ? 'Disconnected'
                    : 'Idle'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-zeqon-subtle">
              {lastSyncedAt
                ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
                : 'Auto-sync active on changes'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={syncStatus === 'saving'}
                onClick={() => syncNow()}
                className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink flex items-center gap-1.5 disabled:opacity-50"
              >
                <GlossIcon name="refresh" size={12} />
                Sync Now
              </button>
              <button
                type="button"
                onClick={logoutAccount}
                className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-warm flex items-center gap-1.5"
              >
                <GlossIcon name="lock" size={12} />
                Sign Out
              </button>
            </div>
          </div>

          <div className="pt-2.5 border-t border-black/[0.05] dark:border-white/[0.05] flex items-center justify-center gap-3 text-[10.5px] text-zeqon-subtle">
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateSpa('/terms');
              }}
              className="hover:text-zeqon-ink"
            >
              Terms of Service
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateSpa('/privacy');
              }}
              className="hover:text-zeqon-ink"
            >
              Privacy Policy
            </a>
            <span aria-hidden="true">•</span>
            <a
              href="/cookies"
              onClick={(e) => {
                e.preventDefault();
                navigateSpa('/cookies');
              }}
              className="hover:text-zeqon-ink"
            >
              Cookies
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
