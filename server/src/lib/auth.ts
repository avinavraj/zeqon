import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { query } from './db';

export const SESSION_COOKIE_NAME = 'zeqon_session';
export const CSRF_COOKIE_NAME = 'zeqon_csrf';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
export const RESET_TOKEN_TTL_MS = 1000 * 60 * 15; // 15 minutes

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 5;
const LEGACY_SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const SCRYPT_PARAMS = {
  N: SCRYPT_N,
  r: SCRYPT_R,
  p: SCRYPT_P,
  maxmem: SCRYPT_MAXMEM,
};
// Historical `${salt}:${derivedHex}` hashes were created with N=16384, r=8, p=1
const LEGACY_SCRYPT_PARAMS = {
  N: SCRYPT_N,
  r: SCRYPT_R,
  p: LEGACY_SCRYPT_P,
  maxmem: SCRYPT_MAXMEM,
};

export function needsPasswordRehash(storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return true;
  const parts = storedHash.split('$');
  if (parts.length !== 6) return true;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  return n < SCRYPT_N || r < SCRYPT_R || (n === SCRYPT_N && r === SCRYPT_R && p < SCRYPT_P);
}

function scryptAsync(
  password: string,
  salt: string,
  keylen: number,
  options: crypto.ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

// Lazily computed dummy hash to equalize login latency without blocking module import / cold start
let dummyPasswordHashPromise: Promise<string> | null = null;
function getDummyPasswordHash(): Promise<string> {
  if (!dummyPasswordHashPromise) {
    dummyPasswordHashPromise = hashPasswordAsync(
      crypto.randomBytes(16).toString('hex')
    ).catch((err) => {
      dummyPasswordHashPromise = null;
      throw err;
    });
  }
  return dummyPasswordHashPromise;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS)
    .toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (
    await scryptAsync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS)
  ).toString('hex');
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

function parseStoredHash(storedHash: string): {
  salt: string;
  expectedHex: string;
  opts: crypto.ScryptOptions;
} | null {
  if (!storedHash) return null;
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 6) return null;
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expectedHex = parts[5];
    if (
      !Number.isInteger(n) ||
      n < 1024 ||
      n > 131072 ||
      (n & (n - 1)) !== 0 ||
      !Number.isInteger(r) ||
      r < 1 ||
      r > 32 ||
      128 * n * r > SCRYPT_MAXMEM ||
      !Number.isInteger(p) ||
      p < 1 ||
      p > 8 ||
      !/^[a-f0-9]{16,128}$/.test(salt) ||
      !/^[a-f0-9]{128}$/.test(expectedHex)
    ) {
      return null;
    }
    return {
      salt,
      expectedHex,
      opts: { N: n, r, p, maxmem: SCRYPT_MAXMEM },
    };
  }
  // Legacy format: `${salt}:${derivedHex}`
  const legacyParts = storedHash.split(':');
  if (legacyParts.length !== 2) return null;
  const [salt, expectedHex] = legacyParts;
  if (
    !salt ||
    !/^[a-f0-9]{16,128}$/.test(salt) ||
    !expectedHex ||
    !/^[a-f0-9]{128}$/.test(expectedHex)
  ) {
    return null;
  }
  return { salt, expectedHex, opts: LEGACY_SCRYPT_PARAMS };
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parsed = parseStoredHash(storedHash);
  if (!parsed) return false;
  try {
    const derived = crypto.scryptSync(
      password,
      parsed.salt,
      SCRYPT_KEYLEN,
      parsed.opts
    );
    const expected = Buffer.from(parsed.expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function verifyPasswordAsync(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parsed = parseStoredHash(storedHash);
  if (!parsed) return false;
  try {
    const derived = await scryptAsync(
      password,
      parsed.salt,
      SCRYPT_KEYLEN,
      parsed.opts
    );
    const expected = Buffer.from(parsed.expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function verifyDummyPasswordAsync(password: string): Promise<void> {
  const dummyHash = await getDummyPasswordHash();
  await verifyPasswordAsync(password, dummyHash);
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

/** RFC 6265 first-wins cookie parsing to resist duplicate cookie shadowing */
export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const cookies: Record<string, string> = Object.create(null);
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (Object.prototype.hasOwnProperty.call(cookies, key)) continue;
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
  return process.env.NODE_ENV === 'production' || Boolean(req.secure);
}

function resolveCookieSameSite(secure: boolean): 'none' | 'lax' {
  return (process.env.COOKIE_SAMESITE || '').trim().toLowerCase() === 'none' &&
    secure
    ? 'none'
    : 'lax';
}

export function setAuthCookies(
  req: Request,
  res: Response,
  rawSessionToken: string,
  csrfToken: string
): void {
  const secure = isSecureCookieRequest(req);
  const sameSite = resolveCookieSameSite(secure);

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
  const sameSite = resolveCookieSameSite(secure);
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

export async function revokeSessionByRawToken(rawToken: string | undefined): Promise<void> {
  if (!rawToken || !/^[a-f0-9]{64}$/.test(rawToken)) return;
  const tokenHash = hashOpaqueToken(rawToken);
  await query(
    `UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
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

/**
 * Atomically increment failed login counter and transition to a temporary lock
 * once maxAttempts is reached. Never clears an active lock written concurrently.
 */
export async function recordFailedLoginAttempt(
  userId: string,
  maxAttempts = 5,
  lockoutMinutes = 15
): Promise<void> {
  await query(
    `UPDATE users
     SET failed_login_attempts = CASE
           WHEN locked_until IS NOT NULL AND locked_until > NOW() THEN failed_login_attempts
           WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1
           ELSE failed_login_attempts + 1
         END,
         locked_until = CASE
           WHEN locked_until IS NOT NULL AND locked_until > NOW() THEN locked_until
           WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until <= NOW() THEN 1 ELSE failed_login_attempts + 1 END) >= $1
             THEN NOW() + make_interval(mins => $2::int)
           ELSE NULL
         END
     WHERE id = $3`,
    [maxAttempts, lockoutMinutes, userId]
  );
}
