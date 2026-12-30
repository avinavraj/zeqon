import { Router, type Request, type Response } from 'express';
import { copyMonthSchema, validIdParam } from '../../lib/validationHelpers';
import { requireAuth } from '../../middleware/security';
import {
  copyBenchmarksMonthEntity,
  createBenchmarkEntity,
  deleteBenchmarkEntity,
  patchBenchmarkEntity,
} from './benchmarks.repo';
import { benchmarkPatchSchema, benchmarkSchema } from './benchmarks.schema';

export const benchmarksRouter = Router();
benchmarksRouter.use(requireAuth);

benchmarksRouter.post('/', async (req: Request, res: Response) => {
  const parsed = benchmarkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid benchmark payload.' });
    return;
  }
  try {
    const result = await createBenchmarkEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(result.status).json({ ok: true, id: parsed.data.id });
  } catch (err) {
    console.error('Create benchmark error:', err);
    res.status(500).json({ error: 'Failed to create benchmark.' });
  }
});

benchmarksRouter.post('/copy-month', async (req: Request, res: Response) => {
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

benchmarksRouter.patch('/:id', async (req: Request, res: Response) => {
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

benchmarksRouter.delete('/:id', async (req: Request, res: Response) => {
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
