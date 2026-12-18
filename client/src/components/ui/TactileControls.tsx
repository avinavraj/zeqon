import React from 'react';

const SunGlyph: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4.2" />
    <path d="M12 2.5v2.2M12 19.3v2.2M4.93 4.93l1.55 1.55M17.52 17.52l1.55 1.55M2.5 12h2.2M19.3 12h2.2M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55" />
  </svg>
);

const MoonGlyph: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
  </svg>
);

/**
 * Hardware-inspired tactile switch combining a recessed ON/OFF track
 * with a brushed radial metallic dial thumb.
 */
export const TactileToggle: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className="tactile-track relative w-[54px] h-[26px] rounded-full p-[3px] flex items-center flex-shrink-0 cursor-pointer active:scale-[0.97] transition-transform duration-150 focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40"
  >
    <span
      className={`absolute left-2 text-[8.5px] font-extrabold tracking-wider transition-opacity duration-200 select-none ${
        checked
          ? 'opacity-100 text-zeqon-accent drop-shadow-[0_0_6px_rgba(32,129,249,0.55)]'
          : 'opacity-0'
      }`}
    >
      ON
    </span>
    <span
      className={`absolute right-1.5 text-[8.5px] font-bold tracking-wider transition-opacity duration-200 select-none text-zeqon-subtle ${
        checked ? 'opacity-0' : 'opacity-85'
      }`}
    >
      OFF
    </span>
    <span
      className={`tactile-metal-knob relative z-10 w-[18px] h-[18px] rounded-full flex items-center justify-center transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked ? 'translate-x-[28px] rotate-90' : 'translate-x-0 rotate-0'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full transition-colors duration-150 ${
          checked
            ? 'bg-zeqon-accent shadow-[0_0_6px_var(--accent-primary)]'
            : 'bg-black/15 dark:bg-white/15'
        }`}
      />
    </span>
  </button>
);

/**
 * Liquid-glass lens Light / Dark theme pill switcher for expanded navigation.
 */
export const LiquidThemeSwitch: React.FC<{
  theme: 'light' | 'dark';
  onChange: (next: 'light' | 'dark') => void;
}> = ({ theme, onChange }) => {
  const isDark = theme === 'dark';
  return (
    <div
      role="group"
      aria-label="Theme switcher"
      className="tactile-track relative w-full h-10 rounded-full p-1 grid grid-cols-2 items-center select-none"
    >
      <span
        aria-hidden="true"
        className={`liquid-lens-cap pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full transition-transform duration-200 ease-out ${
          isDark ? 'translate-x-full' : 'translate-x-0'
        }`}
      />
      <button
        type="button"
        onClick={() => onChange('light')}
        aria-pressed={!isDark}
        className={`relative z-10 h-full rounded-full flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors duration-150 ${
          !isDark ? 'text-zeqon-ink' : 'text-zeqon-muted hover:text-zeqon-ink'
        }`}
      >
        <SunGlyph
          className={
            !isDark
              ? 'text-zeqon-warm drop-shadow-[0_0_6px_rgba(249,152,32,0.55)]'
              : 'opacity-70'
          }
        />
        <span>Light</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('dark')}
        aria-pressed={isDark}
        className={`relative z-10 h-full rounded-full flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors duration-150 ${
          isDark ? 'text-white' : 'text-zeqon-muted hover:text-zeqon-ink'
        }`}
      >
        <MoonGlyph
          className={
            isDark
              ? 'text-white drop-shadow-[0_0_7px_rgba(255,255,255,0.65)]'
              : 'opacity-70'
          }
        />
        <span>Dark</span>
      </button>
    </div>
  );
};

/**
 * Circular tactile push-button theme switcher for collapsed sidebar and auth view.
 */
export const HardwareThemeButton: React.FC<{
  theme: 'light' | 'dark';
  onToggle: () => void;
  className?: string;
}> = ({ theme, onToggle, className = '' }) => {
  const isLight = theme === 'light';
  return (
    <button
      type="button"
      onClick={onToggle}
      title={isLight ? 'Switch to Obsidian Dark' : 'Switch to Mineral Light'}
      aria-label={isLight ? 'Switch to Dark theme' : 'Switch to Light theme'}
      className={`tactile-track w-11 h-11 rounded-full p-1 flex items-center justify-center cursor-pointer active:scale-95 transition-transform duration-100 ${className}`}
    >
      <span className="hardware-dial-cap w-full h-full rounded-full flex items-center justify-center">
        {isLight ? (
          <MoonGlyph className="text-zeqon-accent drop-shadow-[0_0_6px_rgba(32,129,249,0.4)]" />
        ) : (
          <SunGlyph className="text-zeqon-warm drop-shadow-[0_0_6px_rgba(249,152,32,0.45)]" />
        )}
      </span>
    </button>
  );
};

/**
 * Day / Night celestial pill switcher for Settings surface appearance.
 */
export const ScenicThemeToggle: React.FC<{
  theme: 'light' | 'dark';
  onChange: (next: 'light' | 'dark') => void;
}> = ({ theme, onChange }) => {
  const isDark = theme === 'dark';
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[11px] font-semibold text-zeqon-muted">
        {isDark ? 'Obsidian' : 'Mineral'}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'Switch to Mineral Light theme' : 'Switch to Obsidian Dark theme'}
        onClick={() => onChange(isDark ? 'light' : 'dark')}
        className="relative w-[58px] h-[28px] rounded-full p-[3px] overflow-hidden cursor-pointer flex items-center active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-zeqon-accent/40 transition-[background,border-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{
          background: isDark
            ? 'linear-gradient(135deg, #1b2231 0%, #273248 100%)'
            : 'linear-gradient(135deg, #5da4e6 0%, #8bc5f6 100%)',
          border: isDark
            ? '1px solid rgba(255, 255, 255, 0.16)'
            : '1px solid rgba(255, 255, 255, 0.88)',
          boxShadow:
            'inset 0 2px 5px rgba(0, 0, 0, 0.32), 0 1px 4px rgba(0, 0, 0, 0.14)',
        }}
      >
        {/* Subtle concentric halo bands */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-3 w-14 h-14 rounded-full transition-all duration-200 ${
            isDark
              ? '-right-2 bg-white/[0.06]'
              : '-left-2 bg-white/[0.16]'
          }`}
        />

        {/* Day clouds (visible in Light mode) */}
        <svg
          viewBox="0 0 64 32"
          aria-hidden="true"
          className={`pointer-events-none absolute right-0 bottom-0 w-10 h-5 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark ? 'opacity-0 translate-x-2' : 'opacity-95 translate-x-0'
          }`}
        >
          <path
            d="M18 32c0-4.4 3.6-8 8-8 1.2 0 2.3.3 3.3.8C31 20.8 35 18 39.5 18c5.2 0 9.5 3.6 10.6 8.4.8-.3 1.7-.4 2.6-.4 4 0 7.3 2.7 8.3 6H18Z"
            fill="rgba(255,255,255,0.52)"
          />
          <path
            d="M24 32c0-3.3 2.7-6 6-6 .9 0 1.8.2 2.6.6C34 23.6 37 21.5 40.5 21.5c4.2 0 7.7 3 8.4 7 .6-.2 1.2-.3 1.9-.3 3.1 0 5.7 1.7 6.7 3.8H24Z"
            fill="rgba(255,255,255,0.9)"
          />
        </svg>

        {/* Night stars (visible in Dark mode) */}
        <svg
          viewBox="0 0 52 32"
          aria-hidden="true"
          className={`pointer-events-none absolute left-1 top-0.5 w-8 h-5 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isDark ? 'opacity-95 translate-x-0' : 'opacity-0 -translate-x-2'
          }`}
        >
          <path d="M12 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z" fill="#ffffff" />
          <path d="M27 16l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" fill="rgba(255,255,255,0.85)" />
          <circle cx="8" cy="22" r="1.2" fill="rgba(255,255,255,0.65)" />
          <circle cx="22" cy="8" r="1" fill="rgba(255,255,255,0.5)" />
        </svg>

        {/* Sliding Sun / Cratered Moon Thumb */}
        <span
          className={`relative z-10 w-5 h-5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-center ${
            isDark ? 'translate-x-[30px] rotate-0' : 'translate-x-0 -rotate-45'
          }`}
          style={{
            background: isDark
              ? 'radial-gradient(circle at 32% 28%, #eef2f7 0%, #cfd6e0 75%, #b8c1ce 100%)'
              : 'radial-gradient(circle at 35% 30%, #ffe66d 0%, #f7c927 72%, #e8a70f 100%)',
            boxShadow: isDark
              ? 'inset 0 1px 1px rgba(255,255,255,0.85), 0 1.5px 4px rgba(0,0,0,0.45)'
              : 'inset 0 1px 1px rgba(255,255,255,0.7), 0 1.5px 4px rgba(0,0,0,0.28)',
          }}
        >
          {/* Moon craters visible when Dark */}
          {isDark && (
            <>
              <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-slate-500/30" />
              <span className="absolute bottom-1 right-1.5 w-1 h-1 rounded-full bg-slate-500/30" />
              <span className="absolute top-1.5 right-1 w-0.5 h-0.5 rounded-full bg-slate-500/25" />
            </>
          )}
        </span>
      </button>
    </div>
  );
};
