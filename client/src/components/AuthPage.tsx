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
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="min-h-screen bg-zeqon-bg text-zeqon-ink relative flex items-center justify-center px-4 py-10">
      {/* Subtle Theme Switch */}
      <button
        type="button"
        onClick={() =>
          updateSettings({
            theme: state.settings.theme === 'light' ? 'dark' : 'light',
          })
        }
        className="fixed top-5 right-5 neu-btn w-10 h-10 rounded-xl flex items-center justify-center text-zeqon-ink"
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

      <div className="w-full max-w-[390px] space-y-6 animate-enter">
        {/* Minimal Brand Mark */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="w-11 h-11 rounded-2xl neu-card flex items-center justify-center">
            <ZeqonLogo size={22} className="text-zeqon-ink" />
          </div>
          <div>
            <h1 className="font-serif font-medium text-2xl tracking-tight text-zeqon-ink">
              {tab === 'login' ? 'Sign in to Zeqon' : 'Create your account'}
            </h1>
            <p className="text-xs text-zeqon-muted mt-0.5">
              {tab === 'login'
                ? 'Welcome back. Pick up where you left off.'
                : 'Start clean at 0 XP.'}
            </p>
          </div>
        </div>

        {/* Minimal Auth Card */}
        <div className="neu-card rounded-3xl p-6 space-y-4">
          <div className="neu-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => switchTab('login')}
              className={`py-2 rounded-xl text-xs font-semibold transition-colors duration-75 ${
                tab === 'login'
                  ? 'bg-zeqon-accent text-white shadow-sm'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchTab('signup')}
              className={`py-2 rounded-xl text-xs font-semibold transition-colors duration-75 ${
                tab === 'signup'
                  ? 'bg-zeqon-accent text-white shadow-sm'
                  : 'text-zeqon-muted hover:text-zeqon-ink'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl px-3.5 py-2 text-xs font-medium border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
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
                    className="w-full neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40"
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
                    className="w-full neu-inset rounded-xl px-3 py-2.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40"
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
                className="w-full neu-inset rounded-xl px-3.5 py-2.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    tab === 'login' ? 'current-password' : 'new-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  minLength={1}
                  required
                  className="w-full neu-inset rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zeqon-subtle hover:text-zeqon-ink transition-colors duration-75"
                >
                  {showPassword ? (
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {tab === 'signup' && (
              <div>
                <label className="block text-[11px] font-medium text-zeqon-muted mb-1">
                  Squad invite code <span className="text-zeqon-subtle">(optional)</span>
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  maxLength={8}
                  placeholder="A7K9Q2"
                  className="w-full neu-inset rounded-xl px-3.5 py-2.5 text-xs uppercase tracking-widest text-zeqon-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-1 rounded-xl py-2.5 px-4 bg-zeqon-accent hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-opacity duration-100 shadow-sm"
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
      </div>
    </div>
  );
};
