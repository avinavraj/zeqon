import { logEvent } from '../../lib/logger';
import { Router, type Request, type Response } from 'express';
import {
  listCalibrationsEntity,
  upsertCalibrationEntity,
} from './calibration.repo';
import { calibrationUpsertSchema } from './calibration.schema';

export const calibrationRouter = Router();

calibrationRouter.get('/', async (req: Request, res: Response) => {
  try {
    const items = await listCalibrationsEntity(req.user!.id);
    res.json({ calibrations: items });
  } catch (err) {
    logEvent('error', 'list_calibrations_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to load calibrations.' });
  }
});

calibrationRouter.put('/', async (req: Request, res: Response) => {
  const parsed = calibrationUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid calibration payload.',
    });
    return;
  }
  try {
    const result = await upsertCalibrationEntity(req.user!.id, parsed.data);
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, calibration: result.calibration });
  } catch (err) {
    logEvent('error', 'upsert_calibration_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to save calibration.' });
  }
});
