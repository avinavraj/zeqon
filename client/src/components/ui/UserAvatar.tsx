import React, { useEffect, useState } from 'react';

/**
 * Renders a user's avatar image with an automatic fallback to initials if the
 * URL is missing, expired (e.g. presigned S3 TTL), or blocked.
 */
export const UserAvatar: React.FC<{
  src?: string | null;
  name: string;
  initials?: string;
  sizeClass?: string;
  className?: string;
  fallbackClassName?: string;
  fallbackStyle?: React.CSSProperties;
}> = ({
  src,
  name,
  initials,
  sizeClass = 'w-6 h-6',
  className = 'rounded-lg object-cover flex-shrink-0 border border-white/15',
  fallbackClassName = 'rounded-lg flex items-center justify-center text-[10px] font-bold flex-shrink-0 bg-black/[0.06] dark:bg-white/[0.08] text-zeqon-ink',
  fallbackStyle,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const allowHttp =
    typeof import.meta !== 'undefined' && !import.meta.env?.PROD;
  const safeSrc =
    src &&
    (src.startsWith('https://') ||
      (allowHttp && src.startsWith('http://')) ||
      src.startsWith('/api/'))
      ? src
      : null;

  if (safeSrc && !failed) {
    return (
      <img
        src={safeSrc}
        alt={name}
        onError={() => setFailed(true)}
        className={`${sizeClass} ${className}`}
      />
    );
  }

  const label =
    initials ||
    name
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2) ||
    'ZQ';

  return (
    <span
      className={`${sizeClass} ${fallbackClassName}`}
      style={fallbackStyle}
      aria-hidden="true"
    >
      {label}
    </span>
  );
};
