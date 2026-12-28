import React, { useEffect, useRef, useState } from 'react';
import {
  AuthThemeMode,
  useZeqonActions,
  useZeqonData,
} from '../../app/providers/ZeqonContext';
import { navigateSpa } from '../../app/routes';
import { ApiError } from '../../lib/api';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ZeqonLogo } from '../../components/icons/ZeqonLogo';

type TabMode = 'login' | 'signup';

const AUTH_THEME_OPTIONS: Array<{
  mode: AuthThemeMode;
  label: string;
}> = [
  { mode: 'system', label: 'Device theme' },
  { mode: 'light', label: 'Light theme' },
  { mode: 'dark', label: 'Dark theme' },
];

function getInitialInviteFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const raw = new URLSearchParams(window.location.search).get('invite');
  return raw ? raw.trim().toUpperCase().slice(0, 12) : '';
}

export const AuthPage: React.FC = () => {
  const { authThemeMode } = useZeqonData();
  const { setAuthThemeMode, loginAccount, signupAccount } = useZeqonActions();

  const [inviteCode, setInviteCode] = useState<string>(getInitialInviteFromUrl);
  const [tab, setTab] = useState<TabMode>(() =>
    getInitialInviteFromUrl() ? 'signup' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bgLoaded, setBgLoaded] = useState(false);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (bgImgRef.current?.complete && bgImgRef.current.naturalWidth > 0) {
      setBgLoaded(true);
    }
  }, []);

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
    <div className="min-h-screen relative flex items-center justify-center px-4 py-8 sm:px-6 overflow-hidden bg-[#0c0d0f] text-zeqon-ink">
      {/* Full-bleed twilight backdrop in Zeqon accent palette */}
      <img
        ref={bgImgRef}
        src="/auth-bg.webp"
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        onLoad={() => setBgLoaded(true)}
        className={`absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none transition-opacity duration-300 ${
          bgLoaded ? 'opacity-100' : 'opacity-0'
        }`}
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

      {/* Minimal Device / Light / Dark Theme Capsule */}
      <div
        role="group"
        aria-label="Theme mode"
        className="fixed top-5 right-5 z-20 inline-flex items-center gap-0.5 p-1 rounded-full bg-[#12151c]/90 border border-white/[0.1]"
      >
        {AUTH_THEME_OPTIONS.map(({ mode, label }) => {
          const active = authThemeMode === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => setAuthThemeMode(mode)}
              aria-label={label}
              aria-pressed={active}
              title={label}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors duration-100 ${
                active
                  ? 'bg-white/[0.12] text-white'
                  : 'text-white/45 hover:text-white/80'
              }`}
            >
              {mode === 'system' && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="4" width="18" height="12" rx="3" />
                  <path d="M8 20c2.2-.8 5.8-.8 8 0" />
                </svg>
              )}
              {mode === 'light' && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 3v2" />
                  <path d="M12 19v2" />
                  <path d="M5.6 5.6l1.4 1.4" />
                  <path d="M17 17l1.4 1.4" />
                  <path d="M3 12h2" />
                  <path d="M19 12h2" />
                  <path d="M5.6 18.4l1.4-1.4" />
                  <path d="M17 7l1.4-1.4" />
                </svg>
              )}
              {mode === 'dark' && (
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      {/* Split Glass-Framed Auth Container */}
      <div className="relative z-10 w-full max-w-[920px] rounded-[26px] overflow-hidden border border-black/15 dark:border-white/[0.12] grid grid-cols-1 md:grid-cols-12 animate-enter">
        {/* Left Calm Form Panel */}
        <div className="md:col-span-5 bg-[#f5f6f7]/95 dark:bg-[#121417]/95 px-7 py-8 sm:px-9 sm:py-10 flex flex-col justify-between gap-7">
          {/* Minimal Brand Mark */}
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-zeqon-accent/[0.12] border border-zeqon-accent/25 flex items-center justify-center">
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
                  : 'Create your Zeqon account to begin.'}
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
                    <label
                      htmlFor="auth-display-name"
                      className="block text-[11px] font-medium text-zeqon-muted mb-1"
                    >
                      Name
                    </label>
                    <input
                      id="auth-display-name"
                      name="displayName"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your name"
                      required
                      className="w-full rounded-xl px-3 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/30 focus:border-zeqon-accent/55 transition-colors duration-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-handle"
                      className="block text-[11px] font-medium text-zeqon-muted mb-1"
                    >
                      Handle
                    </label>
                    <input
                      id="auth-handle"
                      name="handle"
                      type="text"
                      autoComplete="nickname"
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="@username"
                      className="w-full rounded-xl px-3 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/30 focus:border-zeqon-accent/55 transition-colors duration-100"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[11px] font-medium text-zeqon-muted mb-1"
                >
                  Email
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete={tab === 'login' ? 'username' : 'email'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full rounded-xl px-3.5 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/30 focus:border-zeqon-accent/55 transition-colors duration-100"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[11px] font-medium text-zeqon-muted mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={
                      tab === 'login' ? 'current-password' : 'new-password'
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      tab === 'signup' ? 'At least 10 characters' : '••••••••'
                    }
                    minLength={tab === 'signup' ? 10 : 1}
                    required
                    className="w-full rounded-xl pl-3.5 pr-10 py-2.5 text-xs bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/30 focus:border-zeqon-accent/55 transition-colors duration-100"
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
                  <label
                    htmlFor="auth-invite-code"
                    className="block text-[11px] font-medium text-zeqon-muted mb-1"
                  >
                    Squad invite code{' '}
                    <span className="text-zeqon-subtle">(optional)</span>
                  </label>
                  <input
                    id="auth-invite-code"
                    name="inviteCode"
                    type="text"
                    autoComplete="off"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    maxLength={12}
                    placeholder="A7K9Q2"
                    className="w-full rounded-xl px-3.5 py-2.5 text-xs uppercase tracking-widest bg-black/[0.035] dark:bg-white/[0.045] border border-black/10 dark:border-white/[0.09] text-zeqon-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-zeqon-subtle focus:outline-none focus:ring-2 focus:ring-zeqon-accent/30 focus:border-zeqon-accent/55 transition-colors duration-100"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 rounded-xl py-2.5 px-4 bg-zeqon-accent hover:opacity-92 disabled:opacity-60 text-zeqon-accent-ink text-xs font-semibold flex items-center justify-center gap-2 transition-opacity duration-100 border border-white/10"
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
                    className="text-zeqon-accent-ink"
                  />
                )}
              </button>

              {tab === 'signup' && (
                <p className="text-[10.5px] leading-relaxed text-zeqon-subtle text-center pt-1">
                  By creating an account, you agree to our{' '}
                  <a
                    href="/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateSpa('/terms');
                    }}
                    className="text-zeqon-muted hover:text-zeqon-accent underline"
                  >
                    Terms of Service
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateSpa('/privacy');
                    }}
                    className="text-zeqon-muted hover:text-zeqon-accent underline"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              )}
            </form>
          </div>

          {/* Minimal Mode Switch + Legal Footer */}
          <div className="pt-3 border-t border-black/[0.07] dark:border-white/[0.08] space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-zeqon-muted">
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
            <div className="flex items-center justify-center gap-3 text-[10.5px] text-zeqon-subtle">
              <a
                href="/terms"
                onClick={(e) => {
                  e.preventDefault();
                  navigateSpa('/terms');
                }}
                className="hover:text-zeqon-ink"
              >
                Terms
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
                Privacy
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
        </div>

        {/* Right Translucent Framed Landscape Window */}
        <div
          aria-hidden="true"
          className="hidden md:block md:col-span-7 min-h-[520px] relative border-l border-white/[0.12] pointer-events-none"
          style={{
            background:
              'linear-gradient(155deg, rgba(255,255,255,0.035) 0%, rgba(109,232,227,0.025) 50%, rgba(12,13,16,0.22) 100%)',
          }}
        />
      </div>
    </div>
  );
};
