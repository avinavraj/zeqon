import React, { useState } from 'react';
import { useZeqon } from '../context/ZeqonContext';
import { ApiError } from '../lib/api';
import { GlossIcon } from './icons/GlossIcon';
import { ZeqonLogo } from './icons/ZeqonLogo';
import { HardwareThemeButton } from './ui/TactileControls';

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
    <div className="min-h-screen relative flex items-center justify-center px-4 py-8 sm:px-6 overflow-hidden bg-[#080d17] text-zeqon-ink">
      {/* Full-bleed twilight backdrop in Zeqon accent palette */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-[1.01]"
        style={{ backgroundImage: "url('/auth-bg.webp')" }}
      />
      {/* Subtle atmospheric vignette for contrast & edge calm */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 68% 52%, rgba(9, 38, 74, 0.08) 0%, rgba(8, 13, 23, 0.56) 78%, rgba(8, 13, 23, 0.78) 100%)',
        }}
      />

      {/* Hardware Push-Button Theme Switch */}
      <HardwareThemeButton
        theme={state.settings.theme}
        onToggle={() =>
          updateSettings({
            theme: state.settings.theme === 'light' ? 'dark' : 'light',
          })
        }
        className="fixed top-5 right-5 z-20"
      />

      {/* Split Glass-Framed Auth Container */}
      <div className="relative z-10 w-full max-w-[920px] rounded-[26px] overflow-hidden border border-black/15 dark:border-white/15 shadow-[0_32px_90px_rgba(3,7,18,0.72)] grid grid-cols-1 md:grid-cols-12 animate-enter">
        {/* Left Calm Form Panel */}
        <div className="md:col-span-5 bg-[#f6f8fc]/95 dark:bg-[#11151d]/95 px-7 py-8 sm:px-9 sm:py-10 flex flex-col justify-between gap-7">
          {/* Minimal Brand Mark */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#2081f9]/12 border border-[#2081f9]/25 flex items-center justify-center">
              <ZeqonLogo size={17} className="text-zeqon-accent" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-serif font-medium text-base tracking-tight text-zeqon-ink">
                Zeqon
              </span>
              <span className="text-[11px] font-medium text-zeqon-subtle">
                Rewire OS
              </span>
            </div>
          </div>

          {/* Heading + Auth Form */}
          <div className="space-y-5 my-auto">
            <div>
              <h1 className="font-serif font-medium text-2xl tracking-tight text-zeqon-ink">
                {tab === 'login' ? 'Sign in' : 'Create your account'}
              </h1>
              <p className="text-xs text-zeqon-muted mt-1">
                {tab === 'login'
                  ? 'Welcome back. Pick up where you left off.'
                  : 'Start clean at 0 XP.'}
              </p>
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
                      className="w-full rounded-xl px-3 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-[#2081f9]/35 focus:border-[#2081f9]/60 transition-colors duration-100"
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
                      className="w-full rounded-xl px-3 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-[#2081f9]/35 focus:border-[#2081f9]/60 transition-colors duration-100"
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
                  className="w-full rounded-xl px-3.5 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-[#2081f9]/35 focus:border-[#2081f9]/60 transition-colors duration-100"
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
                    className="w-full rounded-xl pl-3.5 pr-10 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-[#2081f9]/35 focus:border-[#2081f9]/60 transition-colors duration-100"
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
                    Squad invite code{' '}
                    <span className="text-zeqon-subtle">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    maxLength={8}
                    placeholder="A7K9Q2"
                    className="w-full rounded-xl px-3.5 py-2.5 text-xs uppercase tracking-widest bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-[#2081f9]/35 focus:border-[#2081f9]/60 transition-colors duration-100"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 rounded-xl py-2.5 px-4 bg-zeqon-accent hover:opacity-95 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-opacity duration-100 shadow-[0_8px_20px_rgba(32,129,249,0.28)]"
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

          {/* Minimal Mode Switch Footer */}
          <div className="pt-3 border-t border-black/[0.07] dark:border-white/[0.08] flex items-center justify-between text-[11px] text-zeqon-muted">
            <span>
              {tab === 'login'
                ? "Don't have an account?"
                : 'Already have an account?'}
            </span>
            <button
              type="button"
              onClick={() => switchTab(tab === 'login' ? 'signup' : 'login')}
              className="font-semibold text-zeqon-accent hover:underline"
            >
              {tab === 'login' ? 'Create account' : 'Sign in'}
            </button>
          </div>
        </div>

        {/* Right Translucent Framed Landscape Window */}
        <div
          aria-hidden="true"
          className="hidden md:flex md:col-span-7 min-h-[520px] relative border-l border-white/15 flex-col justify-end p-6 pointer-events-none"
          style={{
            background:
              'linear-gradient(155deg, rgba(255,255,255,0.06) 0%, rgba(32,129,249,0.04) 45%, rgba(9,38,74,0.22) 100%)',
          }}
        >
          <div className="flex items-center justify-between text-[11px] text-white/70">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-white/15 bg-[#09264a]/45">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2081f9]" />
              <span>Rewire OS</span>
            </span>
            <span className="text-white/45 tracking-wide">
              Quiet consistency
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
