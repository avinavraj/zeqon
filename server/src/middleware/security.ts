import type { NextFunction, Request, Response } from 'express';
import {
  CSRF_COOKIE_NAME,
  hashOpaqueToken,
  parseCookies,
  safeEqualStrings,
  SESSION_COOKIE_NAME,
} from '../lib/auth.js';
import { isDbConfigured, query } from '../lib/db.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  displayName: string;
  handle: string;
  sessionId: string;
  csrfToken: string;
  authTransport: 'cookie' | 'bearer';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function getAllowedOrigins(): string[] {
  const configured =
    process.env.CLIENT_ORIGINS || process.env.CLIENT_ORIGIN || '';
  const origins = new Set(
    configured
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  // Include system-injected Vercel hostnames so production & preview URLs stay same-origin safe
  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host && host.trim()) {
      origins.add(`https://${host.trim().replace(/^https?:\/\//, '')}`);
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
  }

  return Array.from(origins);
}

export function securityHeaders(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  );
  if (
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  ) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }
  next();
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
}) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${ip}`;

    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= options.max) {
      const oldest = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);

    // Opportunistic cleanup so memory stays bounded
    if (hits.size > 5000) {
      for (const [k, timestamps] of hits.entries()) {
        if (!timestamps.some((t) => t > cutoff)) {
          hits.delete(k);
        }
      }
    }

    res.setHeader(
      'X-RateLimit-Remaining',
      String(Math.max(0, options.max - recent.length))
    );
    next();
  };
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!isDbConfigured()) {
    res.status(503).json({
      error: 'Database service is not configured on the server.',
    });
    return;
  }

  const cookies = parseCookies(req);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || '';
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  const rawToken = cookieToken || bearerToken;
  const authTransport: 'cookie' | 'bearer' = cookieToken ? 'cookie' : 'bearer';

  if (!rawToken || !/^[a-f0-9]{64}$/.test(rawToken)) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const tokenHash = hashOpaqueToken(rawToken);
    const result = await query<{
      session_id: string;
      csrf_token: string;
      user_id: string;
      email: string;
      display_name: string;
      handle: string;
    }>(
      `SELECT s.id AS session_id, s.csrf_token, u.id AS user_id, u.email, u.display_name, u.handle
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash]
    );

    const row = result.rows[0];
    if (!row) {
      res.status(401).json({ error: 'Session expired or revoked' });
      return;
    }

    // Enforce CSRF + Origin verification for cookie-authenticated mutations
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (authTransport === 'cookie' && isMutating) {
      const origin = req.headers.origin;
      if (origin && !getAllowedOrigins().includes(origin)) {
        res.status(403).json({ error: 'Origin not allowed' });
        return;
      }

      const csrfHeader = String(req.headers['x-csrf-token'] || '');
      const csrfCookie = cookies[CSRF_COOKIE_NAME] || '';
      if (
        !csrfHeader ||
        !csrfCookie ||
        !safeEqualStrings(csrfHeader, csrfCookie) ||
        !safeEqualStrings(csrfHeader, row.csrf_token)
      ) {
        res.status(403).json({ error: 'Invalid or missing CSRF token' });
        return;
      }
    }

    req.user = {
      id: row.user_id,
      email: row.email,
      displayName: row.display_name,
      handle: row.handle,
      sessionId: row.session_id,
      csrfToken: row.csrf_token,
      authTransport,
    };

    // Update last_seen asynchronously without blocking request latency
    query('UPDATE sessions SET last_seen_at = NOW() WHERE id = $1', [
      row.session_id,
    ]).catch(() => {});

    next();
  } catch (err) {
    console.error('Session verification error:', err);
    res.status(500).json({ error: 'Failed to authenticate request' });
  }
}
