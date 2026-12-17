import { Router } from 'express';
import { ensureSchema } from '../lib/db.js';
import {
  getRealtime,
  isRealtimeConfigured,
  userHabitsQuery,
  userNudgesQuery,
} from '../lib/realtime.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const realtimeRouter = Router();

realtimeRouter.use(requireAuth);

realtimeRouter.post('/nudges/live', async (req, res) => {
  if (!isRealtimeConfigured()) {
    return res.status(503).json({
      error: 'Neon Realtime is not configured on this branch.',
    });
  }
  try {
    await ensureSchema();
    const realtime = getRealtime();
    const sealed = await realtime.seal({
      query: userNudgesQuery(req.user.id),
    });
    return res.json({
      realtimeUrl: process.env.NEON_REALTIME_URL,
      sealed,
    });
  } catch (err) {
    console.error('Realtime seal nudges error:', err);
    return res.status(500).json({ error: 'Failed to seal nudges live query.' });
  }
});

realtimeRouter.post('/habits/live', async (req, res) => {
  if (!isRealtimeConfigured()) {
    return res.status(503).json({
      error: 'Neon Realtime is not configured on this branch.',
    });
  }
  try {
    await ensureSchema();
    const realtime = getRealtime();
    const sealed = await realtime.seal({
      query: userHabitsQuery(req.user.id),
    });
    return res.json({
      realtimeUrl: process.env.NEON_REALTIME_URL,
      sealed,
    });
  } catch (err) {
    console.error('Realtime seal habits error:', err);
    return res.status(500).json({ error: 'Failed to seal habits live query.' });
  }
});
