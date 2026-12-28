import React from 'react';
import { GlossIcon } from '../icons/GlossIcon';
import { ZeqonLogo } from '../icons/ZeqonLogo';

export type ErrorCode = 403 | 404 | 500;

interface ErrorPageProps {
  code: ErrorCode;
  path?: string;
  detail?: string;
  embedded?: boolean;
  onPrimary?: () => void;
  primaryLabel?: string;
  onSecondary?: () => void;
  secondaryLabel?: string;
}

const ERROR_COPY: Record<
  ErrorCode,
  {
    eyebrow: string;
    title: string;
    description: string;
    toneVar: string;
    toneRgb: string;
  }
> = {
  404: {
    eyebrow: 'Route Offline',
    title: 'Page not found',
    description:
      'This coordinate does not exist or has been relocated. Your tracked data is untouched.',
    toneVar: 'var(--accent-primary)',
    toneRgb: 'var(--accent-primary-rgb)',
  },
  403: {
    eyebrow: 'Clearance Required',
    title: 'Access restricted',
    description:
      'You do not have permission to open this resource. Sign in with an authorized account or return home.',
    toneVar: 'var(--accent-secondary)',
    toneRgb: 'var(--accent-secondary-rgb)',
  },
  500: {
    eyebrow: 'View Interrupted',
    title: 'Something went wrong',
    description:
      'An unexpected error interrupted this screen. Your saved progress remains safe on the server.',
    toneVar: 'var(--accent-secondary)',
    toneRgb: 'var(--accent-secondary-rgb)',
  },
};

export const ErrorPage: React.FC<ErrorPageProps> = ({
  code,
  path,
  detail,
  embedded = false,
  onPrimary,
  primaryLabel,
  onSecondary,
  secondaryLabel,
}) => {
  const copy = ERROR_COPY[code];

  const handlePrimary = () => {
    if (onPrimary) {
      onPrimary();
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/');
      window.location.assign('/');
    }
  };

  const handleSecondary = () => {
    if (onSecondary) {
      onSecondary();
      return;
    }
    if (typeof window !== 'undefined') {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.reload();
      }
    }
  };

  return (
    <div
      className={`${
        embedded ? 'py-12 px-2' : 'min-h-screen p-5 sm:p-8 bg-zeqon-base'
      } w-full text-zeqon-ink flex items-center justify-center`}
    >
      <div className="w-full max-w-lg neu-card rounded-3xl p-7 sm:p-9 animate-enter">
        {/* Top brand + telemetry status pill */}
        <div className="flex items-center justify-between gap-3 pb-6 border-b border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: `rgba(${copy.toneRgb}, 0.12)`,
                boxShadow: `inset 0 0 0 1px rgba(${copy.toneRgb}, 0.28)`,
              }}
            >
              <ZeqonLogo size={17} className="text-zeqon-ink" />
            </span>
            <div className="flex items-baseline gap-2">
              <span className="font-serif font-medium text-base tracking-tight text-zeqon-ink">
                Zeqon
              </span>
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-zeqon-subtle">
                Rewire OS
              </span>
            </div>
          </div>

          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.14em]"
            style={{
              backgroundColor: `rgba(${copy.toneRgb}, 0.1)`,
              color: copy.toneVar,
              boxShadow: `inset 0 0 0 1px rgba(${copy.toneRgb}, 0.26)`,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: copy.toneVar }}
            />
            HTTP {code}
          </span>
        </div>

        {/* Oversized tabular status numeral + copy */}
        <div className="py-7">
          <div className="flex items-baseline gap-4">
            <span
              className="font-mono font-bold text-6xl sm:text-7xl leading-none tracking-[-0.04em] tabular-nums select-none"
              style={{ color: copy.toneVar }}
            >
              {code}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zeqon-subtle">
                {copy.eyebrow}
              </p>
              <h1 className="font-serif font-medium text-2xl sm:text-[26px] leading-tight tracking-tight text-zeqon-ink mt-0.5">
                {copy.title}
              </h1>
            </div>
          </div>

          <p className="text-[13px] text-zeqon-muted leading-relaxed mt-5">
            {copy.description}
          </p>

          {(path || detail) && (
            <div className="mt-4 neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px] font-mono text-zeqon-subtle">
              <span className="truncate">{detail || path}</span>
              <span className="uppercase tracking-wider opacity-60 flex-shrink-0">
                {code === 404 ? 'unmapped' : code === 403 ? 'denied' : 'halted'}
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="pt-5 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrimary}
            className="flex-1 neu-action h-10 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
          >
            <GlossIcon name="chevron-left" size={14} />
            {primaryLabel || 'Back to Zeqon'}
          </button>
          <button
            type="button"
            onClick={handleSecondary}
            className="neu-btn h-10 px-4 rounded-xl text-xs font-semibold text-zeqon-ink flex items-center justify-center gap-2"
          >
            {secondaryLabel || (code === 500 ? 'Reload App' : 'Go Back')}
          </button>
        </div>
      </div>
    </div>
  );
};
