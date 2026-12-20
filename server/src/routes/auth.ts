import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  clearAuthCookies,
  createServerSession,
  hashOpaqueToken,
  hashPassword,
  RESET_TOKEN_TTL_MS,
  revokeAllUserSessions,
  revokeSessionById,
  SESSION_TTL_MS,
  setAuthCookies,
  verifyPassword,
} from '../lib/auth';
import { ensureSchema, getPool, isDbConfigured, query } from '../lib/db';
import { getPresignedUrl, isStorageConfigured } from '../lib/storage';
import {
  loginSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signupSchema,
} from '../lib/validation';
import { createRateLimiter, requireAuth } from '../middleware/security';

export const authRouter = Router();

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'auth',
});

const DEFAULT_PILLAR_CONFIGS = {
  physical: {
    label: 'Physical',
    shortLabel: 'PHYS',
    color: '#2081f9',
    description: 'Strength, calisthenics, yoga, sleep & energy.',
  },
  mental: {
    label: 'Mental',
    shortLabel: 'MIND',
    color: '#63a7fc',
    description: 'Clarity, mindfulness, stress resilience & focus.',
  },
  business: {
    label: 'Career',
    shortLabel: 'CARE',
    color: '#f99820',
    description: 'Work craft, leverage, leadership & career velocity.',
  },
  skill: {
    label: 'Skill Mastery',
    shortLabel: 'SKIL',
    color: '#7b8796',
    description: 'Deliberate practice, craft depth & learning hours.',
  },
  discipline: {
    label: 'Discipline',
    shortLabel: 'DISC',
    color: '#2081f9',
    description: 'Non-negotiables, morning protocol & impulse control.',
  },
  productivity: {
    label: 'Productivity',
    shortLabel: 'PROD',
    color: '#64748b',
    description: 'Deep work blocks, zero-distraction output & execution.',
  },
};

function makeInviteCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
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
    return await getPresignedUrl(avatarKey, 3600);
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

authRouter.post('/signup', authLimiter, async (req: Request, res: Response) => {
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
  const pwHash = hashPassword(password);
  const rawToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  try {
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
      await ensureSchema();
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
        }>('SELECT id, name, invite_code FROM squads WHERE invite_code = $1', [
          inviteCode,
        ]);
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
          res.status(409).json({ error: 'That squad already has 4 members.' });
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
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    setAuthCookies(req, res, rawToken, csrfToken);

    res.status(201).json({
      token: rawToken,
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
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

authRouter.post('/login', authLimiter, async (req: Request, res: Response) => {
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
    const lockActive = lockedUntilMs > Date.now();
    if (lockActive) {
      const minsLeft = Math.max(
        1,
        Math.ceil((lockedUntilMs - Date.now()) / 60000)
      );
      res.status(429).json({
        error: `Account temporarily locked due to failed attempts. Try again in ${minsLeft} min.`,
      });
      return;
    }

    if (!user || !verifyPassword(password, user.password_hash)) {
      if (user) {
        const prevAttempts = user.locked_until
          ? 0
          : (user.failed_login_attempts ?? 0);
        const nextAttempts = prevAttempts + 1;
        const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
        await query(
          `UPDATE users
           SET failed_login_attempts = $1,
               locked_until = $2
           WHERE id = $3`,
          [
            nextAttempts,
            shouldLock
              ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
              : null,
            user.id,
          ]
        );
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.failed_login_attempts > 0 || user.locked_until) {
      await query(
        'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1',
        [user.id]
      );
    }

    const [squad, avatarUrl, session] = await Promise.all([
      getUserSquad(user.id),
      resolveAvatarUrl(user.avatar_key),
      createServerSession(user.id),
    ]);

    setAuthCookies(req, res, session.rawToken, session.csrfToken);

    res.json({
      token: session.rawToken,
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
    console.error('Login error:', err);
    res.status(500).json({ error: 'Failed to sign in.' });
  }
});

authRouter.post('/logout', requireAuth, async (req: Request, res: Response) => {
  try {
    await revokeSessionById(req.user!.sessionId);
    clearAuthCookies(req, res);
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Failed to log out cleanly.' });
  }
});

authRouter.post('/logout-all', requireAuth, async (req: Request, res: Response) => {
  try {
    await revokeAllUserSessions(req.user!.id);
    clearAuthCookies(req, res);
    res.json({ ok: true });
  } catch (err) {
    console.error('Logout all error:', err);
    res.status(500).json({ error: 'Failed to revoke sessions.' });
  }
});

authRouter.get('/me', requireAuth, async (req: Request, res: Response) => {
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
    console.error('Auth me error:', err);
    res.status(500).json({ error: 'Failed to verify session' });
  }
});

authRouter.post(
  '/password-reset/request',
  authLimiter,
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

    try {
      const userRes = await query<{ id: string }>(
        'SELECT id FROM users WHERE email = $1',
        [parsed.data.email]
      );
      if (userRes.rows[0]) {
        const rawReset = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashOpaqueToken(rawReset);
        const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
        await query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
           VALUES ($1, $2, $3)`,
          [userRes.rows[0].id, tokenHash, expiresAt.toISOString()]
        );
      }

      // Always respond identically to avoid email enumeration and never return reset tokens in HTTP responses.
      res.json({
        ok: true,
        message:
          'If an account exists for that email, a single-use 15-minute reset link will be dispatched once transactional email delivery is configured.',
      });
    } catch (err) {
      console.error('Password reset request error:', err);
      res.status(500).json({ error: 'Failed to process reset request.' });
    }
  }
);

authRouter.post(
  '/password-reset/confirm',
  authLimiter,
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
      await ensureSchema();
      const tokenHash = hashOpaqueToken(parsed.data.token);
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

        const newHash = hashPassword(parsed.data.newPassword);
        await client.query(
          'UPDATE users SET password_hash = $1, failed_login_attempts = 0, locked_until = NULL WHERE id = $2',
          [newHash, resetRow.user_id]
        );
        await client.query(
          'UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1',
          [resetRow.id]
        );
        await client.query(
          'UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL',
          [resetRow.user_id]
        );
        await client.query('COMMIT');
        res.json({ ok: true });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      console.error('Password reset confirm error:', err);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  }
);
