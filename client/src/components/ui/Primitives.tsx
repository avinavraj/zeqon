import React from 'react';
import { useZeqonData } from '../../app/providers/ZeqonContext';
import { LifePillar } from '../../types/zeqon';

export const PillarBadge: React.FC<{
  pillar: LifePillar;
  compact?: boolean;
}> = React.memo(({ pillar, compact = false }) => {
  const { pillars, pillarList } = useZeqonData();
  const meta = pillars[pillar] ?? pillarList[0];
  if (!meta) return null;
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-medium tracking-wide neu-inset text-zeqon-muted">
      <span
        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
        style={{ backgroundColor: meta.color }}
      />
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
});

export const ProgressTrack: React.FC<{
  percent: number;
  color?: string;
  height?: 'sm' | 'md';
}> = React.memo(({ percent, color = 'var(--text-primary)', height = 'md' }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const hClass = height === 'sm' ? 'h-1.5' : 'h-2';
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`w-full ${hClass} rounded-full neu-inset p-[1.5px] overflow-hidden`}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300 ease-out"
        style={{
          width: `${clamped}%`,
          backgroundColor: color,
        }}
      />
    </div>
  );
});

export const ModuleHeader: React.FC<{
  eyebrow: string;
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zeqon-subtle mb-0.5">
        {eyebrow}
      </p>
      <h1 className="font-serif font-medium text-2xl sm:text-[26px] leading-tight tracking-tight text-zeqon-ink">
        {title}
      </h1>
      <p className="text-xs text-zeqon-muted mt-0.5 max-w-xl leading-relaxed">
        {subtitle}
      </p>
    </div>
    {actions && (
      <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>
    )}
  </div>
);

export const ModuleSkeleton: React.FC = () => (
  <div className="space-y-5 animate-enter" aria-busy="true" aria-label="Loading module">
    <div className="space-y-2.5">
      <div className="h-3 w-24 rounded-full neu-inset skeleton-shimmer" />
      <div className="h-8 w-56 rounded-xl neu-inset skeleton-shimmer" />
      <div className="h-3.5 w-80 max-w-full rounded-full neu-inset skeleton-shimmer" />
    </div>
    <div className="liquid-glass rounded-2xl h-32 skeleton-shimmer" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="neu-card rounded-2xl h-24 skeleton-shimmer" />
      <div className="neu-card rounded-2xl h-24 skeleton-shimmer" />
      <div className="neu-card rounded-2xl h-24 skeleton-shimmer" />
    </div>
  </div>
);
