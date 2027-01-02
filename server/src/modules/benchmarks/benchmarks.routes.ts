import { logEvent } from '../../lib/logger';
import { Router, type Request, type Response } from 'express';
import { copyMonthSchema, validIdParam } from '../../lib/validationHelpers';
import {
  copyBenchmarksMonthEntity,
  createBenchmarkEntity,
  deleteBenchmarkEntity,
  patchBenchmarkEntity,
} from './benchmarks.repo';
import { benchmarkPatchSchema, benchmarkSchema } from './benchmarks.schema';

export const benchmarksRouter = Router();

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
    logEvent('error', 'create_benchmark_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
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
    logEvent('error', 'copy_benchmarks_month_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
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
    logEvent('error', 'patch_benchmark_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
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
    logEvent('error', 'delete_benchmark_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to delete benchmark.' });
  }
});
