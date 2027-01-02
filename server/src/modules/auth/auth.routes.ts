import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  clearAuthCookies,
  createServerSession,
  hashOpaqueToken,
  hashPasswordAsync,
  needsPasswordRehash,
  parseCookies,
  recordFailedLoginAttempt,
  RESET_TOKEN_TTL_MS,
  revokeAllUserSessions,
  revokeSessionById,
  revokeSessionByRawToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  setAuthCookies,
  verifyDummyPasswordAsync,
  verifyPasswordAsync,
} from '../../lib/auth';
import { serverCache } from '../../lib/cache';
import { getPool, isDbConfigured, query } from '../../lib/db';
import { reconcileDepartedSquads } from '../squad/squad.service';
import { logEvent } from '../../lib/logger';
import {
  deleteObject,
  getPresignedUrl,
  isStorageConfigured,
} from '../../lib/storage';
import {
  deleteAccountSchema,
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signupSchema,
} from './auth.schema';
import {
  createRateLimiter,
  requireAllowedOrigin,
  requireAuth,
} from '../../middleware/security';
import { DEFAULT_PILLAR_CONFIGS } from '../../../../shared/constants';

export const authRouter = Router();

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

const signupLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'auth-signup',
});

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'auth-login',
});

const resetRequestLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-reset-request',
});

const resetConfirmLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'auth-reset-confirm',
});

const authSessionLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'auth-session',
  keyBy: 'user',
});

const deleteAccountLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyPrefix: 'auth-delete-account',
  keyBy: 'user',
});

function makeInviteCode(): string {
  return crypto.randomBytes(6).toString('hex').toUpperCase();
}

function normalizeHandle(raw: string | undefined, fallbackName: string): string {
  const base = (raw || fallbackName || 'user')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]/g, '');
  return `@${(base || 'user').slice(0, 32)}`;
}

async function resolveAvatarUrl(avatarKey: string | null): Promise<string | null> {
  if (!avatarKey || !isStorageConfigured()) return null;
  try {
    return await getPresignedUrl(avatarKey, 21600);
  } catch {
    return null;
  }
}

async function getUserSquad(userId: string) {
  const res = await query<{ id: string; name: string; invite_code: string }>(
    `SELECT s.id, s.name, s.invite_code
     FROM squads s
     JOIN squad_members sm ON sm.squad_id = s.id
     WHERE sm.user_id = $1
     ORDER BY sm.joined_at ASC
     LIMIT 1`,
    [userId]
  );
  if (res.rows[0]) {
    return {
      id: res.rows[0].id,
      name: res.rows[0].name,
      inviteCode: res.rows[0].invite_code,
    };
  }
  return null;
}

authRouter.post('/signup', requireAllowedOrigin, signupLimiter, async (req: Request, res: Response) => {
  if (!isDbConfigured()) {
    res.status(503).json({ error: 'Database service is not configured.' });
    return;
  }

  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid signup input.' });
    return;
  }

  const { email, password, displayName, handle, inviteCode, squadName, theme } = parsed.data;
  const initialTheme: 'light' | 'dark' = theme === 'light' ? 'light' : 'dark';
  const cleanHandle = normalizeHandle(handle, displayName);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const prevCookieToken = parseCookies(req)[SESSION_COOKIE_NAME];

  try {
    // Cheap existence / uniqueness checks before expensive scrypt hashing
    if (inviteCode) {
      const invCheck = await query<{ id: string }>(
        'SELECT id FROM squads WHERE invite_code = $1 LIMIT 1',
        [inviteCode]
      );
      if (invCheck.rows.length === 0) {
        res.status(404).json({ error: 'Squad invite code not found.' });
        return;
      }
    }
    const existingUser = await query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1 OR handle = $2 LIMIT 1',
      [email, cleanHandle]
    );
    if (existingUser.rows.length > 0) {
      res.status(409).json({
        error: 'An account with that email or handle already exists.',
      });
      return;
    }
    const pwHash = await hashPasswordAsync(password);
    let createdUserRow: {
      id: string;
      email: string;
      display_name: string;
      handle: string;
    };
    let squad: { id: string; name: string; invite_code: string };

    if (!inviteCode) {
      const newCode = makeInviteCode();
      try {
        const cteRes = await query<{
          user_id: string;
          email: string;
          display_name: string;
          handle: string;
          squad_id: string;
          squad_name: string;
          squad_invite_code: string;
        }>(
          `WITH new_user AS (
             INSERT INTO users (email, password_hash, display_name, handle)
             VALUES ($1, $2, $3, $4)
             RETURNING id, email, display_name, handle
           ),
           new_settings AS (
             INSERT INTO user_settings (user_id, theme, pillar_configs)
             SELECT id, $11, $5::jsonb FROM new_user
           ),
           new_squad AS (
             INSERT INTO squads (name, invite_code, created_by)
             SELECT $6, $7, id FROM new_user
             RETURNING id, name, invite_code
           ),
           new_member AS (
             INSERT INTO squad_members (squad_id, user_id, role)
             SELECT new_squad.id, new_user.id, 'owner'
             FROM new_user, new_squad
           ),
           new_session AS (
             INSERT INTO sessions (user_id, token_hash, csrf_token, expires_at)
             SELECT id, $8, $9, $10 FROM new_user
             RETURNING id
           )
           SELECT
             new_user.id AS user_id,
             new_user.email,
             new_user.display_name,
             new_user.handle,
             new_squad.id AS squad_id,
             new_squad.name AS squad_name,
             new_squad.invite_code AS squad_invite_code
           FROM new_user, new_squad, new_session`,
          [
            email,
            pwHash,
            displayName,
            cleanHandle,
            JSON.stringify(DEFAULT_PILLAR_CONFIGS),
            squadName || 'Inner Circle 4',
            newCode,
            tokenHash,
            csrfToken,
            expiresAtIso,
            initialTheme,
          ]
        );
        const row = cteRes.rows[0];
        createdUserRow = {
          id: row.user_id,
          email: row.email,
          display_name: row.display_name,
          handle: row.handle,
        };
        squad = {
          id: row.squad_id,
          name: row.squad_name,
          invite_code: row.squad_invite_code,
        };
      } catch (err) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === '23505') {
          res.status(409).json({
            error: 'An account with that email or handle already exists.',
          });
          return;
        }
        throw err;
      }
    } else {
      const client = await getPool().connect();

      try {
        await client.query('BEGIN');

        const existing = await client.query(
          'SELECT id FROM users WHERE email = $1 OR handle = $2',
          [email, cleanHandle]
        );
        if (existing.rows.length > 0) {
          await client.query('ROLLBACK');
          res.status(409).json({
            error: 'An account with that email or handle already exists.',
          });
          return;
        }

        const userInsert = await client.query<{
          id: string;
          email: string;
          display_name: string;
          handle: string;
        }>(
          `INSERT INTO users (email, password_hash, display_name, handle)
           VALUES ($1, $2, $3, $4)
           RETURNING id, email, display_name, handle`,
          [email, pwHash, displayName, cleanHandle]
        );
        createdUserRow = userInsert.rows[0];

        await client.query(
          `INSERT INTO user_settings (user_id, theme, pillar_configs)
           VALUES ($1, $2, $3::jsonb)`,
          [createdUserRow.id, initialTheme, JSON.stringify(DEFAULT_PILLAR_CONFIGS)]
        );

        const sqRes = await client.query<{
          id: string;
          name: string;
          invite_code: string;
        }>(
          'SELECT id, name, invite_code FROM squads WHERE invite_code = $1 FOR UPDATE',
          [inviteCode]
        );
        if (sqRes.rows.length === 0) {
          await client.query('ROLLBACK');
          res.status(404).json({ error: 'Squad invite code not found.' });
          return;
        }
        const countRes = await client.query<{ cnt: number }>(
          'SELECT COUNT(*)::int AS cnt FROM squad_members WHERE squad_id = $1',
          [sqRes.rows[0].id]
        );
        if (countRes.rows[0].cnt >= 4) {
          await client.query('ROLLBACK');
          res.status(409).json({ error: 'That squad already has 4 users.' });
          return;
        }
        squad = sqRes.rows[0];

        await client.query(
          'INSERT INTO squad_members (squad_id, user_id, role) VALUES ($1, $2, $3)',
          [squad.id, createdUserRow.id, 'member']
        );
        await client.query(
          `INSERT INTO sessions (user_id, token_hash, csrf_token, expires_at)
           VALUES ($1, $2, $3, $4)`,
          [createdUserRow.id, tokenHash, csrfToken, expiresAtIso]
        );

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        const pgErr = err as { code?: string };
        if (pgErr?.code === '23505') {
          res.status(409).json({
            error: 'An account with that email or handle already exists.',
          });
          return;
        }
        throw err;
      } finally {
        client.release();
      }
    }

    if (prevCookieToken) {
      await revokeSessionByRawToken(prevCookieToken).catch((err) => {
        logEvent('warn', 'revoke_prev_session_failed', {
          requestId: req.requestId,
          message: err instanceof Error ? err.message : String(err),
        });
      });
    }
    setAuthCookies(req, res, rawToken, csrfToken);
    serverCache.invalidatePrefix('leaderboard:');

    res.status(201).json({
      csrfToken,
      user: {
        id: createdUserRow.id,
        email: createdUserRow.email,
        displayName: createdUserRow.display_name,
        handle: createdUserRow.handle,
        avatarUrl: null,
      },
      squad: {
        id: squad.id,
        name: squad.name,
        inviteCode: squad.invite_code,
      },
    });
  } catch (err) {
    logEvent('error', 'signup_error', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

authRouter.post('/login', requireAllowedOrigin, loginLimiter, async (req: Request, res: Response) => {
  if (!isDbConfigured()) {
    res.status(503).json({ error: 'Database service is not configured.' });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const { email, password } = parsed.data;
  const prevCookieToken = parseCookies(req)[SESSION_COOKIE_NAME];

  try {
    const resUser = await query<{
      id: string;
      email: string;
      password_hash: string;
      display_name: string;
      handle: string;
      avatar_key: string | null;
      failed_login_attempts: number;
      locked_until: string | null;
    }>(
      `SELECT id, email, password_hash, display_name, handle, avatar_key,
              failed_login_attempts, locked_until
       FROM users WHERE email = $1`,
      [email]
    );
    const user = resUser.rows[0];

    const lockedUntilMs = user?.locked_until
      ? new Date(user.locked_until).getTime()
      : 0;
    if (lockedUntilMs > Date.now()) {
      await verifyDummyPasswordAsync(password);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const validPassword = user
      ? await verifyPasswordAsync(password, user.password_hash)
      : (await verifyDummyPasswordAsync(password), false);

    if (!user || !validPassword) {
      if (user) {
        await recordFailedLoginAttempt(user.id, MAX_FAILED_LOGINS, LOCKOUT_MINUTES);
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.failed_login_attempts > 0 || user.locked_until) {
      const unlockRes = await query<{ id: string }>(
        `UPDATE users
         SET failed_login_attempts = 0, locked_until = NULL
         WHERE id = $1 AND (locked_until IS NULL OR locked_until <= NOW())
         RETURNING id`,
        [user.id]
      );
      if ((unlockRes.rowCount ?? 0) === 0) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
    }

    // Lazily upgrade legacy or lower-cost scrypt hashes on successful login
    if (needsPasswordRehash(user.password_hash)) {
      void hashPasswordAsync(password)
        .then((nextHash) =>
          query(
            'UPDATE users SET password_hash = $1 WHERE id = $2 AND password_hash = $3',
            [nextHash, user.id, user.password_hash]
          )
        )
        .catch((rehashErr) => {
          logEvent('warn', 'password_rehash_failed', {
            requestId: req.requestId,
            message: rehashErr instanceof Error ? rehashErr.message : String(rehashErr),
          });
        });
    }

    const [squad, avatarUrl, session] = await Promise.all([
      getUserSquad(user.id),
      resolveAvatarUrl(user.avatar_key),
      createServerSession(user.id),
    ]);

    if (prevCookieToken) {
      await revokeSessionByRawToken(prevCookieToken).catch((err) => {
        logEvent('warn', 'revoke_prev_session_failed', {
          requestId: req.requestId,
          message: err instanceof Error ? err.message : String(err),
        });
      });
    }
    setAuthCookies(req, res, session.rawToken, session.csrfToken);

    res.json({
      csrfToken: session.csrfToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        handle: user.handle,
        avatarUrl,
      },
      squad,
    });
  } catch (err) {
    logEvent('error', 'login_error', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

authRouter.post('/logout', requireAuth, authSessionLimiter, async (req: Request, res: Response) => {
  try {
    await revokeSessionById(req.user!.sessionId);
    clearAuthCookies(req, res);
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'logout_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to log out cleanly.' });
  }
});

authRouter.post('/logout-all', requireAuth, authSessionLimiter, async (req: Request, res: Response) => {
  try {
    await revokeAllUserSessions(req.user!.id);
    clearAuthCookies(req, res);
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'logout_all_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to revoke sessions.' });
  }
});

authRouter.delete('/account', requireAuth, deleteAccountLimiter, async (req: Request, res: Response) => {
  const parsed = deleteAccountSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Type DELETE and enter your password.',
    });
    return;
  }

  try {
    const uid = req.user!.id;
    const userRes = await query<{
      password_hash: string;
      avatar_key: string | null;
      failed_login_attempts: number;
      locked_until: string | null;
    }>(
      `SELECT password_hash, avatar_key, failed_login_attempts, locked_until
       FROM users WHERE id = $1 LIMIT 1`,
      [uid]
    );
    const user = userRes.rows[0];
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const lockedUntilMs = user.locked_until
      ? new Date(user.locked_until).getTime()
      : 0;
    if (lockedUntilMs > Date.now()) {
      await verifyDummyPasswordAsync(parsed.data.password);
      res.status(401).json({ error: 'Account is temporarily locked. Try again later.' });
      return;
    }

    const valid = await verifyPasswordAsync(parsed.data.password, user.password_hash);
    if (!valid) {
      await recordFailedLoginAttempt(uid, MAX_FAILED_LOGINS, LOCKOUT_MINUTES);
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    const prefix = `avatars/${uid}/`;
    const keysToDelete = new Set<string>();

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      // Lock user row and read avatar/media keys inside the same tx so concurrent uploads can't orphan S3 objects
      const lockedUser = await client.query<{ avatar_key: string | null }>(
        'SELECT avatar_key FROM users WHERE id = $1 FOR UPDATE',
        [uid]
      );
      const mediaRes = await client.query<{ object_key: string }>(
        'SELECT object_key FROM media_uploads WHERE user_id = $1',
        [uid]
      );
      for (const row of mediaRes.rows) {
        if (row.object_key.startsWith(prefix)) keysToDelete.add(row.object_key);
      }
      const lockedAvatarKey = lockedUser.rows[0]?.avatar_key;
      if (lockedAvatarKey && lockedAvatarKey.startsWith(prefix)) {
        keysToDelete.add(lockedAvatarKey);
      }
      const oldSquads = await client.query<{ squad_id: string }>(
        'SELECT squad_id FROM squad_members WHERE user_id = $1 ORDER BY squad_id ASC',
        [uid]
      );
      if (oldSquads.rows.length > 0) {
        await client.query(
          'SELECT id FROM squads WHERE id = ANY($1::uuid[]) ORDER BY id ASC FOR UPDATE',
          [oldSquads.rows.map((r) => r.squad_id)]
        );
      }
      const departed = await client.query<{ squad_id: string; role: string }>(
        'DELETE FROM squad_members WHERE user_id = $1 RETURNING squad_id, role',
        [uid]
      );
      await client.query('DELETE FROM users WHERE id = $1', [uid]);
      await reconcileDepartedSquads(client, departed.rows);
      await client.query('COMMIT');
    } catch (txErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw txErr;
    } finally {
      client.release();
    }

    serverCache.invalidatePrefix('leaderboard:');

    if (keysToDelete.size > 0 && isStorageConfigured()) {
      const keyList = Array.from(keysToDelete);
      const settled = await Promise.allSettled(keyList.map((k) => deleteObject(k)));
      settled.forEach((r, idx) => {
        if (r.status === 'rejected') {
          logEvent('warn', 'account_delete_s3_failed', {
            requestId: req.requestId,
            objectKey: keyList[idx],
            message: r.reason instanceof Error ? r.reason.message : String(r.reason),
          });
        }
      });
    }

    clearAuthCookies(req, res);
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'delete_account_error', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to delete account.' });
  }
});

authRouter.get('/me', requireAuth, authSessionLimiter, async (req: Request, res: Response) => {
  try {
    const resUser = await query<{
      id: string;
      email: string;
      display_name: string;
      handle: string;
      avatar_key: string | null;
    }>(
      'SELECT id, email, display_name, handle, avatar_key FROM users WHERE id = $1',
      [req.user!.id]
    );
    const user = resUser.rows[0];
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const [squad, avatarUrl] = await Promise.all([
      getUserSquad(user.id),
      resolveAvatarUrl(user.avatar_key),
    ]);
    res.json({
      csrfToken: req.user!.csrfToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.display_name,
        handle: user.handle,
        avatarUrl,
      },
      squad,
    });
  } catch (err) {
    logEvent('error', 'auth_me_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to verify session' });
  }
});

authRouter.post(
  '/password-reset/request',
  requireAllowedOrigin,
  resetRequestLimiter,
  async (req: Request, res: Response) => {
    if (!isDbConfigured()) {
      res.status(503).json({ error: 'Database service is not configured.' });
      return;
    }

    const parsed = passwordResetRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const genericResponse = {
      ok: true,
      message:
        'If an account exists for that email, a single-use 15-minute reset link will be dispatched once transactional email delivery is configured.',
    };

    try {
      // Per-email hashed bucket prevents distributed reset flooding against a single account
      const emailBucket = `auth-reset-email:${hashOpaqueToken(parsed.data.email)}`;
      const windowSec = 15 * 60;
      const rlRes = await query<{ hits: number }>(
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
         RETURNING hits`,
        [emailBucket, windowSec]
      );
      if ((rlRes.rows[0]?.hits ?? 0) > 3) {
        res.json(genericResponse);
        return;
      }

      const userRes = await query<{ id: string }>(
        'SELECT id FROM users WHERE email = $1',
        [parsed.data.email]
      );
      if (userRes.rows[0]) {
        const rawReset = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashOpaqueToken(rawReset);
        const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
        // Atomically invalidate prior unused reset tokens and insert the new one
        const client = await getPool().connect();
        try {
          await client.query('BEGIN');
          await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [
            userRes.rows[0].id,
          ]);
          await client.query(
            `UPDATE password_reset_tokens SET used_at = NOW()
             WHERE user_id = $1 AND used_at IS NULL`,
            [userRes.rows[0].id]
          );
          await client.query(
            `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
             VALUES ($1, $2, $3)`,
            [userRes.rows[0].id, tokenHash, expiresAt.toISOString()]
          );
          await client.query('COMMIT');
        } catch (txErr) {
          await client.query('ROLLBACK').catch(() => {});
          throw txErr;
        } finally {
          client.release();
        }
      }

      // Always respond identically to avoid email enumeration and never return reset tokens in HTTP responses.
      res.json(genericResponse);
    } catch (err) {
      logEvent('error', 'password_reset_request_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to process reset request.' });
    }
  }
);

authRouter.post(
  '/password-reset/confirm',
  requireAllowedOrigin,
  resetConfirmLimiter,
  async (req: Request, res: Response) => {
    if (!isDbConfigured()) {
      res.status(503).json({ error: 'Database service is not configured.' });
      return;
    }

    const parsed = passwordResetConfirmSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid password reset request.',
      });
      return;
    }

    try {
      const tokenHash = hashOpaqueToken(parsed.data.token);
      // Cheap validity check BEFORE expensive scrypt hashing (prevents CPU amplification)
      const preCheck = await query<{ id: string }>(
        `SELECT id FROM password_reset_tokens
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
         LIMIT 1`,
        [tokenHash]
      );
      if (preCheck.rows.length === 0) {
        res.status(400).json({ error: 'Reset token is invalid or expired.' });
        return;
      }
      // Hash asynchronously before opening the DB transaction / row lock
      const newHash = await hashPasswordAsync(parsed.data.newPassword);
      const client = await getPool().connect();
      try {
        await client.query('BEGIN');
        const tokRes = await client.query<{ id: string; user_id: string }>(
          `SELECT id, user_id
           FROM password_reset_tokens
           WHERE token_hash = $1
             AND used_at IS NULL
             AND expires_at > NOW()
           FOR UPDATE`,
          [tokenHash]
        );
        const resetRow = tokRes.rows[0];
        if (!resetRow) {
          await client.query('ROLLBACK');
          res.status(400).json({ error: 'Reset token is invalid or expired.' });
          return;
        }

        await client.query(
          'UPDATE users SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL WHERE id = $2',
          [newHash, resetRow.user_id]
        );
        // Consume all unused reset tokens for this user
        await client.query(
          'UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL',
          [resetRow.user_id]
        );
        await client.query(
          'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
          [resetRow.user_id]
        );
        await client.query('COMMIT');
        clearAuthCookies(req, res);
        res.json({ ok: true });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      logEvent('error', 'password_reset_confirm_error', {
        requestId: req.requestId,
        message: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  }
);
