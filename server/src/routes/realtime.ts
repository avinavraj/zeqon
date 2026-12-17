import { Router, type Request, type Response } from 'express';
import { ensureSchema } from '../lib/db';
import {
  isRealtimeConfigured,
  sealUserHabitsQuery,
  sealUserNudgesQuery,
} from '../lib/realtime';
import { requireAuth } from '../middleware/security';

export const realtimeRouter = Router();

realtimeRouter.use(requireAuth);

realtimeRouter.post('/nudges/live', async (req: Request, res: Response) => {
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
      realtimeUrl: process.env.NEON_REALTIME_URL,
      sealed,
    });
  } catch (err) {
    console.error('Realtime seal nudges error:', err);
    res.status(500).json({ error: 'Failed to seal nudges live query.' });
  }
});

realtimeRouter.post('/habits/live', async (req: Request, res: Response) => {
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
      realtimeUrl: process.env.NEON_REALTIME_URL,
      sealed,
    });
  } catch (err) {
    console.error('Realtime seal habits error:', err);
    res.status(500).json({ error: 'Failed to seal habits live query.' });
  }
});
