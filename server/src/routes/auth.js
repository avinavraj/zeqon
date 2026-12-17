import crypto from 'node:crypto';
import { Router } from 'express';
import { hashPassword, signToken, verifyPassword } from '../lib/auth.js';
import { ensureSchema, getPool, isDbConfigured, query } from '../lib/db.js';
import { getFilesClient, isStorageConfigured } from '../lib/storage.js';
import { requireAuth } from '../middleware/requireAuth.js';

async function resolveAvatarUrl(avatarKey) {
  if (!avatarKey || !isStorageConfigured()) return null;
  try {
    return await getFilesClient().url(avatarKey, { expiresIn: 3600 });
  } catch {
    return null;
  }
}

export const authRouter = Router();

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
    label: 'Business & Career',
    shortLabel: 'BIZ',
    color: '#f99820',
    description: 'Revenue craft, leverage, leadership & career velocity.',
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

function makeInviteCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function normalizeHandle(raw, fallbackName) {
  const base = (raw || fallbackName || 'user')
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._-]/g, '');
  return `@${base || 'user'}`;
}

async function getUserSquad(userId) {
  const res = await query(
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

authRouter.post('/signup', async (req, res) => {
  if (!isDbConfigured()) {
    return res.status(503).json({
      error: 'Neon DATABASE_URL is not configured in server/.env.',
    });
  }

  const { email, password, displayName, handle, inviteCode, squadName } =
    req.body || {};

  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(displayName || '').trim();
  const cleanPass = String(password || '');

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid email.' });
  }
  if (cleanPass.length < 6) {
    return res
      .status(400)
      .json({ error: 'Password must be at least 6 characters.' });
  }
  if (!cleanName) {
    return res.status(400).json({ error: 'Display name is required.' });
  }

  const cleanHandle = normalizeHandle(handle, cleanName);

  try {
    await ensureSchema();
    const client = await getPool().connect();

    try {
      await client.query('BEGIN');

      const existing = await client.query(
        'SELECT id FROM users WHERE email = $1 OR handle = $2',
        [cleanEmail, cleanHandle]
      );
      if (existing.rows.length > 0) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          error: 'An account with that email or handle already exists.',
        });
      }

      const pwHash = hashPassword(cleanPass);
      const userInsert = await client.query(
        `INSERT INTO users (email, password_hash, display_name, handle)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, display_name, handle`,
        [cleanEmail, pwHash, cleanName, cleanHandle]
      );
      const user = userInsert.rows[0];

      await client.query(
        `INSERT INTO user_settings (user_id, pillar_configs)
         VALUES ($1, $2::jsonb)`,
        [user.id, JSON.stringify(DEFAULT_PILLAR_CONFIGS)]
      );

      let squad;
      const cleanCode = String(inviteCode || '').trim().toUpperCase();
      if (cleanCode) {
        const sqRes = await client.query(
          'SELECT id, name, invite_code FROM squads WHERE invite_code = $1',
          [cleanCode]
        );
        if (sqRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return res
            .status(404)
            .json({ error: `Squad invite code "${cleanCode}" not found.` });
        }
        const countRes = await client.query(
          'SELECT COUNT(*)::int AS cnt FROM squad_members WHERE squad_id = $1',
          [sqRes.rows[0].id]
        );
        if (countRes.rows[0].cnt >= 4) {
          await client.query('ROLLBACK');
          return res
            .status(409)
            .json({ error: 'That squad already has 4 members.' });
        }
        squad = sqRes.rows[0];
      } else {
        const newCode = makeInviteCode();
        const sqInsert = await client.query(
          `INSERT INTO squads (name, invite_code, created_by)
           VALUES ($1, $2, $3)
           RETURNING id, name, invite_code`,
          [String(squadName || 'Inner Circle 4').trim() || 'Inner Circle 4', newCode, user.id]
        );
        squad = sqInsert.rows[0];
      }

      await client.query(
        'INSERT INTO squad_members (squad_id, user_id) VALUES ($1, $2)',
        [squad.id, user.id]
      );

      await client.query('COMMIT');

      const token = signToken({
        sub: user.id,
        email: user.email,
        displayName: user.display_name,
        handle: user.handle,
      });

      return res.status(201).json({
        token,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.display_name,
          handle: user.handle,
        },
        squad: {
          id: squad.id,
          name: squad.name,
          inviteCode: squad.invite_code,
        },
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
});

authRouter.post('/login', async (req, res) => {
  if (!isDbConfigured()) {
    return res.status(503).json({
      error: 'Neon DATABASE_URL is not configured in server/.env.',
    });
  }

  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (!cleanEmail || !cleanPass) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const resUser = await query(
      'SELECT id, email, password_hash, display_name, handle, avatar_key FROM users WHERE email = $1',
      [cleanEmail]
    );
    const user = resUser.rows[0];

    if (!user || !verifyPassword(cleanPass, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const [squad, avatarUrl] = await Promise.all([
      getUserSquad(user.id),
      resolveAvatarUrl(user.avatar_key),
    ]);
    const token = signToken({
      sub: user.id,
      email: user.email,
      displayName: user.display_name,
      handle: user.handle,
    });

    return res.json({
      token,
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
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const resUser = await query(
      'SELECT id, email, display_name, handle, avatar_key FROM users WHERE id = $1',
      [req.user.id]
    );
    const user = resUser.rows[0];
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const [squad, avatarUrl] = await Promise.all([
      getUserSquad(user.id),
      resolveAvatarUrl(user.avatar_key),
    ]);
    return res.json({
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
    return res.status(500).json({ error: 'Failed to verify session' });
  }
});
