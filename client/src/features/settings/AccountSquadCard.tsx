import React, { useState } from 'react';
import { useZeqon, useZeqonStatus } from '../../app/providers/ZeqonContext';
import { navigateSpa } from '../../app/routes';
import { GlossIcon } from '../../components/icons/GlossIcon';

interface AccountSquadCardProps {
  uploadingMedia: boolean;
  storageError: string | null;
  onAvatarUpload: (file: File) => void;
  onAvatarRemove: () => void;
}

export const AccountSquadCard: React.FC<AccountSquadCardProps> = ({
  uploadingMedia,
  storageError,
  onAvatarUpload,
  onAvatarRemove,
}) => {
  const {
    state,
    authUser,
    squadInfo,
    logoutAccount,
    joinSquadByCode,
    createSquad,
    leaveSquad,
    syncNow,
  } = useZeqon();
  const { syncStatus, lastSyncedAt, realtimeStatus, liveNudgeCount } =
    useZeqonStatus();

  const [squadInviteInput, setSquadInviteInput] = useState('');
  const [newSquadNameInput, setNewSquadNameInput] = useState('');
  const [joiningSquad, setJoiningSquad] = useState(false);
  const [creatingSquad, setCreatingSquad] = useState(false);
  const [leavingSquad, setLeavingSquad] = useState(false);
  const [confirmLeaveSquad, setConfirmLeaveSquad] = useState(false);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  return (
    <div className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GlossIcon name="database" size={16} className="text-zeqon-accent" />
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Account &amp; Squad Sync
          </h2>
        </div>
        <span className="px-2.5 py-0.5 rounded-full neu-inset text-[10px] font-bold uppercase text-zeqon-accent">
          {syncStatus === 'saving'
            ? 'Syncing...'
            : syncStatus === 'error'
              ? 'Sync Error'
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

          {squadInfo ? (
            <div className="neu-inset rounded-xl px-3.5 py-2.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-zeqon-muted block text-[11px]">
                    Active Squad ({squadInfo.name}) • {1 + state.friends.length}/4 members
                  </span>
                  <span className="font-mono font-bold tracking-widest text-sm text-zeqon-ink">
                    {squadInfo.inviteCode}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(squadInfo.inviteCode);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="neu-btn px-3 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-ink"
                  >
                    {copiedCode ? 'Copied' : 'Copy Code'}
                  </button>
                  {!confirmLeaveSquad ? (
                    <button
                      type="button"
                      onClick={() => setConfirmLeaveSquad(true)}
                      className="neu-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-warm"
                    >
                      Leave
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={leavingSquad}
                        onClick={async () => {
                          setLeavingSquad(true);
                          setSquadError(null);
                          try {
                            await leaveSquad();
                            setConfirmLeaveSquad(false);
                          } catch (err) {
                            setSquadError(
                              err instanceof Error
                                ? err.message
                                : 'Could not leave squad'
                            );
                          } finally {
                            setLeavingSquad(false);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-red-600 text-white disabled:opacity-60"
                      >
                        {leavingSquad ? '...' : 'Confirm Leave'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLeaveSquad(false)}
                        className="neu-btn px-2 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-muted"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-zeqon-muted text-[11px]">Squad Status</span>
              <span className="font-semibold text-zeqon-ink text-[11px]">
                Solo Mode (join or create a squad below)
              </span>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newSquadNameInput.trim()) return;
              setCreatingSquad(true);
              setSquadError(null);
              try {
                await createSquad(newSquadNameInput.trim());
                setNewSquadNameInput('');
              } catch (err) {
                setSquadError(
                  err instanceof Error ? err.message : 'Could not create squad'
                );
              } finally {
                setCreatingSquad(false);
              }
            }}
            className="flex items-center gap-2 pt-0.5"
          >
            <input
              type="text"
              value={newSquadNameInput}
              onChange={(e) => setNewSquadNameInput(e.target.value)}
              maxLength={50}
              placeholder="Create a new squad (e.g. Morning Vanguard)..."
              className="flex-1 neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none"
            />
            <button
              type="submit"
              disabled={creatingSquad || !newSquadNameInput.trim()}
              className="neu-action px-3.5 py-2 rounded-xl text-[11px] font-semibold disabled:opacity-60"
            >
              {creatingSquad ? 'Creating...' : 'Create'}
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!squadInviteInput.trim()) return;
              setJoiningSquad(true);
              setSquadError(null);
              try {
                await joinSquadByCode(squadInviteInput.trim().toUpperCase());
                setSquadInviteInput('');
              } catch (err) {
                setSquadError(
                  err instanceof Error ? err.message : 'Could not join squad'
                );
              } finally {
                setJoiningSquad(false);
              }
            }}
            className="flex items-center gap-2 pt-0.5"
          >
            <input
              type="text"
              value={squadInviteInput}
              onChange={(e) =>
                setSquadInviteInput(e.target.value.toUpperCase())
              }
              placeholder="Join another squad via invite code..."
              className="flex-1 neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-zeqon-subtle outline-none"
            />
            <button
              type="submit"
              disabled={joiningSquad || !squadInviteInput.trim()}
              className="neu-btn px-3.5 py-2 rounded-xl text-[11px] font-semibold text-zeqon-ink disabled:opacity-60"
            >
              {joiningSquad ? 'Joining...' : 'Join'}
            </button>
          </form>

          {squadError && (
            <p className="text-[11px] font-medium text-red-500">{squadError}</p>
          )}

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

          <div className="neu-inset rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {authUser.avatarUrl ? (
                  <img
                    src={authUser.avatarUrl}
                    alt={authUser.displayName}
                    className="w-8 h-8 rounded-xl object-cover border border-zeqon-border flex-shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-xl neu-card flex items-center justify-center text-[11px] font-bold text-zeqon-ink flex-shrink-0">
                    {authUser.displayName.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-zeqon-ink truncate">
                    Profile Avatar
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-shrink-0">
                {authUser.avatarUrl && (
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={onAvatarRemove}
                    className="neu-btn px-2 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-muted hover:text-red-500 disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
                <label className="neu-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-ink cursor-pointer">
                  {uploadingMedia ? 'Uploading...' : 'Set Avatar'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={uploadingMedia}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) onAvatarUpload(file);
                    }}
                  />
                </label>
              </div>
            </div>

            {storageError && (
              <p className="text-[11px] text-red-500 font-medium">
                {storageError}
              </p>
            )}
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
                onClick={() => syncNow()}
                className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink flex items-center gap-1.5"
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
