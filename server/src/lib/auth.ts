import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { query } from './db.js';

export const SESSION_COOKIE_NAME = 'zeqon_session';
export const CSRF_COOKIE_NAME = 'zeqon_csrf';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
export const RESET_TOKEN_TTL_MS = 1000 * 60 * 15; // 15 minutes

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, 64, SCRYPT_PARAMS)
    .toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = (storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64, SCRYPT_PARAMS);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashOpaqueToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function safeEqualStrings(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isSecureCookieRequest(req: Request): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  );
}

export function setAuthCookies(
  req: Request,
  res: Response,
  rawSessionToken: string,
  csrfToken: string
): void {
  const secure = isSecureCookieRequest(req);
  const sameSite = process.env.COOKIE_SAMESITE === 'none' && secure ? 'none' : 'lax';

  res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearAuthCookies(req: Request, res: Response): void {
  const secure = isSecureCookieRequest(req);
  const sameSite = process.env.COOKIE_SAMESITE === 'none' && secure ? 'none' : 'lax';
  res.clearCookie(SESSION_COOKIE_NAME, { httpOnly: true, secure, sameSite, path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { httpOnly: false, secure, sameSite, path: '/' });
}

export interface CreatedSession {
  sessionId: string;
  rawToken: string;
  csrfToken: string;
  expiresAt: Date;
}

export async function createServerSession(userId: string): Promise<CreatedSession> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const inserted = await query<{ id: string }>(
    `INSERT INTO sessions (user_id, token_hash, csrf_token, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [userId, tokenHash, csrfToken, expiresAt.toISOString()]
  );

  return {
    sessionId: inserted.rows[0].id,
    rawToken,
    csrfToken,
    expiresAt,
  };
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  await query(
    `UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL`,
    [sessionId]
  );
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await query(
    `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
}
