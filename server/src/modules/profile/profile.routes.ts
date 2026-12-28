import { Router, type Request, type Response } from 'express';
import { logEvent } from '../../lib/logger';
import { createRateLimiter, requireAuth } from '../../middleware/security';
import { getPublicProfileByHandle } from './profile.service';

export const profileRouter = Router();

const HANDLE_PARAM_REGEX = /^@?[a-zA-Z0-9._-]{1,36}$/;

const profileReadLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  keyPrefix: 'profile-read',
  keyBy: 'user',
});

profileRouter.get(
  '/:handle',
  requireAuth,
  profileReadLimiter,
  async (req: Request, res: Response) => {
    const raw = String(req.params.handle || '').trim();
    if (!HANDLE_PARAM_REGEX.test(raw)) {
      res.status(400).json({ error: 'Invalid handle format.' });
      return;
    }

    try {
      const profile = await getPublicProfileByHandle(raw, req.user!.id);
      if (!profile) {
        res.status(404).json({ error: 'User profile not found.' });
        return;
      }
      res.json(profile);
    } catch (err) {
      logEvent('error', 'public_profile_error', {
        requestId: req.requestId,
        message: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Failed to load profile.' });
    }
  }
);
