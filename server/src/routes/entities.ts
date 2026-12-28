import { Router, type Request, type Response } from 'express';
import {
  benchmarkPatchSchema,
  benchmarkSchema,
  carryForwardTodosSchema,
  clearCompletedTodosSchema,
  copyMonthSchema,
  deletePillarSchema,
  goalPatchSchema,
  goalSchema,
  habitCheckAllSchema,
  habitPatchSchema,
  habitSchema,
  habitToggleDateSchema,
  reorderIdsSchema,
  SAFE_ID_REGEX,
  settingsPatchSchema,
  todoPatchSchema,
  todoSchema,
  workoutSchema,
} from '../lib/validation';
import { createRateLimiter, requireAuth } from '../middleware/security';
import {
  carryForwardTodoEntities,
  checkAllHabitsDateEntity,
  clearCompletedTodoEntities,
  copyBenchmarksMonthEntity,
  copyHabitsMonthEntity,
  createBenchmarkEntity,
  createGoalEntity,
  createHabitEntity,
  createTodoEntity,
  createWorkoutEntity,
  deleteBenchmarkEntity,
  deleteGoalEntity,
  deleteHabitEntity,
  deletePillarEntity,
  deleteTodoEntity,
  deleteWorkoutEntity,
  patchBenchmarkEntity,
  patchGoalEntity,
  patchHabitEntity,
  patchSettingsEntity,
  patchTodoEntity,
  reorderHabitEntities,
  reorderTodoEntities,
  toggleHabitDateEntity,
} from '../services/entityService';

export const entitiesRouter = Router();

entitiesRouter.use(requireAuth);

const entityWriteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyPrefix: 'entity-write',
});

entitiesRouter.use(entityWriteLimiter);

function validIdParam(raw: unknown): string | null {
  const s = String(raw || '');
  return SAFE_ID_REGEX.test(s) ? s : null;
}

// ---------- Todos ----------

entitiesRouter.post('/todos', async (req: Request, res: Response) => {
  const parsed = todoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid todo payload.' });
    return;
  }
  try {
    const result = await createTodoEntity(req.user!.id, parsed.data);
    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create todo error:', err);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

entitiesRouter.post('/todos/reorder', async (req: Request, res: Response) => {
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

entitiesRouter.post('/todos/carry-forward', async (req: Request, res: Response) => {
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

entitiesRouter.post('/todos/clear-completed', async (req: Request, res: Response) => {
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

entitiesRouter.patch('/todos/:id', async (req: Request, res: Response) => {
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

entitiesRouter.delete('/todos/:id', async (req: Request, res: Response) => {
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

// ---------- Habits ----------

entitiesRouter.post('/habits', async (req: Request, res: Response) => {
  const parsed = habitSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid habit payload.' });
    return;
  }
  try {
    const result = await createHabitEntity(req.user!.id, parsed.data);
    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create habit error:', err);
    res.status(500).json({ error: 'Failed to create habit.' });
  }
});

entitiesRouter.post('/habits/reorder', async (req: Request, res: Response) => {
  const parsed = reorderIdsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reorder list.' });
    return;
  }
  try {
    await reorderHabitEntities(req.user!.id, parsed.data.orderedIds);
    res.json({ ok: true });
  } catch (err) {
    console.error('Reorder habits error:', err);
    res.status(500).json({ error: 'Failed to reorder habits.' });
  }
});

entitiesRouter.post('/habits/check-all', async (req: Request, res: Response) => {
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
    console.error('Check all habits error:', err);
    res.status(500).json({ error: 'Failed to check all habits.' });
  }
});

entitiesRouter.post('/habits/copy-month', async (req: Request, res: Response) => {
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
    console.error('Copy habits month error:', err);
    res.status(500).json({ error: 'Failed to carry habits into new month.' });
  }
});

entitiesRouter.post('/habits/:id/toggle-date', async (req: Request, res: Response) => {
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
    console.error('Toggle habit date error:', err);
    res.status(500).json({ error: 'Failed to update habit log.' });
  }
});

entitiesRouter.patch('/habits/:id', async (req: Request, res: Response) => {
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
    console.error('Patch habit error:', err);
    res.status(500).json({ error: 'Failed to update habit.' });
  }
});

entitiesRouter.delete('/habits/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid habit identifier.' });
    return;
  }
  try {
    await deleteHabitEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete habit error:', err);
    res.status(500).json({ error: 'Failed to delete habit.' });
  }
});

// ---------- Workouts ----------

entitiesRouter.post('/workouts', async (req: Request, res: Response) => {
  const parsed = workoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid workout payload.' });
    return;
  }
  try {
    const result = await createWorkoutEntity(req.user!.id, parsed.data);
    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create workout error:', err);
    res.status(500).json({ error: 'Failed to log workout.' });
  }
});

entitiesRouter.delete('/workouts/:id', async (req: Request, res: Response) => {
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

// ---------- Goals ----------

entitiesRouter.post('/goals', async (req: Request, res: Response) => {
  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid goal payload.' });
    return;
  }
  try {
    const result = await createGoalEntity(req.user!.id, parsed.data);
    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create goal error:', err);
    res.status(500).json({ error: 'Failed to create goal.' });
  }
});

entitiesRouter.patch('/goals/:id', async (req: Request, res: Response) => {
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

entitiesRouter.delete('/goals/:id', async (req: Request, res: Response) => {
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

// ---------- Benchmarks ----------

entitiesRouter.post('/benchmarks', async (req: Request, res: Response) => {
  const parsed = benchmarkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid benchmark payload.' });
    return;
  }
  try {
    const result = await createBenchmarkEntity(req.user!.id, parsed.data);
    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create benchmark error:', err);
    res.status(500).json({ error: 'Failed to create benchmark.' });
  }
});

entitiesRouter.post('/benchmarks/copy-month', async (req: Request, res: Response) => {
  const parsed = copyMonthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid fromMonth and toMonth are required.' });
    return;
  }
  try {
    const result = await copyBenchmarksMonthEntity(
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
    console.error('Copy benchmarks month error:', err);
    res.status(500).json({ error: 'Failed to carry targets into new month.' });
  }
});

entitiesRouter.patch('/benchmarks/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid benchmark identifier.' });
    return;
  }
  const parsed = benchmarkPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid benchmark update.' });
    return;
  }
  try {
    const result = await patchBenchmarkEntity(req.user!.id, id, parsed.data);
    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Patch benchmark error:', err);
    res.status(500).json({ error: 'Failed to update benchmark.' });
  }
});

entitiesRouter.delete('/benchmarks/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid benchmark identifier.' });
    return;
  }
  try {
    await deleteBenchmarkEntity(req.user!.id, id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete benchmark error:', err);
    res.status(500).json({ error: 'Failed to delete benchmark.' });
  }
});

// ---------- Settings ----------

entitiesRouter.patch('/settings', async (req: Request, res: Response) => {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings update.' });
    return;
  }
  try {
    await patchSettingsEntity(req.user!.id, parsed.data);
    res.json({ ok: true });
  } catch (err) {
    console.error('Patch settings error:', err);
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

entitiesRouter.delete('/pillars/:id', async (req: Request, res: Response) => {
  const id = validIdParam(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid pillar identifier.' });
    return;
  }
  const parsed = deletePillarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pillar removal payload.' });
    return;
  }
  try {
    await deletePillarEntity(req.user!.id, id, parsed.data);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete pillar error:', err);
    res.status(500).json({ error: 'Failed to remove pillar.' });
  }
});
