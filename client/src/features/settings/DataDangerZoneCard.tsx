import React, { useState } from 'react';
import { useZeqonActions } from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';

export const DataDangerZoneCard: React.FC = () => {
  const {
    clearAllData,
    resetProgressKeepHabits,
    resetDemoData,
    deleteAccount,
  } = useZeqonActions();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deleteText, setDeleteText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleClearAll = () => {
    clearAllData();
    setConfirmWipe(false);
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (deleteText !== 'DELETE' || !deletePassword) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteAccount({ password: deletePassword, confirmation: 'DELETE' });
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not delete account.'
      );
      setDeleteBusy(false);
    }
  };

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
      <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
        Workspace Data
      </h2>
      <p className="text-xs text-zeqon-muted leading-relaxed">
        Reset XP, streaks, check-ins, workouts, goals &amp; gaps to 0 while
        keeping your Habit Tracker rows—or wipe everything completely.
      </p>

      <div className="space-y-2.5 pt-1">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full neu-action py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
          >
            <GlossIcon name="refresh" size={14} />
            Reset XP &amp; Activity (Keep Habits)
          </button>
        ) : (
          <div className="neu-inset rounded-xl p-3 space-y-2.5">
            <p className="text-[11px] font-medium text-zeqon-ink text-center">
              Reset all XP, streaks, workouts, goals &amp; check-ins while keeping your Habit rows?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmReset(false);
                  resetProgressKeepHabits();
                }}
                className="py-2 rounded-lg text-xs font-semibold neu-action"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}

        {!confirmWipe ? (
          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="w-full neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 flex items-center justify-center gap-2"
          >
            <GlossIcon name="trash" size={14} />
            Clear All Data (Wipe Everything)
          </button>
        ) : (
          <div className="neu-inset rounded-xl p-3 space-y-2.5">
            <p className="text-[11px] font-medium text-zeqon-ink text-center">
              Wipe all habits, workouts, goals, benchmarks &amp; reset XP to 0?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                className="py-2 rounded-lg text-xs font-semibold bg-red-600 text-white"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        )}

        {!confirmDemo ? (
          <button
            type="button"
            onClick={() => setConfirmDemo(true)}
            className="w-full neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink flex items-center justify-center gap-2"
          >
            <GlossIcon name="refresh" size={14} />
            Restore Sample Demo Data
          </button>
        ) : (
          <div className="neu-inset rounded-xl p-3 space-y-2.5 border border-zeqon-warm/30">
            <p className="text-[11px] font-semibold text-zeqon-warm">
              Replace your current data with sample demo records?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDemo(false)}
                className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDemo(false);
                  resetDemoData();
                }}
                className="py-2 rounded-lg text-xs font-semibold neu-action"
              >
                Yes, Load Demo
              </button>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
          {!showDeleteAccount ? (
            <button
              type="button"
              onClick={() => {
                setShowDeleteAccount(true);
                setDeleteError(null);
              }}
              className="w-full py-2 px-4 rounded-xl text-[11px] font-semibold text-red-500/90 hover:text-red-500 hover:bg-red-500/[0.06] transition-colors"
            >
              Permanently Delete Account
            </button>
          ) : (
            <form
              onSubmit={(e) => void handleDeleteAccount(e)}
              className="neu-inset rounded-xl p-3 space-y-2.5 border border-red-500/25"
            >
              <p className="text-[11px] font-semibold text-red-500">
                This permanently deletes your account, habits, workouts, goals,
                todos, and avatar. Type <code className="font-bold">DELETE</code>{' '}
                and enter your password to confirm.
              </p>
              <input
                id="danger-delete-confirm"
                name="deleteConfirmText"
                type="text"
                aria-label="Type DELETE to confirm account deletion"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="Type DELETE"
                className="w-full neu-card rounded-lg px-3 py-1.5 text-xs text-zeqon-ink outline-none"
              />
              <input
                id="danger-delete-password"
                name="deleteConfirmPassword"
                type="password"
                aria-label="Current password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Current password"
                className="w-full neu-card rounded-lg px-3 py-1.5 text-xs text-zeqon-ink outline-none"
              />
              {deleteError && (
                <p className="text-[11px] font-medium text-red-500">
                  {deleteError}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => {
                    setShowDeleteAccount(false);
                    setDeleteText('');
                    setDeletePassword('');
                    setDeleteError(null);
                  }}
                  className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleteBusy || deleteText !== 'DELETE' || !deletePassword}
                  className="py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white"
                >
                  {deleteBusy ? 'Deleting...' : 'Delete Account'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
