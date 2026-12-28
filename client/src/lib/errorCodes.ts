import type { ErrorCode } from '../components/ui/ErrorPage';

export interface ClassifiedError {
  supportCode: string;
  eyebrow: string;
  title: string;
  description: string;
  summary: string;
  hint: string;
  isStaleChunk: boolean;
}

export function isStaleChunkError(error: Error | string | null | undefined): boolean {
  const msg = typeof error === 'string' ? error : `${error?.name ?? ''} ${error?.message ?? ''}`;
  return /dynamically imported module|loading chunk|loading css chunk|failed to fetch module|importing a module script failed/i.test(
    msg
  );
}

export function generateErrorRef(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const pick = () => alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${pick()}${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}${pick()}`;
}

function safeDetailSummary(raw: string | undefined): string {
  if (!raw) return 'Unexpected interruption';
  // Extract only the filename if a chunk URL is present to avoid leaking long URLs
  const urlMatch = raw.match(/https?:\/\/[^\s)]+\/([a-zA-Z0-9._-]+\.(?:js|css))/);
  if (urlMatch?.[1]) {
    return `Missing asset chunk: ${urlMatch[1]}`;
  }
  return raw.replace(/\s+/g, ' ').trim().slice(0, 140);
}

export function classifyUiError(
  httpCode: ErrorCode,
  error?: Error | null,
  detail?: string
): ClassifiedError {
  const combined = error?.message || detail || '';

  if (httpCode === 404) {
    return {
      supportCode: 'ZQN-HTTP-404',
      eyebrow: 'Route Offline',
      title: 'Page not found',
      description:
        'This address does not exist or has been moved. Your tracked data is completely untouched.',
      summary: safeDetailSummary(detail || 'Unmapped client route'),
      hint: 'Check the URL spelling or return to the dashboard.',
      isStaleChunk: false,
    };
  }

  if (httpCode === 403) {
    return {
      supportCode: 'ZQN-HTTP-403',
      eyebrow: 'Clearance Required',
      title: 'Access restricted',
      description:
        'You do not have permission to open this resource. Sign in with an authorized account or return home.',
      summary: safeDetailSummary(detail || 'Permission denied'),
      hint: 'Sign in again or contact support if this should be accessible.',
      isStaleChunk: false,
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      supportCode: 'ZQN-NET-OFFLINE',
      eyebrow: 'Connection Lost',
      title: 'You appear to be offline',
      description:
        'Zeqon could not reach the server to load this view. Reconnect to the internet and try again.',
      summary: 'Browser reports no active network connection',
      hint: 'Reconnect Wi-Fi or mobile data, then click Retry View.',
      isStaleChunk: false,
    };
  }

  if (isStaleChunkError(error ?? combined)) {
    return {
      supportCode: 'ZQN-APP-STALE-CHUNK',
      eyebrow: 'Update Available',
      title: 'A newer version is ready',
      description:
        'Zeqon was recently updated while this tab was open, so an older screen file is no longer available. Reload to continue — your data is safe.',
      summary: safeDetailSummary(combined),
      hint: 'Reloading fetches the latest build and resolves this immediately.',
      isStaleChunk: true,
    };
  }

  if (/timed out|timeouterror|aborterror/i.test(`${error?.name ?? ''} ${combined}`)) {
    return {
      supportCode: 'ZQN-API-TIMEOUT',
      eyebrow: 'Request Timed Out',
      title: 'Server took too long',
      description:
        'The request timed out before finishing. Your saved progress on the server is safe.',
      summary: safeDetailSummary(combined),
      hint: 'Retry in a moment or check your network connection.',
      isStaleChunk: false,
    };
  }

  if (error?.name === 'TypeError') {
    return {
      supportCode: 'ZQN-APP-TYPE',
      eyebrow: 'View Interrupted',
      title: 'Something went wrong',
      description:
        'An unexpected display error interrupted this screen. Your saved progress remains safe on the server.',
      summary: safeDetailSummary(combined),
      hint: 'Share the support code below if reloading does not fix it.',
      isStaleChunk: false,
    };
  }

  if (error?.name === 'ReferenceError') {
    return {
      supportCode: 'ZQN-APP-REF',
      eyebrow: 'View Interrupted',
      title: 'Something went wrong',
      description:
        'A component reference error interrupted this screen. Your saved progress remains safe on the server.',
      summary: safeDetailSummary(combined),
      hint: 'Share the support code below if reloading does not fix it.',
      isStaleChunk: false,
    };
  }

  return {
    supportCode: error ? 'ZQN-APP-RENDER' : 'ZQN-HTTP-500',
    eyebrow: 'View Interrupted',
    title: 'Something went wrong',
    description:
      'An unexpected error interrupted this screen. Your saved progress remains safe on the server.',
    summary: safeDetailSummary(combined || 'Unexpected application error'),
    hint: 'Share the support code below if this keeps happening.',
    isStaleChunk: false,
  };
}
