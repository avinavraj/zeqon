import { Router, type Request, type Response } from 'express';
import { validIdParam } from '../../lib/validationHelpers';
import { createWorkoutEntity, deleteWorkoutEntity } from './workouts.repo';
import { workoutSchema } from './workouts.schema';

export const workoutsRouter = Router();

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
