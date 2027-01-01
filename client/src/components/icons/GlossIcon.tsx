import React, { useId } from 'react';
import { GLOSSLINE_ICONS, GlossIconName } from './glosslineData';

interface GlossIconProps extends React.SVGProps<SVGSVGElement> {
  name: GlossIconName;
  size?: number;
}

/**
 * GlossLine "Line" variant — 128x128 hand-drawn geometry following currentColor.
 */
export const GlossIcon: React.FC<GlossIconProps> = React.memo(({
  name,
  size = 18,
  strokeWidth,
  className = '',
  ...props
}) => {
  const spec = GLOSSLINE_ICONS[name];
  if (!spec) return null;
  const resolvedStroke = strokeWidth ?? (size <= 15 ? 12 : 9);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      stroke="currentColor"
      strokeWidth={resolvedStroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {spec.line.map((d, i) => (
        <path key={`l-${i}`} d={d} />
      ))}
      {spec.line_fill.map((d, i) => (
        <path key={`f-${i}`} d={d} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
});

interface GlossBadgeProps {
  name: GlossIconName;
  size?: number;
  tone?: 'primary' | 'warm';
  className?: string;
}

const TONE_RAMPS = {
  primary: ['#8ff0ec', '#6de8e3', '#359c98'],
  warm: ['#e6a85c', '#d48938', '#a36522'],
} as const;

/**
 * GlossLine "Glass" preset — frosted pane over a calm tinted solid with depth.
 */
export const GlossBadge: React.FC<GlossBadgeProps> = ({
  name,
  size = 44,
  tone = 'primary',
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const spec = GLOSSLINE_ICONS[name];
  if (!spec) return null;
  const ramp = TONE_RAMPS[tone];
  const rule = (spec as { rule?: 'nonzero' | 'evenodd' }).rule || 'nonzero';
  const hasBack = spec.back.length > 0;
  const hasFront = spec.front.length > 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id={`gb_${uid}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={ramp[0]} />
          <stop offset="0.45" stopColor={ramp[1]} />
          <stop offset="1" stopColor={ramp[2]} />
        </linearGradient>
        <linearGradient id={`gf_${uid}`} x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="0.5" stopColor="#F0F2F5" />
          <stop offset="1" stopColor="#D3D8DF" />
        </linearGradient>
        <linearGradient id={`sh_${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.26" />
          <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.04" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`rf_${uid}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="0.55" stopColor="#FFFFFF" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.85" />
        </linearGradient>
        {hasBack && (
          <clipPath id={`cb_${uid}`}>
            {spec.back.map((d, i) => (
              <path key={i} d={d} clipRule={rule} />
            ))}
          </clipPath>
        )}
        {hasFront && (
          <clipPath id={`cf_${uid}`}>
            {spec.front.map((d, i) => (
              <path key={i} d={d} clipRule={rule} />
            ))}
          </clipPath>
        )}
      </defs>

      {hasBack && (
        <g>
          {spec.back.map((d, i) => (
            <path key={`b-${i}`} d={d} fill={`url(#gb_${uid})`} fillRule={rule} />
          ))}
          <g clipPath={`url(#cb_${uid})`}>
            {spec.back.map((d, i) => (
              <path key={`bs-${i}`} d={d} fill={`url(#sh_${uid})`} fillRule={rule} />
            ))}
          </g>
        </g>
      )}

      {hasFront && (
        <g>
          {spec.front.map((d, i) => (
            <path key={`f-${i}`} d={d} fill={`url(#gf_${uid})`} fillRule={rule} />
          ))}
          <g clipPath={`url(#cf_${uid})`}>
            {spec.front.map((d, i) => (
              <path
                key={`fe-${i}`}
                d={d}
                fill="none"
                stroke="#000000"
                strokeOpacity="0.08"
                strokeWidth={4}
              />
            ))}
            {spec.front.map((d, i) => (
              <path
                key={`fr-${i}`}
                d={d}
                fill="none"
                stroke={`url(#rf_${uid})`}
                strokeWidth={3}
              />
            ))}
          </g>
        </g>
      )}

      {spec.marks.map((m, i) =>
        ('type' in m ? m.type : undefined) === 'fill' ? (
          <path
            key={`m-${i}`}
            d={m.d}
            fill={hasFront ? '#26262B' : '#FFFFFF'}
          />
        ) : (
          <path
            key={`m-${i}`}
            d={m.d}
            fill="none"
            stroke={hasFront ? '#26262B' : '#FFFFFF'}
            strokeWidth={('w' in m ? m.w : undefined) || 8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      )}
    </svg>
  );
};
