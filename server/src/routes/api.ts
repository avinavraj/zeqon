import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { ensureSchema, getPool, query } from '../lib/db';
import {
  createSquadSchema,
  joinSquadSchema,
  nudgeSchema,
  workspaceSchema,
} from '../lib/validation';
import { requireAuth } from '../middleware/security';

export const apiRouter = Router();

apiRouter.use(requireAuth);

const FIXED_HABIT_XP = 25;
const FIXED_MILESTONE_XP = 25;
const FIXED_GOAL_XP = 150;

function fixedWorkoutXp(intensity: string): number {
  if (intensity === 'max' || intensity === 'peak') return 110;
  if (intensity === 'high') return 85;
  return 60;
}

function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function monthKeyNow(): string {
  return todayISO().slice(0, 7);
}

function rolling7Keys(): string[] {
  const now = new Date();
  const keys: string[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    keys.push(`${y}-${m}-${day}`);
  }
  return keys;
}

function computeStreak(dates: string[]): number {
  if (!dates.length) return 0;
  const set = new Set(dates);
  const now = new Date();
  const tKey = todayISO();
  const start = set.has(tKey) ? 0 : 1;
  let streak = 0;
  for (let i = start; i < 3650; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    if (set.has(k)) streak++;
    else break;
  }
  return streak;
}

async function buildSquadFriends(currentUserId: string) {
  const sqRes = await query<{ id: string; name: string; invite_code: string }>(
    `SELECT s.id, s.name, s.invite_code
     FROM squads s
     JOIN squad_members sm ON sm.squad_id = s.id
     WHERE sm.user_id = $1
     LIMIT 1`,
    [currentUserId]
  );
  const squad = sqRes.rows[0] || null;
  if (!squad) return { squad: null, friends: [] };

  const membersRes = await query<{
    id: string;
    display_name: string;
    handle: string;
  }>(
    `SELECT u.id, u.display_name, u.handle
     FROM users u
     JOIN squad_members sm ON sm.user_id = u.id
     WHERE sm.squad_id = $1 AND u.id <> $2
     ORDER BY sm.joined_at ASC
     LIMIT 3`,
    [squad.id, currentUserId]
  );

  const monthPrefix = monthKeyNow();
  const weekKeys = new Set(rolling7Keys());
  const friends = [];

  for (const [idx, m] of membersRes.rows.entries()) {
    const [habRes, logRes, woRes, goalRes] = await Promise.all([
      query<{ id: string; title: string; xp: number; pillar: string }>(
        'SELECT id, title, xp, pillar FROM habits WHERE user_id = $1',
        [m.id]
      ),
      query<{ habit_id: string; dt: string }>(
        `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
         FROM habit_logs WHERE user_id = $1`,
        [m.id]
      ),
      query<{ title: string; intensity: string; xp_earned: number; dt: string }>(
        `SELECT title, intensity, xp_earned, TO_CHAR(date_iso, 'YYYY-MM-DD') AS dt
         FROM workouts WHERE user_id = $1 ORDER BY date_iso DESC`,
        [m.id]
      ),
      query<{
        xp_reward: number;
        status: string;
        milestones: Array<{ done?: boolean }>;
      }>('SELECT xp_reward, status, milestones FROM goals WHERE user_id = $1', [
        m.id,
      ]),
    ]);

    const habitMap = new Map(habRes.rows.map((h) => [h.id, h]));
    const allDates: string[] = [];
    let habitTotalXp = 0;
    let habitMonthXp = 0;
    let habitWeekXp = 0;
    let weekChecks = 0;

    for (const row of logRes.rows) {
      const h = habitMap.get(row.habit_id);
      if (!h) continue;
      allDates.push(row.dt);
      habitTotalXp += FIXED_HABIT_XP;
      if (row.dt.startsWith(monthPrefix)) habitMonthXp += FIXED_HABIT_XP;
      if (weekKeys.has(row.dt)) {
        habitWeekXp += FIXED_HABIT_XP;
        weekChecks++;
      }
    }

    const workoutTotalXp = woRes.rows.reduce(
      (s, w) => s + fixedWorkoutXp(w.intensity),
      0
    );
    const workoutMonthXp = woRes.rows
      .filter((w) => w.dt.startsWith(monthPrefix))
      .reduce((s, w) => s + fixedWorkoutXp(w.intensity), 0);
    const workoutWeekXp = woRes.rows
      .filter((w) => weekKeys.has(w.dt))
      .reduce((s, w) => s + fixedWorkoutXp(w.intensity), 0);

    const goalXp = goalRes.rows.reduce((s, g) => {
      const ms = Array.isArray(g.milestones) ? g.milestones : [];
      const msDoneCount = ms.filter((x) => x.done).length;
      const completed = ms.length > 0 && msDoneCount === ms.length;
      return s + msDoneCount * FIXED_MILESTONE_XP + (completed ? FIXED_GOAL_XP : 0);
    }, 0);

    const totalXp = habitTotalXp + workoutTotalXp + goalXp;
    const monthlyXp = habitMonthXp + workoutMonthXp + goalXp;
    const weeklyXp = habitWeekXp + workoutWeekXp;
    const habitRatePct =
      habRes.rows.length > 0
        ? Math.min(
          100,
          Math.round((weekChecks / (habRes.rows.length * 7)) * 100)
        )
        : 0;

    const initials = m.display_name
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2);

    const colors = ['#2081f9', '#f99820', '#09264a'];
    const lastWo = woRes.rows[0];
    friends.push({
      id: m.id,
      name: m.display_name,
      handle: m.handle,
      avatarInitials: initials || 'ZQ',
      accentColor: colors[idx % colors.length],
      isCurrentUser: false,
      totalXp,
      monthlyXp,
      weeklyXp,
      streakDays: computeStreak(allDates),
      workoutsThisWeek: woRes.rows.filter((w) => weekKeys.has(w.dt)).length,
      habitRatePct,
      lastAction: lastWo
        ? `Logged "${lastWo.title}" (+${lastWo.xp_earned} XP)`
        : totalXp > 0
          ? `Active in ${squad.name}`
          : 'Ready to start logging',
      pillarScores: {
        physical: habitRatePct,
        mental: habitRatePct,
        business: habitRatePct,
        skill: habitRatePct,
        discipline: habitRatePct,
        productivity: habitRatePct,
      },
    });
  }

  return {
    squad: {
      id: squad.id,
      name: squad.name,
      inviteCode: squad.invite_code,
    },
    friends,
  };
}

apiRouter.get('/workspace', async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const uid = req.user!.id;
    const [uRes, setRes, habRes, logRes, woRes, goalRes, benchRes, todoRes, squadData] =
      await Promise.all([
        query<{ display_name: string; handle: string }>(
          'SELECT display_name, handle FROM users WHERE id = $1',
          [uid]
        ),
        query<{
          theme: string;
          daily_xp_target: number;
          primary_practice: string;
          active_pillars: string[];
          pillar_configs: Record<string, unknown>;
          nudge_notifications: boolean;
          compact_sidebar: boolean;
        }>('SELECT * FROM user_settings WHERE user_id = $1', [uid]),
        query<{
          id: string;
          title: string;
          pillar: string;
          xp: number;
          target_days_per_week: number;
          cue: string | null;
        }>(
          'SELECT id, title, pillar, xp, target_days_per_week, cue FROM habits WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC',
          [uid]
        ),
        query<{ habit_id: string; dt: string }>(
          `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
           FROM habit_logs WHERE user_id = $1`,
          [uid]
        ),
        query<{
          id: string;
          title: string;
          category: string;
          pillar: string;
          date_iso: string;
          duration_min: number;
          intensity: string;
          xp_earned: number;
          exercises: unknown[];
          notes: string | null;
        }>(
          `SELECT id, title, category, pillar, TO_CHAR(date_iso, 'YYYY-MM-DD') AS date_iso,
                  duration_min, intensity, xp_earned, exercises, notes
           FROM workouts WHERE user_id = $1 ORDER BY date_iso DESC, created_at DESC`,
          [uid]
        ),
        query<{
          id: string;
          title: string;
          pillar: string;
          target_date: string;
          xp_reward: number;
          milestones: unknown[];
          status: string;
        }>(
          `SELECT id, title, pillar, TO_CHAR(target_date, 'YYYY-MM-DD') AS target_date,
                  xp_reward, milestones, status
           FROM goals WHERE user_id = $1 ORDER BY created_at DESC`,
          [uid]
        ),
        query<{
          id: string;
          pillar: string;
          metric: string;
          unit: string;
          current_value: number;
          target_value: number;
          action_step: string;
        }>(
          `SELECT id, pillar, metric, unit, current_value, target_value, action_step
           FROM benchmarks WHERE user_id = $1 ORDER BY created_at DESC`,
          [uid]
        ),
        query<{
          id: string;
          title: string;
          horizon: string;
          pillar: string;
          priority: string;
          done: boolean;
          due_date: string | null;
          notes: string | null;
        }>(
          `SELECT id, title, horizon, pillar, priority, done,
                  TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date, notes
           FROM todos WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC`,
          [uid]
        ),
        buildSquadFriends(uid),
      ]);

    const userRow = uRes.rows[0];
    const setRow = setRes.rows[0];
    const logsByHabit = new Map<string, string[]>();
    for (const l of logRes.rows) {
      const arr = logsByHabit.get(l.habit_id) ?? [];
      arr.push(l.dt);
      logsByHabit.set(l.habit_id, arr);
    }

    const r7 = rolling7Keys();
    const tKey = todayISO();

    const habits = habRes.rows.map((h) => {
      const dates = (logsByHabit.get(h.id) ?? []).sort();
      return {
        id: h.id,
        title: h.title,
        pillar: h.pillar,
        xp: FIXED_HABIT_XP,
        targetDaysPerWeek: h.target_days_per_week,
        cue: h.cue || undefined,
        completedDates: dates,
        completedToday: dates.includes(tKey),
        history7d: r7.map((k) => dates.includes(k)),
        streak: computeStreak(dates),
      };
    });

    const workouts = woRes.rows.map((w) => ({
      id: w.id,
      title: w.title,
      category: w.category,
      pillar: w.pillar,
      dateISO: w.date_iso,
      durationMin: w.duration_min,
      intensity: w.intensity,
      xpEarned: fixedWorkoutXp(w.intensity),
      exercises: Array.isArray(w.exercises) ? w.exercises : [],
      notes: w.notes || undefined,
    }));

    const goals = goalRes.rows.map((g) => {
      const ms = Array.isArray(g.milestones)
        ? (g.milestones as Array<{ done?: boolean }>)
        : [];
      const allDone = ms.length > 0 && ms.every((m) => Boolean(m?.done));
      return {
        id: g.id,
        title: g.title,
        pillar: g.pillar,
        targetDate: g.target_date,
        xpReward: FIXED_GOAL_XP,
        milestones: Array.isArray(g.milestones) ? g.milestones : [],
        status: allDone ? 'completed' : 'active',
      };
    });

    const benchmarks = benchRes.rows.map((b) => ({
      id: b.id,
      pillar: b.pillar,
      metric: b.metric,
      unit: b.unit,
      current: b.current_value,
      target: b.target_value,
      actionStep: b.action_step,
    }));

    const todos = todoRes.rows.map((t) => ({
      id: t.id,
      title: t.title,
      horizon: t.horizon,
      pillar: t.pillar,
      priority: t.priority,
      done: Boolean(t.done),
      dueDate: t.due_date || undefined,
      notes: t.notes || undefined,
    }));

    res.json({
      squad: squadData.squad,
      state: {
        baseXp: 0,
        baseMonthlyXp: 0,
        baseWeeklyXp: 0,
        baseStreak: 0,
        nudgedFriendIds: [],
        habits,
        workouts,
        goals,
        benchmarks,
        todos,
        friends: squadData.friends,
        settings: {
          displayName: userRow?.display_name ?? req.user!.displayName,
          handle: userRow?.handle ?? req.user!.handle,
          squadName: squadData.squad?.name ?? 'Solo Mode',
          theme: setRow?.theme ?? 'dark',
          dailyXpTarget: setRow?.daily_xp_target ?? 240,
          primaryPractice: setRow?.primary_practice ?? 'both',
          activePillars: setRow?.active_pillars ?? [
            'physical',
            'mental',
            'business',
            'skill',
            'discipline',
            'productivity',
          ],
          pillarConfigs: setRow?.pillar_configs ?? {},
          nudgeNotifications: setRow?.nudge_notifications ?? true,
          compactSidebar: setRow?.compact_sidebar ?? false,
        },
      },
    });
  } catch (err) {
    console.error('Load workspace error:', err);
    res.status(500).json({ error: 'Failed to load workspace.' });
  }
});

apiRouter.put('/workspace', async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const parsed = workspaceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid workspace payload.',
    });
    return;
  }

  const { state } = parsed.data;

  try {
    await ensureSchema();
    const client = await getPool().connect();

    try {
      await client.query('BEGIN');

      // Block cross-tenant ID collisions / IDOR attempts against primary-keyed tables
      const checks: Array<[string, string[]]> = [
        ['habits', state.habits.map((h) => h.id)],
        ['workouts', state.workouts.map((w) => w.id)],
        ['goals', state.goals.map((g) => g.id)],
        ['benchmarks', state.benchmarks.map((b) => b.id)],
        ['todos', state.todos.map((t) => t.id)],
      ];

      for (const [table, ids] of checks) {
        if (ids.length === 0) continue;
        const foreign = await client.query<{ id: string }>(
          `SELECT id FROM ${table} WHERE id = ANY($1::text[]) AND user_id <> $2 LIMIT 1`,
          [ids, uid]
        );
        if (foreign.rows.length > 0) {
          await client.query('ROLLBACK');
          res.status(403).json({ error: 'Forbidden resource identifier.' });
          return;
        }
      }

      const s = state.settings;
      if (s?.displayName || s?.handle) {
        await client.query(
          'UPDATE users SET display_name = $1, handle = $2 WHERE id = $3',
          [
            s.displayName || req.user!.displayName,
            s.handle || req.user!.handle,
            uid,
          ]
        );
      }

      // Only an active squad owner may rename their current squad
      if (s?.squadName && s.squadName !== 'Solo Mode') {
        await client.query(
          `UPDATE squads SET name = $1
           WHERE id IN (
             SELECT squad_id FROM squad_members WHERE user_id = $2 AND role = 'owner'
           )`,
          [s.squadName, uid]
        );
      }

      if (s) {
        await client.query(
          `INSERT INTO user_settings (
             user_id, theme, daily_xp_target, primary_practice,
             active_pillars, pillar_configs, nudge_notifications, compact_sidebar, updated_at
           ) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,NOW())
           ON CONFLICT (user_id) DO UPDATE SET
             theme = EXCLUDED.theme,
             daily_xp_target = EXCLUDED.daily_xp_target,
             primary_practice = EXCLUDED.primary_practice,
             active_pillars = EXCLUDED.active_pillars,
             pillar_configs = EXCLUDED.pillar_configs,
             nudge_notifications = EXCLUDED.nudge_notifications,
             compact_sidebar = EXCLUDED.compact_sidebar,
             updated_at = NOW()`,
          [
            uid,
            s.theme,
            s.dailyXpTarget,
            s.primaryPractice,
            JSON.stringify(s.activePillars),
            JSON.stringify(s.pillarConfigs),
            s.nudgeNotifications,
            s.compactSidebar,
          ]
        );
      }

      await client.query('DELETE FROM habit_logs WHERE user_id = $1', [uid]);
      await client.query('DELETE FROM habits WHERE user_id = $1', [uid]);
      for (const [idx, h] of state.habits.entries()) {
        await client.query(
          `INSERT INTO habits (id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            h.id,
            uid,
            h.title,
            h.pillar,
            FIXED_HABIT_XP,
            h.targetDaysPerWeek,
            h.cue || null,
            idx,
          ]
        );
        for (const dt of h.completedDates) {
          await client.query(
            `INSERT INTO habit_logs (habit_id, user_id, completed_date)
             VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
            [h.id, uid, dt]
          );
        }
      }

      await client.query('DELETE FROM workouts WHERE user_id = $1', [uid]);
      for (const w of state.workouts) {
        await client.query(
          `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)`,
          [
            w.id,
            uid,
            w.title,
            w.category,
            w.pillar,
            w.dateISO,
            w.durationMin,
            w.intensity,
            fixedWorkoutXp(w.intensity),
            JSON.stringify(w.exercises),
            w.notes || null,
          ]
        );
      }

      await client.query('DELETE FROM goals WHERE user_id = $1', [uid]);
      for (const g of state.goals) {
        const allDone =
          g.milestones.length > 0 && g.milestones.every((m) => m.done);
        await client.query(
          `INSERT INTO goals (id, user_id, title, pillar, target_date, xp_reward, milestones, status)
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
          [
            g.id,
            uid,
            g.title,
            g.pillar,
            g.targetDate,
            FIXED_GOAL_XP,
            JSON.stringify(g.milestones),
            allDone ? 'completed' : 'active',
          ]
        );
      }

      await client.query('DELETE FROM benchmarks WHERE user_id = $1', [uid]);
      for (const b of state.benchmarks) {
        await client.query(
          `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [
            b.id,
            uid,
            b.pillar,
            b.metric,
            b.unit,
            b.current,
            b.target,
            b.actionStep,
          ]
        );
      }

      await client.query('DELETE FROM todos WHERE user_id = $1', [uid]);
      for (const [idx, t] of state.todos.entries()) {
        await client.query(
          `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, notes, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            t.id,
            uid,
            t.title,
            t.horizon,
            t.pillar,
            t.priority,
            t.done,
            t.dueDate || null,
            t.notes || null,
            idx,
          ]
        );
      }

      await client.query('COMMIT');
      res.json({ ok: true, syncedAt: new Date().toISOString() });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Save workspace error:', err);
    res.status(500).json({ error: 'Failed to sync workspace.' });
  }
});

apiRouter.post('/squad/join', async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const parsed = joinSquadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invite code is required.',
    });
    return;
  }

  try {
    const sqRes = await query<{ id: string; name: string; invite_code: string }>(
      'SELECT id, name, invite_code FROM squads WHERE invite_code = $1',
      [parsed.data.inviteCode]
    );
    const targetSquad = sqRes.rows[0];
    if (!targetSquad) {
      res.status(404).json({ error: 'Squad invite code not found.' });
      return;
    }

    const alreadyMember = await query<{ ok: number }>(
      'SELECT 1 AS ok FROM squad_members WHERE squad_id = $1 AND user_id = $2',
      [targetSquad.id, uid]
    );
    if (alreadyMember.rows.length > 0) {
      const squadData = await buildSquadFriends(uid);
      res.json(squadData);
      return;
    }

    const countRes = await query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM squad_members WHERE squad_id = $1',
      [targetSquad.id]
    );
    if (countRes.rows[0].cnt >= 4) {
      res.status(409).json({ error: 'Squad already has 4 members.' });
      return;
    }

    await query('DELETE FROM squad_members WHERE user_id = $1', [uid]);
    await query(
      `INSERT INTO squad_members (squad_id, user_id, role)
       VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING`,
      [targetSquad.id, uid]
    );

    const squadData = await buildSquadFriends(uid);
    res.json(squadData);
  } catch (err) {
    console.error('Join squad error:', err);
    res.status(500).json({ error: 'Failed to join squad.' });
  }
});

apiRouter.post('/squad/create', async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const parsed = createSquadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Squad name must be 2-50 characters.',
    });
    return;
  }

  try {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      let createdSquadId: string | null = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const inviteCode = crypto.randomBytes(4).toString('hex').toUpperCase();
        const ins = await client.query<{ id: string }>(
          `INSERT INTO squads (name, invite_code, created_by)
           VALUES ($1, $2, $3)
           ON CONFLICT (invite_code) DO NOTHING
           RETURNING id`,
          [parsed.data.name, inviteCode, uid]
        );
        if (ins.rows[0]?.id) {
          createdSquadId = ins.rows[0].id;
          break;
        }
      }
      if (!createdSquadId) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Could not allocate squad invite code.' });
        return;
      }

      await client.query('DELETE FROM squad_members WHERE user_id = $1', [uid]);
      await client.query(
        `INSERT INTO squad_members (squad_id, user_id, role)
         VALUES ($1, $2, 'owner')`,
        [createdSquadId, uid]
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const squadData = await buildSquadFriends(uid);
    res.status(201).json(squadData);
  } catch (err) {
    console.error('Create squad error:', err);
    res.status(500).json({ error: 'Failed to create squad.' });
  }
});

apiRouter.post('/squad/leave', async (req: Request, res: Response) => {
  const uid = req.user!.id;
  try {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<{ squad_id: string }>(
        'DELETE FROM squad_members WHERE user_id = $1 RETURNING squad_id',
        [uid]
      );
      for (const row of existing.rows) {
        await client.query(
          `DELETE FROM squads
           WHERE id = $1
             AND NOT EXISTS (SELECT 1 FROM squad_members WHERE squad_id = $1)`,
          [row.squad_id]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    const squadData = await buildSquadFriends(uid);
    res.json(squadData);
  } catch (err) {
    console.error('Leave squad error:', err);
    res.status(500).json({ error: 'Failed to leave squad.' });
  }
});

apiRouter.post('/squad/nudge', async (req: Request, res: Response) => {
  const uid = req.user!.id;
  const parsed = nudgeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recipient user ID.' });
    return;
  }

  const { toUserId } = parsed.data;
  if (toUserId === uid) {
    res.status(400).json({ error: 'Cannot nudge yourself.' });
    return;
  }

  try {
    // Enforce authorization: caller and target must share a squad membership
    const sharedRes = await query<{ shared: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM squad_members a
         JOIN squad_members b ON a.squad_id = b.squad_id
         WHERE a.user_id = $1 AND b.user_id = $2
       ) AS shared`,
      [uid, toUserId]
    );
    if (!sharedRes.rows[0]?.shared) {
      res.status(403).json({
        error: 'You can only nudge members of your active squad.',
      });
      return;
    }

    const result = await query<{ id: string; txid: string }>(
      `INSERT INTO squad_nudges (from_user_id, to_user_id)
       VALUES ($1, $2)
       RETURNING id, pg_current_xact_id()::text AS txid`,
      [uid, toUserId]
    );
    res.json({
      ok: true,
      id: result.rows[0]?.id,
      txid: result.rows[0]?.txid,
    });
  } catch (err) {
    console.error('Nudge error:', err);
    res.status(500).json({ error: 'Failed to send nudge' });
  }
});
