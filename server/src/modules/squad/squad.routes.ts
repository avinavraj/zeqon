import { logEvent } from '../../lib/logger';
import { Router, type Request, type Response } from 'express';
import { ensureSchema, query } from '../../lib/db';
import {
  createQuestSchema,
  createSquadSchema,
  joinSquadSchema,
  nudgeSchema,
} from './squad.schema';
import { validIdParam } from '../../lib/validationHelpers';
import { createRateLimiter, requireAuth } from '../../middleware/security';
import {
  buildSquadFriends,
  createNewSquad,
  createSquadQuest,
  deleteSquadQuest,
  joinSquadByInvite,
  leaveCurrentSquad,
  listSquadQuestsAndActivity,
  rotateSquadInviteCode,
} from './squad.service';

export const squadRouter = Router();

squadRouter.use(requireAuth);

const squadReadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  keyPrefix: 'squad-read',
  keyBy: 'user',
});

const squadMutationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'squad-mutate',
  keyBy: 'user',
});

const squadJoinUserLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyPrefix: 'squad-join-user',
  keyBy: 'user',
});

const squadJoinIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyPrefix: 'squad-join-ip',
  keyBy: 'ip',
});

const nudgeLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 20,
  keyPrefix: 'squad-nudge',
  keyBy: 'user',
});

const nudgeIpLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 60,
  keyPrefix: 'squad-nudge-ip',
  keyBy: 'ip',
});

squadRouter.get('/', squadReadLimiter, async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const squadData = await buildSquadFriends(req.user!.id);
    res.json(squadData);
  } catch (err) {
    logEvent('error', 'load_squad_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to load squad standings.' });
  }
});

squadRouter.post(
  '/join',
  squadJoinIpLimiter,
  squadJoinUserLimiter,
  async (req: Request, res: Response) => {
    const parsed = joinSquadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invite code is required.',
      });
      return;
    }

    try {
      const result = await joinSquadByInvite(
        req.user!.id,
        parsed.data.inviteCode
      );
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(result.status).json(result.data);
    } catch (err) {
      logEvent('error', 'join_squad_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to join squad.' });
    }
  }
);

squadRouter.post(
  '/create',
  squadMutationLimiter,
  async (req: Request, res: Response) => {
    const parsed = createSquadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ||
          'Squad name must be 2-50 characters.',
      });
      return;
    }

    try {
      const result = await createNewSquad(req.user!.id, parsed.data.name);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(result.status).json(result.data);
    } catch (err) {
      logEvent('error', 'create_squad_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to create squad.' });
    }
  }
);

squadRouter.post(
  '/leave',
  squadMutationLimiter,
  async (req: Request, res: Response) => {
    try {
      const squadData = await leaveCurrentSquad(req.user!.id);
      res.json(squadData);
    } catch (err) {
      logEvent('error', 'leave_squad_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to leave squad.' });
    }
  }
);

squadRouter.post(
  '/rotate-invite',
  squadMutationLimiter,
  async (req: Request, res: Response) => {
    try {
      const result = await rotateSquadInviteCode(req.user!.id);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(result.status).json(result.data);
    } catch (err) {
      logEvent('error', 'rotate_squad_invite_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to rotate invite code.' });
    }
  }
);

squadRouter.get(
  '/quests',
  squadReadLimiter,
  async (req: Request, res: Response) => {
    try {
      await ensureSchema();
      const data = await listSquadQuestsAndActivity(req.user!.id);
      res.json(data);
    } catch (err) {
      logEvent('error', 'list_squad_quests_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to load squad quests.' });
    }
  }
);

squadRouter.get(
  '/activity',
  squadReadLimiter,
  async (req: Request, res: Response) => {
    try {
      await ensureSchema();
      const data = await listSquadQuestsAndActivity(req.user!.id);
      res.json({ activity: data.activity });
    } catch (err) {
      logEvent('error', 'list_squad_activity_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to load squad activity.' });
    }
  }
);

squadRouter.post(
  '/quests',
  squadMutationLimiter,
  async (req: Request, res: Response) => {
    const parsed = createQuestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid quest payload.',
      });
      return;
    }
    try {
      await ensureSchema();
      const result = await createSquadQuest(req.user!.id, parsed.data);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(result.status).json(result.data);
    } catch (err) {
      logEvent('error', 'create_squad_quest_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to create squad quest.' });
    }
  }
);

squadRouter.delete(
  '/quests/:id',
  squadMutationLimiter,
  async (req: Request, res: Response) => {
    const id = validIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid quest identifier.' });
      return;
    }
    try {
      const result = await deleteSquadQuest(req.user!.id, id);
      if (result.status !== 200) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      logEvent('error', 'delete_squad_quest_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to delete squad quest.' });
    }
  }
);

squadRouter.post(
  '/nudge',
  nudgeIpLimiter,
  nudgeLimiter,
  async (req: Request, res: Response) => {
    const uid = req.user!.id;
    const parsed = nudgeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recipient user ID.' });
      return;
    }

    const { toUserId } = parsed.data;
    if (toUserId === uid) {
      res.status(400).json({ error: 'Cannot nudge yourself.' });
      return;
    }

    try {
      const sharedRes = await query<{ shared: boolean }>(
        `SELECT EXISTS (
           SELECT 1
           FROM squad_members a
           JOIN squad_members b ON a.squad_id = b.squad_id
           WHERE a.user_id = $1 AND b.user_id = $2
         ) AS shared`,
        [uid, toUserId]
      );
      if (!sharedRes.rows[0]?.shared) {
        res.status(403).json({
          error: 'You can only nudge users in your active squad.',
        });
        return;
      }

      const prefRes = await query<{ nudge_notifications: boolean }>(
        'SELECT nudge_notifications FROM user_settings WHERE user_id = $1 LIMIT 1',
        [toUserId]
      );
      if (prefRes.rows[0] && prefRes.rows[0].nudge_notifications === false) {
        res.status(403).json({
          error: 'This teammate has nudge notifications disabled.',
        });
        return;
      }

      // Atomic cooldown check + insert under per-pair advisory lock inside a single statement
      const result = await query<{ id: string; txid: string }>(
        `INSERT INTO squad_nudges (from_user_id, to_user_id)
         SELECT $1, $2
         WHERE pg_try_advisory_xact_lock(hashtextextended('nudge:' || $1::text || ':' || $2::text, 0))
           AND NOT EXISTS (
             SELECT 1 FROM squad_nudges
             WHERE from_user_id = $1
               AND to_user_id = $2
               AND created_at > NOW() - INTERVAL '1 minute'
           )
         RETURNING id, pg_current_xact_id()::text AS txid`,
        [uid, toUserId]
      );
      if ((result.rowCount ?? 0) === 0) {
        res.status(429).json({
          error: 'Please wait a moment before nudging this teammate again.',
        });
        return;
      }
      res.json({
        ok: true,
        id: result.rows[0]?.id,
        txid: result.rows[0]?.txid,
      });
    } catch (err) {
      logEvent('error', 'squad_nudge_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
      res.status(500).json({ error: 'Failed to send squad nudge.' });
    }
  }
);
