import { logEvent } from '../../lib/logger';
import { Router, type Request, type Response } from 'express';
import {
  copyMonthSchema,
  reorderIdsSchema,
  validIdParam,
} from '../../lib/validationHelpers';
import {
  checkAllHabitsDateEntity,
  copyHabitsMonthEntity,
  createHabitEntity,
  deleteHabitEntity,
  logHabitTriggerEntity,
  logUrgeSurfEntity,
  patchHabitEntity,
  reorderHabitEntities,
  toggleHabitDateEntity,
} from './habits.repo';
import {
  habitCheckAllSchema,
  habitPatchSchema,
  habitSchema,
  habitToggleDateSchema,
  habitTriggerSchema,
  habitUrgeSurfSchema,
} from './habits.schema';

export const habitsRouter = Router();

habitsRouter.post('/', async (req: Request, res: Response) => {
  const parsed = habitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit payload.' });
    return;
  }
  try {
    const result = await createHabitEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    logEvent('error', 'create_habit_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to create habit.' });
  }
});

habitsRouter.post('/reorder', async (req: Request, res: Response) => {
  const parsed = reorderIdsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reorder list.' });
    return;
  }
  try {
    await reorderHabitEntities(req.user!.id, parsed.data.orderedIds);
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'reorder_habits_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to reorder habits.' });
  }
});

habitsRouter.post('/check-all', async (req: Request, res: Response) => {
  const parsed = habitCheckAllSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid dateKey is required.' });
    return;
  }
  try {
    const result = await checkAllHabitsDateEntity(
      req.user!.id,
      parsed.data.dateKey,
      parsed.data.monthKey
    );
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'check_all_habits_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to check all habits.' });
  }
});

habitsRouter.post('/copy-month', async (req: Request, res: Response) => {
  const parsed = copyMonthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid fromMonth and toMonth are required.' });
    return;
  }
  try {
    const result = await copyHabitsMonthEntity(
      req.user!.id,
      parsed.data.fromMonth,
      parsed.data.toMonth,
      parsed.data.items
    );
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, copiedCount: result.copiedCount });
  } catch (err) {
    logEvent('error', 'copy_habits_month_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to carry habits into new month.' });
  }
});

habitsRouter.post('/:id/toggle-date', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid habit identifier.' });
    return;
  }
  const parsed = habitToggleDateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid toggle payload.' });
    return;
  }
  try {
    const result = await toggleHabitDateEntity(
      req.user!.id,
      id,
      parsed.data.dateKey,
      parsed.data.mode,
      parsed.data.active
    );
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'toggle_habit_date_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to update habit log.' });
  }
});

habitsRouter.patch('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid habit identifier.' });
    return;
  }
  const parsed = habitPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit update.' });
    return;
  }
  try {
    const result = await patchHabitEntity(req.user!.id, id, parsed.data);
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'patch_habit_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to update habit.' });
  }
});

habitsRouter.post('/:id/trigger', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid habit identifier.' });
    return;
  }
  const parsed = habitTriggerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trigger payload.' });
    return;
  }
  try {
    const result = await logHabitTriggerEntity(req.user!.id, id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    logEvent('error', 'log_habit_trigger_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to log trigger.' });
  }
});

habitsRouter.post('/:id/urge-surf', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid habit identifier.' });
    return;
  }
  const parsed = habitUrgeSurfSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid urge surf payload.' });
    return;
  }
  try {
    const result = await logUrgeSurfEntity(req.user!.id, id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id, xpEarned: result.xpEarned });
  } catch (err) {
    logEvent('error', 'log_urge_surf_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to log urge surf.' });
  }
});

habitsRouter.delete('/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid habit identifier.' });
    return;
  }
  try {
    await deleteHabitEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'delete_habit_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to delete habit.' });
  }
});
