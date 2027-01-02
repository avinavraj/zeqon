import { logEvent } from '../../lib/logger';
import { Router, type Request, type Response } from 'express';
import { validIdParam } from '../../lib/validationHelpers';
import { deletePillarEntity, patchSettingsEntity } from './settings.repo';
import { deletePillarSchema, settingsPatchSchema } from './settings.schema';

export const settingsRouter = Router();
export const pillarsRouter = Router();

settingsRouter.patch('/', async (req: Request, res: Response) => {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings update.' });
    return;
  }
  try {
    await patchSettingsEntity(req.user!.id, parsed.data);
    res.json({ ok: true });
  } catch (err) {
    const status = (err as { statusCode?: number } | null)?.statusCode;
    const code = (err as { code?: string } | null)?.code;
    if (status === 400 || status === 409) {
      res.status(status).json({ error: (err as Error).message });
      return;
    }
    if (code === '23505') {
      res.status(409).json({ error: 'Handle is already in use.' });
      return;
    }
    logEvent('error', 'patch_settings_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

pillarsRouter.delete('/:id', async (req: Request, res: Response) => {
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
    const status = (err as { statusCode?: number } | null)?.statusCode;
    if (status === 400) {
      res.status(400).json({ error: (err as Error).message });
      return;
    }
    logEvent('error', 'delete_pillar_error', { requestId: req.requestId, name: err instanceof Error ? err.name : 'Error', code: (err as { code?: string })?.code, message: err instanceof Error ? err.message : String(err) });
    res.status(500).json({ error: 'Failed to remove pillar.' });
  }
});
