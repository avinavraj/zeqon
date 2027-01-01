import { Router, type Request, type Response } from 'express';
import { serverCache } from '../../lib/cache';
import { ensureSchema, query } from '../../lib/db';
import { logEvent } from '../../lib/logger';
import { createRateLimiter, requireAuth } from '../../middleware/security';
import {
  buildMemberStatsForUsers,
  type LeaderboardUserRow,
} from './leaderboard.service';
import {
  DEFAULT_PILLAR_CONFIGS,
  EPOCH_START_KEY,
} from '../../../../shared/constants';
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
      // Prioritize active users so veteran contributors are never dropped behind newer inactive signups
      const usersRes = await query<LeaderboardUserRow>(
        `WITH active_users AS (
           SELECT user_id, MAX(dt) AS last_active
           FROM (
             SELECT user_id, completed_date AS dt FROM habit_logs WHERE completed_date >= $1
             UNION ALL
             SELECT user_id, completed_date AS dt FROM habit_floor_logs WHERE completed_date >= $1
             UNION ALL
             SELECT user_id, date_key AS dt FROM urge_surfs WHERE date_key >= $1
             UNION ALL
             SELECT user_id, date_key AS dt FROM focus_sessions WHERE date_key >= $1
             UNION ALL
             SELECT user_id, date_iso AS dt FROM workouts WHERE date_iso >= $1
             UNION ALL
             SELECT user_id, (created_at AT TIME ZONE 'UTC')::date AS dt FROM goals WHERE (created_at AT TIME ZONE 'UTC')::date >= $1
           ) a
           GROUP BY user_id
         )
         SELECT u.id, u.display_name, u.handle, u.avatar_key
         FROM users u
         LEFT JOIN active_users au ON au.user_id = u.id
         ORDER BY (au.last_active IS NOT NULL) DESC, au.last_active DESC NULLS LAST, u.created_at DESC
         LIMIT 500`,
        [EPOCH_START_KEY]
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
