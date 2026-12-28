import React, { useId, useState } from 'react';

interface SocialPlatformIconProps {
  label: string;
  url: string;
  size?: number;
}

type PlatformKey =
  | 'instagram'
  | 'x'
  | 'youtube'
  | 'github'
  | 'linkedin'
  | 'discord'
  | 'tiktok'
  | 'spotify'
  | 'reddit'
  | 'twitch'
  | 'telegram'
  | null;

function detectPlatform(label: string, url: string): PlatformKey {
  const lbl = label.trim().toLowerCase();
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    host = url.toLowerCase();
  }

  if (host === 'instagram.com' || host.endsWith('.instagram.com') || lbl === 'instagram' || lbl === 'ig') {
    return 'instagram';
  }
  if (
    host === 'x.com' ||
    host === 'twitter.com' ||
    host.endsWith('.twitter.com') ||
    lbl === 'x' ||
    lbl === 'twitter'
  ) {
    return 'x';
  }
  if (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    lbl === 'youtube' ||
    lbl === 'yt'
  ) {
    return 'youtube';
  }
  if (host === 'github.com' || host.endsWith('.github.com') || lbl === 'github') {
    return 'github';
  }
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com') || lbl === 'linkedin') {
    return 'linkedin';
  }
  if (host === 'discord.com' || host === 'discord.gg' || host.endsWith('.discord.com') || lbl === 'discord') {
    return 'discord';
  }
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com') || lbl === 'tiktok') {
    return 'tiktok';
  }
  if (host === 'spotify.com' || host === 'open.spotify.com' || lbl === 'spotify') {
    return 'spotify';
  }
  if (host === 'reddit.com' || host.endsWith('.reddit.com') || lbl === 'reddit') {
    return 'reddit';
  }
  if (host === 'twitch.tv' || host.endsWith('.twitch.tv') || lbl === 'twitch') {
    return 'twitch';
  }
  if (host === 't.me' || host === 'telegram.org' || lbl === 'telegram') {
    return 'telegram';
  }
  return null;
}

function getSafeFaviconUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.trim().toLowerCase();
    if (!host || !host.includes('.')) return null;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`;
  } catch {
    return null;
  }
}

const GlobeIcon: React.FC<{ size: number }> = ({ size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="flex-shrink-0 text-zeqon-accent"
  >
    <circle cx="12" cy="12" r="10" />
    <path d="M2 12h20" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

export const SocialPlatformIcon: React.FC<SocialPlatformIconProps> = ({
  label,
  url,
  size = 14,
}) => {
  const [faviconFailed, setFaviconFailed] = useState(false);
  const igGradId = `ig-${useId().replace(/:/g, '')}`;
  const platform = detectPlatform(label, url);

  switch (platform) {
    case 'instagram':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <defs>
            <linearGradient id={igGradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f58529" />
              <stop offset="35%" stopColor="#dd2a7b" />
              <stop offset="70%" stopColor="#8134af" />
              <stop offset="100%" stopColor="#515bd4" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill={`url(#${igGradId})`} />
          <circle cx="12" cy="12" r="4.2" stroke="#fff" strokeWidth="1.9" />
          <circle cx="17.2" cy="6.8" r="1.2" fill="#fff" />
        </svg>
      );
    case 'x':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className="flex-shrink-0 text-zeqon-ink"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <path
            d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.3 31.3 0 0 0 0 12a31.3 31.3 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.3 31.3 0 0 0 24 12a31.3 31.3 0 0 0-.5-5.8z"
            fill="#FF0000"
          />
          <path d="M9.6 15.6V8.4l6.2 3.6-6.2 3.6z" fill="#fff" />
        </svg>
      );
    case 'github':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className="flex-shrink-0 text-zeqon-ink"
        >
          <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <rect x="2" y="2" width="20" height="20" rx="4" fill="#0A66C2" />
          <path
            d="M8 10v7M8 7.5v.01M12 17v-4.2c0-1.6 1.1-2.8 2.6-2.8 1.4 0 2.4 1 2.4 2.8V17"
            stroke="#fff"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>
      );
    case 'discord':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="#5865F2"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className="flex-shrink-0 text-zeqon-ink"
        >
          <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" />
        </svg>
      );
    case 'spotify':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <circle cx="12" cy="12" r="10.5" fill="#1DB954" />
          <path
            d="M7 9.5c3.5-1 7.2-.8 10.3.8M7.6 12.7c2.9-.8 6-.6 8.5.7M8.2 15.6c2.3-.6 4.7-.4 6.7.6"
            stroke="#fff"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case 'reddit':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <circle cx="12" cy="12" r="10.5" fill="#FF4500" />
          <circle cx="9.2" cy="13" r="1.2" fill="#fff" />
          <circle cx="14.8" cy="13" r="1.2" fill="#fff" />
          <path
            d="M9 16.2c.8.7 1.9 1.1 3 1.1s2.2-.4 3-1.1"
            stroke="#fff"
            strokeWidth="1.3"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      );
    case 'twitch':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="#9146FF"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <path d="M4.265 3 3 6.236v13.223h4.502V21l2.531-.844 2.53-2.53H16.5L21 13.125V3H4.265zm14.906 9.281-2.812 2.813h-4.501l-2.53 2.53v-2.53H5.531V4.688h13.64v7.593zM15.656 7.5h-1.687v4.5h1.687V7.5zm-4.5 0H9.469v4.5h1.687V7.5z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="flex-shrink-0"
        >
          <circle cx="12" cy="12" r="10.5" fill="#26A5E4" />
          <path
            d="M16.9 7.8 5.9 12.1c-.7.3-.7.7-.1.9l2.8.9 6.5-4.1c.3-.2.6-.1.4.1l-5.3 4.8-.2 3c.3 0 .5-.1.7-.3l1.6-1.5 3.3 2.4c.6.3 1 .2 1.2-.6l2.1-9.9c.2-.8-.3-1.2-1-.9z"
            fill="#fff"
          />
        </svg>
      );
    default: {
      const faviconUrl = getSafeFaviconUrl(url);
      if (!faviconUrl || faviconFailed) {
        return <GlobeIcon size={size} />;
      }
      return (
        <img
          src={faviconUrl}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFaviconFailed(true)}
          className="rounded-[3px] flex-shrink-0 object-contain"
        />
      );
    }
  }
};
