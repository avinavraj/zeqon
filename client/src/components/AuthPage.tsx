import React, { useState } from 'react';
import { useZeqon } from '../context/ZeqonContext';
import { ApiError } from '../lib/api';
import { GlossIcon } from './icons/GlossIcon';
import { ZeqonLogo } from './icons/ZeqonLogo';

type TabMode = 'login' | 'signup';

export const AuthPage: React.FC = () => {
  const {
    state,
    updateSettings,
    loginAccount,
    signupAccount,
  } = useZeqon();

  const [tab, setTab] = useState<TabMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Enter your email and password.');
      return;
    }

    if (tab === 'signup' && !displayName.trim()) {
      setError('Enter your display name.');
      return;
    }

    setSubmitting(true);
    try {
      if (tab === 'login') {
        await loginAccount({ email: cleanEmail, password });
      } else {
        await signupAccount({
          email: cleanEmail,
          password,
          displayName: displayName.trim(),
          handle: handle.trim() || undefined,
          inviteCode: inviteCode.trim()
            ? inviteCode.trim().toUpperCase()
            : undefined,
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Authentication failed. Try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const switchTab = (next: TabMode) => {
    setTab(next);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-zeqon-base text-zeqon-ink relative flex items-center justify-center px-4 py-10">
      {/* Subtle coss Theme Switch */}
      <button
        type="button"
        onClick={() =>
          updateSettings({
            theme: state.settings.theme === 'light' ? 'dark' : 'light',
          })
        }
        className="fixed top-5 right-5 coss-btn w-9 h-9 rounded-lg flex items-center justify-center text-zeqon-ink"
        title={
          state.settings.theme === 'light'
            ? 'Switch to Obsidian'
            : 'Switch to Mineral'
        }
        aria-label="Toggle theme"
      >
        <GlossIcon
          name={state.settings.theme === 'light' ? 'moon' : 'sun'}
          size={15}
          className={
            state.settings.theme === 'light'
              ? 'text-zeqon-accent'
              : 'text-zeqon-warm'
          }
        />
      </button>

      <div className="w-full max-w-[396px] space-y-5 animate-enter">
        {/* Crisp Brand Mark */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="w-10 h-10 rounded-xl coss-card flex items-center justify-center">
            <ZeqonLogo size={20} className="text-zeqon-ink" />
          </div>
          <div>
            <h1 className="font-serif text-2xl tracking-tight text-zeqon-ink">
              {tab === 'login' ? 'Sign in to Zeqon' : 'Create your account'}
            </h1>
            <p className="text-xs text-zeqon-muted mt-0.5">
              {tab === 'login'
                ? 'Welcome back. Pick up where you left off.'
                : 'Start clean at 0 XP.'}
            </p>
          </div>
        </div>

        {/* coss ui Frame + Panel Card */}
        <div className="coss-frame rounded-2xl p-1">
          <div className="coss-panel rounded-xl p-5 space-y-4">
            <div className="coss-tabs rounded-lg p-0.5 grid grid-cols-2 gap-0.5">
              <button
                type="button"
                onClick={() => switchTab('login')}
                className={`py-1.5 rounded-[7px] text-xs font-semibold transition-all ${
                  tab === 'login'
                    ? 'coss-tab-active'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className={`py-1.5 rounded-[7px] text-xs font-semibold transition-all ${
                  tab === 'signup'
                    ? 'coss-tab-active'
                    : 'text-zeqon-muted hover:text-zeqon-ink'
                }`}
              >
                Sign Up
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg px-3 py-2 text-xs font-medium border border-red-500/25 bg-red-500/[0.08] text-red-600 dark:text-red-400"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {tab === 'signup' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name"
                      required
                      className="w-full h-9 coss-input rounded-lg px-3 text-xs text-zeqon-ink placeholder:text-zeqon-subtle"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                      Handle
                    </label>
                    <input
                      type="text"
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="@username"
                      className="w-full h-9 coss-input rounded-lg px-3 text-xs text-zeqon-ink placeholder:text-zeqon-subtle"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                  Email
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full h-9 coss-input rounded-lg px-3 text-xs text-zeqon-ink placeholder:text-zeqon-subtle"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                  Password
                </label>
                <input
                  type="password"
                  autoComplete={
                    tab === 'login' ? 'current-password' : 'new-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={1}
                  required
                  className="w-full h-9 coss-input rounded-lg px-3 text-xs text-zeqon-ink placeholder:text-zeqon-subtle"
                />
              </div>

              {tab === 'signup' && (
                <div>
                  <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                    Squad invite code{' '}
                    <span className="text-zeqon-subtle">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    maxLength={8}
                    placeholder="A7K9Q2"
                    className="w-full h-9 coss-input rounded-lg px-3 text-xs uppercase tracking-widest text-zeqon-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-zeqon-subtle"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-9 mt-1 rounded-lg px-4 coss-btn-primary disabled:opacity-60 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <span>
                  {submitting
                    ? tab === 'login'
                      ? 'Signing in...'
                      : 'Creating account...'
                    : tab === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                </span>
                {!submitting && (
                  <GlossIcon
                    name="arrow-right"
                    size={13}
                    className="text-white"
                  />
                )}
              </button>
            </form>
          </div>
          <div className="px-3.5 py-2 flex items-center justify-between text-[11px] text-zeqon-subtle">
            <span>Zeqon Transform OS</span>
            <span>Synced to Neon Postgres</span>
          </div>
        </div>
      </div>
    </div>
  );
};
