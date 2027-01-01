import { Router, type Request, type Response } from 'express';
import { workspaceSchema } from './workspace.schema';
import { logEvent } from '../../lib/logger';
import { validIdParam } from '../../lib/validationHelpers';
import { createRateLimiter, requireAuth } from '../../middleware/security';
import {
  createUserBackup,
  ensureFreshDailyBackup,
  getUserBackupById,
  listUserBackups,
  restoreUserBackup,
} from './backups.service';
import {
  clearUserWorkspace,
  loadWorkspace,
  resetUserProgressKeepHabits,
  saveWorkspace,
} from './workspace.service';
import { listWorkoutTemplatesEntity } from '../workouts/workouts.repo';

export const workspaceRouter = Router();

workspaceRouter.use(requireAuth);

const workspaceReadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  keyPrefix: 'workspace-read',
  keyBy: 'user',
});

const workspaceWriteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'workspace-write',
  keyBy: 'user',
});

const workspaceDestructiveLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'workspace-destructive',
  keyBy: 'user',
});

const backupCreateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: 'backup-create',
  keyBy: 'user',
});

const backupDownloadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  keyPrefix: 'backup-download',
  keyBy: 'user',
});

function logRouteError(event: string, req: Request, err: unknown) {
  logEvent('error', event, {
    requestId: req.requestId,
    message: err instanceof Error ? err.message : String(err),
  });
}

workspaceRouter.get('/', workspaceReadLimiter, async (req: Request, res: Response) => {
  try {
    const uid = req.user!.id;
    const data = await loadWorkspace(uid);
    if (!data.state.settings.displayName) {
      data.state.settings.displayName = req.user!.displayName;
    }
    if (!data.state.settings.handle) {
      data.state.settings.handle = req.user!.handle;
    }
    // Keep every active user backed up at least once every 24h (non-blocking, lock-guarded)
    void ensureFreshDailyBackup(uid).catch((err) => {
      logRouteError('auto_daily_backup_failed', req, err);
    });
    res.json(data);
  } catch (err) {
    logRouteError('load_workspace_failed', req, err);
    res.status(500).json({ error: 'Failed to load workspace.' });
  }
});

workspaceRouter.get(
  '/backups',
  workspaceReadLimiter,
  async (req: Request, res: Response) => {
    try {
      const backups = await listUserBackups(req.user!.id);
      res.json({ backups });
    } catch (err) {
      logRouteError('list_backups_failed', req, err);
      res.status(500).json({ error: 'Failed to load backup snapshots.' });
    }
  }
);

workspaceRouter.post(
  '/backups',
  backupCreateLimiter,
  async (req: Request, res: Response) => {
    try {
      const created = await createUserBackup(req.user!.id, 'manual', {
        skipIfEmpty: true,
      });
      if (!created) {
        res.status(400).json({ error: 'Nothing to back up yet.' });
        return;
      }
      res.status(201).json({ ok: true, backup: created.backup });
    } catch (err) {
      logRouteError('create_backup_failed', req, err);
      res.status(500).json({ error: 'Failed to create backup snapshot.' });
    }
  }
);

workspaceRouter.get(
  '/backups/:id',
  backupDownloadLimiter,
  async (req: Request, res: Response) => {
    const id = validIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid backup identifier.' });
      return;
    }
    try {
      const found = await getUserBackupById(req.user!.id, id);
      if (!found) {
        res.status(404).json({ error: 'Backup snapshot not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="zeqon-backup-${id}.json"`
      );
      res.json(found);
    } catch (err) {
      logRouteError('get_backup_failed', req, err);
      res.status(500).json({ error: 'Failed to download backup snapshot.' });
    }
  }
);

workspaceRouter.post(
  '/backups/:id/restore',
  workspaceDestructiveLimiter,
  async (req: Request, res: Response) => {
    const id = validIdParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid backup identifier.' });
      return;
    }
    try {
      const result = await restoreUserBackup(req.user!.id, id);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, restoredAt: result.restoredAt });
    } catch (err) {
      logRouteError('restore_backup_failed', req, err);
      res.status(500).json({ error: 'Failed to restore backup snapshot.' });
    }
  }
);

/**
 * @deprecated Full-state workspace overwrite endpoint has no active client callers.
 * Disabled by default (410 Gone) unless ENABLE_LEGACY_WORKSPACE_PUT === 'true'.
 * Use granular entity endpoints (/api/todos, /api/habits, /api/workouts, /api/goals, /api/benchmarks, /api/settings).
 */
workspaceRouter.put(
  '/',
  workspaceWriteLimiter,
  async (req: Request, res: Response) => {
    if (process.env.ENABLE_LEGACY_WORKSPACE_PUT !== 'true') {
      res.status(410).json({
        error:
          'Legacy full-workspace PUT is deprecated and disabled. Use granular entity endpoints instead.',
      });
      return;
    }

    const parsed = workspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid workspace payload.',
      });
      return;
    }

    try {
      const result = await saveWorkspace(
        req.user!.id,
        {
          displayName: req.user!.displayName,
          handle: req.user!.handle,
        },
        parsed.data.state
      );
      if (result.status !== 200) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, syncedAt: result.syncedAt });
    } catch (err) {
      logRouteError('save_workspace_failed', req, err);
      res.status(500).json({ error: 'Failed to sync workspace.' });
    }
  }
);

workspaceRouter.post(
  '/reset-progress',
  workspaceDestructiveLimiter,
  async (req: Request, res: Response) => {
    try {
      await createUserBackup(req.user!.id, 'pre-reset', { skipIfEmpty: true });
      await resetUserProgressKeepHabits(req.user!.id);
      res.json({ ok: true });
    } catch (err) {
      logRouteError('reset_progress_failed', req, err);
      res.status(500).json({ error: 'Failed to reset XP progress.' });
    }
  }
);

workspaceRouter.post(
  '/clear',
  workspaceDestructiveLimiter,
  async (req: Request, res: Response) => {
    try {
      await createUserBackup(req.user!.id, 'pre-clear', { skipIfEmpty: true });
      await clearUserWorkspace(req.user!.id);
      res.json({ ok: true });
    } catch (err) {
      logRouteError('clear_workspace_failed', req, err);
      res.status(500).json({ error: 'Failed to clear workspace data.' });
    }
  }
);

workspaceRouter.post(
  '/demo',
  workspaceDestructiveLimiter,
  async (req: Request, res: Response) => {
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.ENABLE_DEMO_SEED !== 'true'
    ) {
      res.status(403).json({
        error: 'Demo workspace seeding is disabled in production.',
      });
      return;
    }

    const parsed = workspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid demo workspace payload.',
      });
      return;
    }

    const rawConfirm = (req.body as { confirmOverwrite?: unknown } | undefined)
      ?.confirmOverwrite;
    const confirmOverwrite = rawConfirm === true;

    try {
      const [existing, existingTemplates] = await Promise.all([
        loadWorkspace(req.user!.id),
        listWorkoutTemplatesEntity(req.user!.id),
      ]);
      const hasData =
        existing.state.habits.length > 0 ||
        existing.state.workouts.length > 0 ||
        existingTemplates.length > 0 ||
        existing.state.goals.length > 0 ||
        existing.state.benchmarks.length > 0 ||
        existing.state.todos.length > 0 ||
        (existing.state.calibrations?.length ?? 0) > 0 ||
        (existing.state.focusSessions?.length ?? 0) > 0;

      if (!confirmOverwrite && hasData) {
        res.status(409).json({
          error: 'Workspace already contains data. Pass confirmOverwrite: true to replace it.',
        });
        return;
      }
      if (hasData) {
        await createUserBackup(req.user!.id, 'pre-demo', { skipIfEmpty: true });
      }
      const result = await saveWorkspace(
        req.user!.id,
        {
          displayName: req.user!.displayName,
          handle: req.user!.handle,
        },
        parsed.data.state,
        { clearExtraTables: true }
      );
      if (result.status !== 200) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, syncedAt: result.syncedAt });
    } catch (err) {
      logRouteError('load_demo_workspace_failed', req, err);
      res.status(500).json({ error: 'Failed to load demo workspace.' });
    }
  }
);
