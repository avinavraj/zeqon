import React, { useMemo, useState } from 'react';
import { classifyUiError, generateErrorRef } from '../../lib/errorCodes';
import { GlossIcon } from '../icons/GlossIcon';
import { ZeqonLogo } from '../icons/ZeqonLogo';

export type ErrorCode = 403 | 404 | 500;

interface ErrorPageProps {
  code: ErrorCode;
  path?: string;
  detail?: string;
  error?: Error | null;
  embedded?: boolean;
  onPrimary?: () => void;
  primaryLabel?: string;
  onSecondary?: () => void;
  secondaryLabel?: string;
}

export const ErrorPage: React.FC<ErrorPageProps> = ({
  code,
  path,
  detail,
  error,
  embedded = false,
  onPrimary,
  primaryLabel,
  onSecondary,
  secondaryLabel,
}) => {
  const [copied, setCopied] = useState(false);

  const info = useMemo(
    () => classifyUiError(code, error, detail),
    [code, error, detail]
  );

  const { errorRef, timestamp } = useMemo(
    () => ({
      errorRef: generateErrorRef(),
      timestamp: new Date().toISOString(),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [info.supportCode, path, detail]
  );

  const toneVar =
    code === 404 || info.isStaleChunk
      ? 'var(--accent-primary)'
      : 'var(--accent-secondary)';
  const toneRgb =
    code === 404 || info.isStaleChunk
      ? 'var(--accent-primary-rgb)'
      : 'var(--accent-secondary-rgb)';

  const resolvedPath =
    path || (typeof window !== 'undefined' ? window.location.pathname : '/');

  const handleCopyReport = async () => {
    const report = [
      `Code: ${info.supportCode}`,
      `Ref: ${errorRef}`,
      `HTTP: ${code}`,
      `View: ${resolvedPath}`,
      `Time: ${timestamp}`,
      `Online: ${typeof navigator !== 'undefined' ? String(navigator.onLine) : 'unknown'}`,
      `Summary: ${info.summary}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked in restricted context
    }
  };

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
        embedded ? 'py-10 px-2' : 'min-h-screen p-5 sm:p-8 bg-zeqon-base'
      } w-full text-zeqon-ink flex items-center justify-center`}
    >
      <div className="w-full max-w-lg neu-card rounded-3xl p-7 sm:p-9 animate-enter">
        {/* Top brand + status pill */}
        <div className="flex items-center justify-between gap-3 pb-5 border-b border-black/[0.06] dark:border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{
                backgroundColor: `rgba(${toneRgb}, 0.12)`,
                boxShadow: `inset 0 0 0 1px rgba(${toneRgb}, 0.28)`,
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold uppercase tracking-[0.12em]"
            style={{
              backgroundColor: `rgba(${toneRgb}, 0.1)`,
              color: toneVar,
              boxShadow: `inset 0 0 0 1px rgba(${toneRgb}, 0.26)`,
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: toneVar }}
            />
            {info.supportCode}
          </span>
        </div>

        {/* Status heading + description */}
        <div className="py-6 space-y-4">
          <div className="flex items-baseline gap-4">
            <span
              className="font-mono font-bold text-5xl sm:text-6xl leading-none tracking-[-0.04em] tabular-nums select-none"
              style={{ color: toneVar }}
            >
              {code}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zeqon-subtle">
                {info.eyebrow}
              </p>
              <h1 className="font-serif font-medium text-2xl sm:text-[26px] leading-tight tracking-tight text-zeqon-ink mt-0.5">
                {info.title}
              </h1>
            </div>
          </div>

          <p className="text-[13px] text-zeqon-muted leading-relaxed">
            {info.description}
          </p>

          {/* Structured Support Diagnostic Box */}
          <div className="neu-inset rounded-2xl p-3.5 space-y-2 text-[11px] font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-zeqon-ink font-semibold">
                {info.supportCode}
              </span>
              <span className="text-zeqon-subtle tabular-nums">
                Ref: {errorRef}
              </span>
            </div>
            <div className="text-zeqon-muted break-words leading-relaxed">
              {info.summary}
            </div>
            <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[10px] text-zeqon-subtle">
              <span className="truncate max-w-[240px]">
                View: {resolvedPath}
              </span>
              <button
                type="button"
                onClick={handleCopyReport}
                className="font-sans font-semibold text-zeqon-accent hover:underline"
              >
                {copied ? 'Copied report!' : 'Copy Support Report'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-zeqon-subtle">{info.hint}</p>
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
