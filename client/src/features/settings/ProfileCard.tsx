import React from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';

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

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
      <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
        Profile
      </h2>

      {authUser && (
        <div className="neu-inset rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {authUser.avatarUrl ? (
              <img
                src={authUser.avatarUrl}
                alt={authUser.displayName}
                className="w-12 h-12 rounded-2xl object-cover border border-zeqon-border flex-shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-2xl neu-card flex items-center justify-center text-sm font-bold text-zeqon-ink flex-shrink-0">
                {(state.settings.displayName || authUser.displayName)
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
            )}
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
            value={state.settings.displayName}
            onChange={(e) => updateSettings({ displayName: e.target.value })}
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
            value={state.settings.handle}
            onChange={(e) => updateSettings({ handle: e.target.value })}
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
            value={state.settings.dailyXpTarget}
            onChange={(e) =>
              updateSettings({ dailyXpTarget: Number(e.target.value) })
            }
            className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
          />
        </div>
      </div>
    </div>
  );
};
