import { logEvent } from '../../lib/logger';
import { Router, type Request, type Response } from 'express';
import { ensureSchema } from '../../lib/db';
import {
  isRealtimeConfigured,
  sealUserHabitsQuery,
  sealUserNudgesQuery,
} from '../../lib/realtime';
import { createRateLimiter, requireAuth } from '../../middleware/security';

export const realtimeRouter = Router();

realtimeRouter.use(requireAuth);

const realtimeLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyPrefix: 'realtime-seal',
  keyBy: 'user',
});

realtimeRouter.post('/nudges/live', realtimeLimiter, async (req: Request, res: Response) => {
  if (!isRealtimeConfigured()) {
    res.status(503).json({
      error: 'Neon Realtime is not configured on this branch.',
    });
    return;
  }
  try {
    await ensureSchema();
    const sealed = await sealUserNudgesQuery(req.user!.id);
    res.json({
      realtimeUrl: process.env.NEON_REALTIME_URL?.trim(),
      sealed,
    });
  } catch (err) {
    logEvent('error', 'realtime_seal_nudges_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to seal nudges live query.' });
  }
});

realtimeRouter.post('/habits/live', realtimeLimiter, async (req: Request, res: Response) => {
  if (!isRealtimeConfigured()) {
    res.status(503).json({
      error: 'Neon Realtime is not configured on this branch.',
    });
    return;
  }
  try {
    await ensureSchema();
    const sealed = await sealUserHabitsQuery(req.user!.id);
    res.json({
      realtimeUrl: process.env.NEON_REALTIME_URL?.trim(),
      sealed,
    });
  } catch (err) {
    logEvent('error', 'realtime_seal_habits_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to seal habits live query.' });
  }
});
