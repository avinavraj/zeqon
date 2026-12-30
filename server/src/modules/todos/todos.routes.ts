import { Router, type Request, type Response } from 'express';
import { reorderIdsSchema, validIdParam } from '../../lib/validationHelpers';
import { requireAuth } from '../../middleware/security';
import {
  carryForwardTodoEntities,
  clearCompletedTodoEntities,
  createTodoEntity,
  deleteTodoEntity,
  patchTodoEntity,
  reorderTodoEntities,
} from './todos.repo';
import {
  carryForwardTodosSchema,
  clearCompletedTodosSchema,
  todoPatchSchema,
  todoSchema,
} from './todos.schema';

export const todosRouter = Router();
todosRouter.use(requireAuth);

todosRouter.post('/', async (req: Request, res: Response) => {
  const parsed = todoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid todo payload.' });
    return;
  }
  try {
    const result = await createTodoEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create todo error:', err);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

todosRouter.post('/reorder', async (req: Request, res: Response) => {
  const parsed = reorderIdsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reorder list.' });
    return;
  }
  try {
    await reorderTodoEntities(req.user!.id, parsed.data.orderedIds);
    res.json({ ok: true });
  } catch (err) {
    console.error('Reorder todos error:', err);
    res.status(500).json({ error: 'Failed to reorder tasks.' });
  }
});

todosRouter.post('/carry-forward', async (req: Request, res: Response) => {
  const parsed = carryForwardTodosSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid date range.' });
    return;
  }
  try {
    const movedCount = await carryForwardTodoEntities(
      req.user!.id,
      parsed.data.fromDate,
      parsed.data.toDate
    );
    res.json({ ok: true, movedCount });
  } catch (err) {
    console.error('Carry forward todos error:', err);
    res.status(500).json({ error: 'Failed to carry forward tasks.' });
  }
});

todosRouter.post('/clear-completed', async (req: Request, res: Response) => {
  const parsed = clearCompletedTodosSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid clear parameters.' });
    return;
  }
  try {
    const deletedCount = await clearCompletedTodoEntities(req.user!.id, parsed.data);
    res.json({ ok: true, deletedCount });
  } catch (err) {
    console.error('Clear completed todos error:', err);
    res.status(500).json({ error: 'Failed to clear completed tasks.' });
  }
});

todosRouter.patch('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid task identifier.' });
    return;
  }
  const parsed = todoPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid todo update.' });
    return;
  }
  try {
    const result = await patchTodoEntity(req.user!.id, id, parsed.data);
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Patch todo error:', err);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

todosRouter.delete('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid task identifier.' });
    return;
  }
  try {
    await deleteTodoEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete todo error:', err);
    res.status(500).json({ error: 'Failed to delete task.' });
  }
});
