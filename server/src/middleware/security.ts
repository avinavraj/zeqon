import type { NextFunction, Request, Response } from 'express';
import {
  CSRF_COOKIE_NAME,
  hashOpaqueToken,
  parseCookies,
  safeEqualStrings,
  SESSION_COOKIE_NAME,
} from '../lib/auth';
import { isDbConfigured, query } from '../lib/db';
import { logEvent } from '../lib/logger';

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
  const rawOrigins = process.env.CLIENT_ORIGINS?.trim();
  const configured = rawOrigins || process.env.CLIENT_ORIGIN?.trim() || '';
  const origins = new Set(
    configured
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

  // Include system-injected Vercel hostnames so production & preview URLs stay same-origin safe
  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host && host.trim()) {
      origins.add(
        `https://${host.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
      );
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
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
  );
  res.setHeader('Cache-Control', 'no-store');
  if (process.env.NODE_ENV === 'production' || req.secure) {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains'
    );
  }
  next();
}

const MEMORY_LIMITER_MAX_KEYS = 5000;

/** Normalize IPv4, IPv4-mapped IPv6, and compressed/uncompressed IPv6 into canonical /64 buckets. */
export function normalizeRateLimitIp(rawIp: string): string {
  const trimmed = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!trimmed || !trimmed.includes(':')) return trimmed || 'unknown';

  const mappedMatch = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(trimmed);
  if (mappedMatch) return mappedMatch[1];

  // Handle mixed IPv4-in-IPv6 tail (e.g. 2001:db8::192.0.2.1)
  const clean = trimmed.split('%')[0];
  const halves = clean.split('::');
  if (halves.length > 2) return clean;

  const parseSide = (side: string): string[] =>
    side
      ? side
          .split(':')
          .filter(Boolean)
          .flatMap((part) => {
            if (part.includes('.')) {
              const octets = part.split('.').map(Number);
              if (
                octets.length === 4 &&
                octets.every((o) => Number.isInteger(o) && o >= 0 && o <= 255)
              ) {
                return [
                  ((octets[0] << 8) | octets[1]).toString(16).padStart(4, '0'),
                  ((octets[2] << 8) | octets[3]).toString(16).padStart(4, '0'),
                ];
              }
            }
            return [part.padStart(4, '0')];
          })
      : [];

  let groups: string[];
  if (halves.length === 2) {
    const left = parseSide(halves[0]);
    const right = parseSide(halves[1]);
    const missing = Math.max(0, 8 - left.length - right.length);
    groups = [...left, ...Array<string>(missing).fill('0000'), ...right];
  } else {
    groups = parseSide(clean);
  }

  if (groups.length !== 8) return clean;
  return `${groups.slice(0, 4).join(':')}::/64`;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix: string;
  keyBy?: 'ip' | 'user';
  store?: 'db' | 'memory';
}) {
  const memoryHits = new Map<string, number[]>();
  let lastSweepAt = 0;

  const checkMemoryLimit = (
    key: string
  ): { limited: boolean; remaining: number; retryAfterSec: number } => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (memoryHits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= options.max) {
      // Refresh LRU position so blocked keys cannot be evicted early to reset their limit
      memoryHits.delete(key);
      memoryHits.set(key, recent);
      const oldest = recent[0] ?? now;
      return {
        limited: true,
        remaining: 0,
        retryAfterSec: Math.max(
          1,
          Math.ceil((oldest + options.windowMs - now) / 1000)
        ),
      };
    }
    recent.push(now);
    // Refresh insertion order for simple LRU eviction
    memoryHits.delete(key);
    memoryHits.set(key, recent);

    if (memoryHits.size > MEMORY_LIMITER_MAX_KEYS) {
      if (now - lastSweepAt >= 10_000) {
        lastSweepAt = now;
        for (const [k, timestamps] of memoryHits.entries()) {
          if (!timestamps.some((t) => t > cutoff)) {
            memoryHits.delete(k);
          }
        }
      }
      // Hard cap: evict oldest inserted keys if still above ceiling
      while (memoryHits.size > MEMORY_LIMITER_MAX_KEYS) {
        const oldestKey = memoryHits.keys().next().value;
        if (oldestKey === undefined) break;
        memoryHits.delete(oldestKey);
      }
    }

    return {
      limited: false,
      remaining: Math.max(0, options.max - recent.length),
      retryAfterSec: 0,
    };
  };

  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const rawIp = req.ip || req.socket.remoteAddress || 'unknown';
    const ip = normalizeRateLimitIp(rawIp);
    const subject =
      options.keyBy === 'user' && req.user?.id ? `u:${req.user.id}` : `ip:${ip}`;
    const key = `${options.keyPrefix}:${subject}`;
    const windowSec = Math.max(1, Math.ceil(options.windowMs / 1000));

    if (options.store !== 'memory' && isDbConfigured()) {
      try {
        const result = await query<{ hits: number; ttl_sec: number }>(
          `INSERT INTO rate_limit_buckets (bucket_key, hits, reset_at)
           VALUES ($1, 1, NOW() + make_interval(secs => $2::int))
           ON CONFLICT (bucket_key) DO UPDATE SET
             hits = CASE
               WHEN rate_limit_buckets.reset_at <= NOW() THEN 1
               ELSE rate_limit_buckets.hits + 1
             END,
             reset_at = CASE
               WHEN rate_limit_buckets.reset_at <= NOW()
                 THEN NOW() + make_interval(secs => $2::int)
               ELSE rate_limit_buckets.reset_at
             END
           RETURNING hits, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - NOW()))))::int AS ttl_sec`,
          [key, windowSec]
        );

        if (Math.random() < 0.005) {
          query(
            `DELETE FROM rate_limit_buckets
             WHERE bucket_key IN (
               SELECT bucket_key FROM rate_limit_buckets
               WHERE reset_at < NOW() - INTERVAL '5 minutes'
               LIMIT 500
             )`
          ).catch(() => {});
        }

        const row = result.rows[0];
        if (row) {
          res.setHeader('X-RateLimit-Limit', String(options.max));
          if (row.hits > options.max) {
            res.setHeader('Retry-After', String(row.ttl_sec));
            res.setHeader('X-RateLimit-Remaining', '0');
            res.status(429).json({
              error: 'Too many requests. Please slow down and try again shortly.',
            });
            return;
          }
          res.setHeader(
            'X-RateLimit-Remaining',
            String(Math.max(0, options.max - row.hits))
          );
          next();
          return;
        }
      } catch (err) {
        logEvent('warn', 'rate_limit_db_fallback', {
          prefix: options.keyPrefix,
          message: err instanceof Error ? err.message : String(err),
        });
        // Fall back to bounded process-local memory limiter if Postgres is momentarily unreachable
      }
    }

    const mem = checkMemoryLimit(key);
    if (mem.limited) {
      res.setHeader('Retry-After', String(mem.retryAfterSec));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error: 'Too many requests. Please slow down and try again shortly.',
      });
      return;
    }

    res.setHeader('X-RateLimit-Remaining', String(mem.remaining));
    next();
  };
}

const INVALID_ORIGIN = '__invalid_origin__';

function getRequestOrigin(req: Request): string | null {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return origin.trim().replace(/\/+$/, '');
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return new URL(referer).origin.replace(/\/+$/, '');
    } catch {
      return INVALID_ORIGIN;
    }
  }
  return null;
}

export function requireAllowedOrigin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const reqOrigin = getRequestOrigin(req);
  if (
    reqOrigin &&
    (reqOrigin === INVALID_ORIGIN || !getAllowedOrigins().includes(reqOrigin))
  ) {
    res.status(403).json({ error: 'Origin not allowed' });
    return;
  }
  next();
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
  const bearerToken = /^Bearer\s+/i.test(authHeader)
    ? authHeader.replace(/^Bearer\s+/i, '').trim()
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

    // Enforce CSRF + Origin/Referer verification for cookie-authenticated mutations
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (authTransport === 'cookie' && isMutating) {
      const reqOrigin = getRequestOrigin(req);
      if (
        reqOrigin &&
        (reqOrigin === INVALID_ORIGIN || !getAllowedOrigins().includes(reqOrigin))
      ) {
        res.status(403).json({ error: 'Origin not allowed' });
        return;
      }
      const sameSiteNone =
        (process.env.COOKIE_SAMESITE || '').trim().toLowerCase() === 'none';
      if (!reqOrigin && sameSiteNone) {
        res.status(403).json({ error: 'Origin header required' });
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

    // Throttle last_seen writes to once per 5 minutes per session to cut WAL churn
    query(
      `UPDATE sessions
       SET last_seen_at = NOW()
       WHERE id = $1
         AND (last_seen_at IS NULL OR last_seen_at < NOW() - INTERVAL '5 minutes')`,
      [row.session_id]
    ).catch(() => {});

    next();
  } catch (err) {
    logEvent('error', 'auth_verification_error', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to authenticate request' });
  }
}
