import { Router, type Request, type Response } from 'express';
import { serverCache } from '../../lib/cache';
import { ensureSchema, query } from '../../lib/db';
import { logEvent } from '../../lib/logger';
import { createRateLimiter, requireAuth } from '../../middleware/security';
import {
  buildMemberStatsForUsers,
  type LeaderboardUserRow,
} from './leaderboard.service';
import { DEFAULT_PILLAR_CONFIGS } from '../../../../shared/constants';
import type { SquadMember } from '../../../../shared/types';

export const leaderboardRouter = Router();

leaderboardRouter.use(requireAuth);

const leaderboardLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  keyPrefix: 'leaderboard-all',
  keyBy: 'user',
});

const CANONICAL_PILLARS = new Set(Object.keys(DEFAULT_PILLAR_CONFIGS));

leaderboardRouter.get('/all', leaderboardLimiter, async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const uid = req.user!.id;
    let baseMembers = serverCache.get<SquadMember[]>('leaderboard:all');

    if (!baseMembers) {
      const usersRes = await query<LeaderboardUserRow>(
        `SELECT id, display_name, handle, avatar_key
         FROM users
         ORDER BY created_at DESC
         LIMIT 500`
      );

      const computed = await buildMemberStatsForUsers(
        usersRes.rows,
        uid,
        ({ totalXp }) => (totalXp !== 0 ? 'Active on Zeqon' : 'Ready to start logging')
      );
      computed.sort((a, b) => b.totalXp - a.totalXp);

      // Strip user-defined custom pillar keys from global cross-tenant responses
      baseMembers = computed.slice(0, 100).map((m) => {
        const publicPillars: Record<string, number> = {};
        for (const [k, v] of Object.entries(m.pillarScores)) {
          if (CANONICAL_PILLARS.has(k)) {
            publicPillars[k] = v;
          }
        }
        return {
          ...m,
          pillarScores: publicPillars,
        };
      });
      serverCache.set('leaderboard:all', baseMembers, 10000);
    }

    const members = baseMembers.map((m) => ({
      ...m,
      isCurrentUser: m.id === uid,
    }));

    res.json({ members });
  } catch (err) {
    logEvent('error', 'leaderboard_all_error', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to load global leaderboard.' });
  }
});
