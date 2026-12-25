import { Router, type Request, type Response } from 'express';
import { ensureSchema, query } from '../lib/db';
import { requireAuth } from '../middleware/security';
import {
  buildMemberStatsForUsers,
  type LeaderboardUserRow,
} from '../services/leaderboardService';

export const leaderboardRouter = Router();

leaderboardRouter.use(requireAuth);

leaderboardRouter.get('/all', async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const uid = req.user!.id;
    const usersRes = await query<LeaderboardUserRow>(
      `SELECT id, display_name, handle, avatar_key
       FROM users
       ORDER BY created_at ASC
       LIMIT 100`
    );

    const members = await buildMemberStatsForUsers(
      usersRes.rows,
      uid,
      ({ totalXp }) => (totalXp !== 0 ? 'Active on Zeqon' : 'Ready to start logging')
    );
    members.sort((a, b) => b.totalXp - a.totalXp);

    res.json({ members });
  } catch (err) {
    console.error('All leaderboard load error:', err);
    res.status(500).json({ error: 'Failed to load global leaderboard.' });
  }
});
