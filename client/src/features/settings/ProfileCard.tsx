import React, { useEffect, useRef, useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { UserAvatar } from '../../components/ui/UserAvatar';

interface ProfileCardProps {
  uploadingMedia: boolean;
  storageError: string | null;
  onAvatarUpload: (file: File) => void;
  onAvatarRemove: () => void;
}

export const ProfileCard: React.FC<ProfileCardProps> = ({
  uploadingMedia,
  storageError,
  onAvatarUpload,
  onAvatarRemove,
}) => {
  const { state, authUser, updateSettings } = useZeqon();
  const [displayName, setDisplayName] = useState(state.settings.displayName);
  const [handle, setHandle] = useState(state.settings.handle);
  const [dailyTarget, setDailyTarget] = useState(String(state.settings.dailyXpTarget));
  const flushTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDisplayName(state.settings.displayName);
  }, [state.settings.displayName]);
  useEffect(() => {
    setHandle(state.settings.handle);
  }, [state.settings.handle]);
  useEffect(() => {
    setDailyTarget(String(state.settings.dailyXpTarget));
  }, [state.settings.dailyXpTarget]);

  useEffect(() => {
    return () => {
      if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    };
  }, []);

  const schedulePatch = (patch: Partial<typeof state.settings>) => {
    if (flushTimerRef.current !== null) window.clearTimeout(flushTimerRef.current);
    flushTimerRef.current = window.setTimeout(() => {
      updateSettings(patch);
      flushTimerRef.current = null;
    }, 450);
  };

  const commitDisplayName = (raw: string) => {
    const clean = raw.trim().slice(0, 60);
    if (clean && clean !== state.settings.displayName) {
      updateSettings({ displayName: clean });
    } else if (!clean) {
      setDisplayName(state.settings.displayName);
    }
  };

  const commitHandle = (raw: string) => {
    const clean = raw.trim().slice(0, 40);
    if (clean && clean !== state.settings.handle) {
      updateSettings({ handle: clean });
    } else if (!clean) {
      setHandle(state.settings.handle);
    }
  };

  const commitDailyTarget = (raw: string) => {
    const num = Math.round(Number(raw));
    if (Number.isFinite(num) && num >= 50 && num <= 2000) {
      if (num !== state.settings.dailyXpTarget) {
        updateSettings({ dailyXpTarget: num });
      }
      setDailyTarget(String(num));
    } else {
      setDailyTarget(String(state.settings.dailyXpTarget));
    }
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
      <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
        Profile
      </h2>

      {authUser && (
        <div className="neu-inset rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <UserAvatar
              src={authUser.avatarUrl}
              name={state.settings.displayName || authUser.displayName}
              sizeClass="w-12 h-12"
              className="rounded-2xl flex-shrink-0 text-sm"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zeqon-ink">
                Profile Picture
              </p>
              <p className="text-[11px] text-zeqon-muted truncate">
                Shown in Sidebar, Squad Ladder &amp; Leaderboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <label
              htmlFor="settings-avatar-upload"
              className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer focus-within:ring-2 focus-within:ring-zeqon-accent/50"
            >
              {uploadingMedia
                ? 'Uploading...'
                : authUser.avatarUrl
                  ? 'Change Photo'
                  : 'Upload Photo'}
              <input
                id="settings-avatar-upload"
                name="avatarUpload"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={uploadingMedia}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onAvatarUpload(file);
                }}
              />
            </label>
            {authUser.avatarUrl && (
              <button
                type="button"
                disabled={uploadingMedia}
                onClick={onAvatarRemove}
                className="neu-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-red-500 hover:text-red-600 dark:text-red-400 disabled:opacity-50"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}

      {storageError && (
        <p className="text-[11px] text-red-500 font-medium">{storageError}</p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label
            htmlFor="settings-display-name"
            className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Display Name
          </label>
          <input
            id="settings-display-name"
            name="displayName"
            type="text"
            maxLength={60}
            value={displayName}
            onChange={(e) => {
              const next = e.target.value;
              setDisplayName(next);
              const clean = next.trim();
              if (clean) schedulePatch({ displayName: clean });
            }}
            onBlur={(e) => commitDisplayName(e.target.value)}
            className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="settings-handle"
            className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Handle
          </label>
          <input
            id="settings-handle"
            name="handle"
            type="text"
            maxLength={40}
            value={handle}
            onChange={(e) => {
              const next = e.target.value;
              setHandle(next);
              const clean = next.trim();
              if (clean.length >= 3) schedulePatch({ handle: clean });
            }}
            onBlur={(e) => commitHandle(e.target.value)}
            className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
          />
        </div>
        <div>
          <label
            htmlFor="settings-daily-xp-target"
            className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1"
          >
            Daily XP Target
          </label>
          <input
            id="settings-daily-xp-target"
            name="dailyXpTarget"
            type="number"
            min={50}
            max={2000}
            step={10}
            value={dailyTarget}
            onChange={(e) => {
              const next = e.target.value;
              setDailyTarget(next);
              const num = Math.round(Number(next));
              if (Number.isFinite(num) && num >= 50 && num <= 2000) {
                schedulePatch({ dailyXpTarget: num });
              }
            }}
            onBlur={(e) => commitDailyTarget(e.target.value)}
            className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
          />
        </div>
      </div>
    </div>
  );
};
