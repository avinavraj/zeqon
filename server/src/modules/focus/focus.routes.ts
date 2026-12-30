import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../../middleware/security';
import {
  createFocusSessionEntity,
  listFocusSessionsEntity,
} from './focus.repo';
import { focusCreateSchema } from './focus.schema';

export const focusRouter = Router();
focusRouter.use(requireAuth);

focusRouter.get('/', async (req: Request, res: Response) => {
  try {
    const sessions = await listFocusSessionsEntity(req.user!.id);
    res.json({ sessions });
  } catch (err) {
    console.error('List focus sessions error:', err);
    res.status(500).json({ error: 'Failed to load focus sessions.' });
  }
});

focusRouter.post('/', async (req: Request, res: Response) => {
  const parsed = focusCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid focus session payload.',
    });
    return;
  }
  try {
    const result = await createFocusSessionEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({
      ok: true,
      id: parsed.data.id,
      xpEarned: result.xpEarned,
    });
  } catch (err) {
    console.error('Create focus session error:', err);
    res.status(500).json({ error: 'Failed to record focus session.' });
  }
});
