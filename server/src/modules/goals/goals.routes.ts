import { Router, type Request, type Response } from 'express';
import { validIdParam } from '../../lib/validationHelpers';
import { requireAuth } from '../../middleware/security';
import { createGoalEntity, deleteGoalEntity, patchGoalEntity } from './goals.repo';
import { goalPatchSchema, goalSchema } from './goals.schema';

export const goalsRouter = Router();
goalsRouter.use(requireAuth);

goalsRouter.post('/', async (req: Request, res: Response) => {
  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goal payload.' });
    return;
  }
  try {
    const result = await createGoalEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create goal error:', err);
    res.status(500).json({ error: 'Failed to create goal.' });
  }
});

goalsRouter.patch('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid goal identifier.' });
    return;
  }
  const parsed = goalPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goal update.' });
    return;
  }
  try {
    const result = await patchGoalEntity(req.user!.id, id, parsed.data);
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Patch goal error:', err);
    res.status(500).json({ error: 'Failed to update goal.' });
  }
});

goalsRouter.delete('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid goal identifier.' });
    return;
  }
  try {
    await deleteGoalEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete goal error:', err);
    res.status(500).json({ error: 'Failed to delete goal.' });
  }
});
