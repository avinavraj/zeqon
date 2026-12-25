import { Router, type Request, type Response } from 'express';
import { serverCache } from '../lib/cache';
import { ensureSchema, query } from '../lib/db';
import { requireAuth } from '../middleware/security';
import {
  buildMemberStatsForUsers,
  type LeaderboardUserRow,
} from '../services/leaderboardService';
import type { SquadMember } from '../../../shared/types';

export const leaderboardRouter = Router();

leaderboardRouter.use(requireAuth);

leaderboardRouter.get('/all', async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const uid = req.user!.id;
    let baseMembers = serverCache.get<SquadMember[]>('leaderboard:all');

    if (!baseMembers) {
      const usersRes = await query<LeaderboardUserRow>(
        `SELECT id, display_name, handle, avatar_key
         FROM users
         ORDER BY created_at ASC
         LIMIT 100`
      );

      baseMembers = await buildMemberStatsForUsers(
        usersRes.rows,
        uid,
        ({ totalXp }) => (totalXp !== 0 ? 'Active on Zeqon' : 'Ready to start logging')
      );
      baseMembers.sort((a, b) => b.totalXp - a.totalXp);
      serverCache.set('leaderboard:all', baseMembers, 8000);
    }

    const members = baseMembers.map((m) => ({
      ...m,
      isCurrentUser: m.id === uid,
    }));

    res.json({ members });
  } catch (err) {
    console.error('All leaderboard load error:', err);
    res.status(500).json({ error: 'Failed to load global leaderboard.' });
  }
});
