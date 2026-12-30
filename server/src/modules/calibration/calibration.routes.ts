import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../../middleware/security';
import {
  listCalibrationsEntity,
  upsertCalibrationEntity,
} from './calibration.repo';
import { calibrationUpsertSchema } from './calibration.schema';

export const calibrationRouter = Router();
calibrationRouter.use(requireAuth);

calibrationRouter.get('/', async (req: Request, res: Response) => {
  try {
    const items = await listCalibrationsEntity(req.user!.id);
    res.json({ calibrations: items });
  } catch (err) {
    console.error('List calibrations error:', err);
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
    const calibration = await upsertCalibrationEntity(req.user!.id, parsed.data);
    res.json({ ok: true, calibration });
  } catch (err) {
    console.error('Upsert calibration error:', err);
    res.status(500).json({ error: 'Failed to save calibration.' });
  }
});
