import { Router, type Request, type Response } from 'express';
import { workspaceSchema } from './workspace.schema';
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
    // Keep every active user backed up at least once every 24h (non-blocking)
    void ensureFreshDailyBackup(uid).catch(() => {});
    res.json(data);
  } catch (err) {
    console.error('Load workspace error:', err);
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
      console.error('List backups error:', err);
      res.status(500).json({ error: 'Failed to load backup snapshots.' });
    }
  }
);

workspaceRouter.post(
  '/backups',
  workspaceWriteLimiter,
  async (req: Request, res: Response) => {
    try {
      const created = await createUserBackup(req.user!.id, 'manual');
      if (!created) {
        res.status(400).json({ error: 'Nothing to back up yet.' });
        return;
      }
      res.status(201).json({ ok: true, backup: created.backup });
    } catch (err) {
      console.error('Create backup error:', err);
      res.status(500).json({ error: 'Failed to create backup snapshot.' });
    }
  }
);

workspaceRouter.get(
  '/backups/:id',
  workspaceReadLimiter,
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
      res.json(found);
    } catch (err) {
      console.error('Get backup error:', err);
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
      console.error('Restore backup error:', err);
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
      console.error('Save workspace error:', err);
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
      console.error('Reset progress error:', err);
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
      console.error('Clear workspace error:', err);
      res.status(500).json({ error: 'Failed to clear workspace data.' });
    }
  }
);

workspaceRouter.post(
  '/demo',
  workspaceDestructiveLimiter,
  async (req: Request, res: Response) => {
    const parsed = workspaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid demo workspace payload.',
      });
      return;
    }

    const confirmOverwrite = Boolean(
      (req.body as { confirmOverwrite?: unknown } | undefined)?.confirmOverwrite
    );

    try {
      if (!confirmOverwrite) {
        const existing = await loadWorkspace(req.user!.id);
        const hasData =
          existing.state.habits.length > 0 ||
          existing.state.workouts.length > 0 ||
          existing.state.goals.length > 0 ||
          existing.state.todos.length > 0;
        if (hasData) {
          res.status(409).json({
            error: 'Workspace already contains data. Pass confirmOverwrite: true to replace it.',
          });
          return;
        }
      } else {
        await createUserBackup(req.user!.id, 'pre-demo', { skipIfEmpty: true });
      }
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
      console.error('Load demo workspace error:', err);
      res.status(500).json({ error: 'Failed to load demo workspace.' });
    }
  }
);
