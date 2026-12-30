import { Router, type Request, type Response } from 'express';
import { validIdParam } from '../../lib/validationHelpers';
import { requireAuth } from '../../middleware/security';
import {
  createWorkoutEntity,
  createWorkoutTemplateEntity,
  deleteWorkoutEntity,
  deleteWorkoutTemplateEntity,
  listWorkoutTemplatesEntity,
  patchWorkoutEntity,
} from './workouts.repo';
import {
  workoutPatchSchema,
  workoutSchema,
  workoutTemplateSchema,
} from './workouts.schema';

export const workoutsRouter = Router();
workoutsRouter.use(requireAuth);

workoutsRouter.get('/templates', async (req: Request, res: Response) => {
  try {
    const templates = await listWorkoutTemplatesEntity(req.user!.id);
    res.json({ templates });
  } catch (err) {
    console.error('List workout templates error:', err);
    res.status(500).json({ error: 'Failed to load workout templates.' });
  }
});

workoutsRouter.post('/templates', async (req: Request, res: Response) => {
  const parsed = workoutTemplateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid template payload.',
    });
    return;
  }
  try {
    const result = await createWorkoutTemplateEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create workout template error:', err);
    res.status(500).json({ error: 'Failed to save workout template.' });
  }
});

workoutsRouter.delete('/templates/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid template identifier.' });
    return;
  }
  try {
    await deleteWorkoutTemplateEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete workout template error:', err);
    res.status(500).json({ error: 'Failed to delete workout template.' });
  }
});

workoutsRouter.post('/', async (req: Request, res: Response) => {
  const parsed = workoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid workout payload.' });
    return;
  }
  try {
    const result = await createWorkoutEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create workout error:', err);
    res.status(500).json({ error: 'Failed to log workout.' });
  }
});

workoutsRouter.patch('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid workout identifier.' });
    return;
  }
  const parsed = workoutPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid workout update.',
    });
    return;
  }
  try {
    const result = await patchWorkoutEntity(req.user!.id, id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, xpEarned: result.xpEarned });
  } catch (err) {
    console.error('Patch workout error:', err);
    res.status(500).json({ error: 'Failed to update workout.' });
  }
});

workoutsRouter.delete('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid workout identifier.' });
    return;
  }
  try {
    await deleteWorkoutEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete workout error:', err);
    res.status(500).json({ error: 'Failed to delete workout.' });
  }
});
