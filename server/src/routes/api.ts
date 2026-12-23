import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { ensureSchema, getPool, query } from '../lib/db';
import { getPresignedUrl, isStorageConfigured } from '../lib/storage';
import {
  createSquadSchema,
  joinSquadSchema,
  nudgeSchema,
  workspaceSchema,
} from '../lib/validation';
import { requireAuth } from '../middleware/security';

export const apiRouter = Router();

apiRouter.use(requireAuth);

const EPOCH_START_KEY = '2026-12-21';
const FIXED_HABIT_XP = 25;
const FIXED_HABIT_MISS_XP = Math.round(FIXED_HABIT_XP * 1.5);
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

function tomorrowISO(): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function clampCreatedDate(raw: string | undefined | null, fallback: string): string {
  const maxKey = tomorrowISO();
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return fallback >= EPOCH_START_KEY ? fallback : EPOCH_START_KEY;
  }
  const lower = raw < EPOCH_START_KEY ? EPOCH_START_KEY : raw;
  return lower > maxKey ? maxKey : lower;
}

function getEffectiveHabitMissDates(opts: {
  completedDates: string[];
  missedDates: string[];
  createdDate: string;
  todayKey: string;
}): string[] {
  const activeStart =
    opts.createdDate > EPOCH_START_KEY ? opts.createdDate : EPOCH_START_KEY;
  const completedSet = new Set(
    opts.completedDates.filter((d) => d >= EPOCH_START_KEY)
  );
  const missSet = new Set<string>();

  for (const dt of opts.missedDates) {
    if (dt >= activeStart && dt <= opts.todayKey && !completedSet.has(dt)) {
      missSet.add(dt);
    }
  }

  if (activeStart < opts.todayKey) {
    const [y, m, d] = activeStart.split('-').map(Number);
    const cursor = new Date(Date.UTC(y, m - 1, d));
    for (let i = 0; i < 1095; i++) {
      const key = cursor.toISOString().slice(0, 10);
      if (key >= opts.todayKey) break;
      if (!completedSet.has(key)) missSet.add(key);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  return Array.from(missSet).sort();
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
    const key = `${y}-${m}-${day}`;
    if (key >= EPOCH_START_KEY) keys.push(key);
  }
  return keys.length > 0 ? keys : [todayISO()];
}

function computeStreak(dates: string[]): number {
  const valid = dates.filter((d) => d >= EPOCH_START_KEY);
  if (!valid.length) return 0;
  const set = new Set(valid);
  const now = new Date();
  const tKey = todayISO();
  if (tKey < EPOCH_START_KEY) return 0;
  const start = set.has(tKey) ? 0 : 1;
  let streak = 0;
  for (let i = start; i < 3650; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(d.getDate()).padStart(2, '0')}`;
    if (k < EPOCH_START_KEY) break;
    if (set.has(k)) streak++;
    else break;
  }
  return streak;
}

interface LeaderboardUserRow {
  id: string;
  display_name: string;
  handle: string;
  avatar_key: string | null;
}

async function buildMemberStatsForUsers(
  rows: LeaderboardUserRow[],
  currentUserId: string,
  formatLastAction: (opts: {
    lastWorkout: { title: string; intensity: string } | undefined;
    totalXp: number;
  }) => string
) {
  if (rows.length === 0) return [];

  const userIds = rows.map((r) => r.id);
  const tKey = todayISO();
  const monthPrefix = monthKeyNow();
  const weekKeys = new Set(rolling7Keys());
  const storageReady = isStorageConfigured();

  await ensureSchema();
  const client = await getPool().connect();
  let habRows: Array<{
    user_id: string;
    id: string;
    title: string;
    xp: number;
    pillar: string;
    target_days_per_week: number;
    created_dt: string;
  }>;
  let logRows: Array<{ user_id: string; habit_id: string; dt: string }>;
  let missRows: Array<{ user_id: string; habit_id: string; dt: string }>;
  let woRows: Array<{
    user_id: string;
    title: string;
    category: string;
    pillar: string;
    intensity: string;
    duration_min: number;
    xp_earned: number;
    dt: string;
  }>;
  let goalRows: Array<{
    user_id: string;
    pillar: string;
    xp_reward: number;
    status: string;
    milestones: Array<{ done?: boolean }>;
  }>;
  let benchRows: Array<{
    user_id: string;
    pillar: string;
    current_value: number;
    target_value: number;
  }>;
  let setRows: Array<{
    user_id: string;
    daily_xp_target: number;
    pillar_configs: Record<string, unknown>;
  }>;
  let sqMemRows: Array<{ user_id: string; squad_id: string }>;

  try {
    habRows = (
      await client.query(
        `SELECT user_id, id, title, xp, pillar, target_days_per_week,
                COALESCE(
                  TO_CHAR(created_date, 'YYYY-MM-DD'),
                  TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
                ) AS created_dt
         FROM habits WHERE user_id = ANY($1::uuid[])`,
        [userIds]
      )
    ).rows;
    logRows = (
      await client.query(
        `SELECT user_id, habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
         FROM habit_logs WHERE user_id = ANY($1::uuid[]) AND completed_date >= $2`,
        [userIds, EPOCH_START_KEY]
      )
    ).rows;
    missRows = (
      await client.query(
        `SELECT user_id, habit_id, TO_CHAR(missed_date, 'YYYY-MM-DD') AS dt
         FROM habit_misses WHERE user_id = ANY($1::uuid[]) AND missed_date >= $2`,
        [userIds, EPOCH_START_KEY]
      )
    ).rows;
    woRows = (
      await client.query(
        `SELECT user_id, title, category, pillar, intensity, duration_min, xp_earned,
                TO_CHAR(date_iso, 'YYYY-MM-DD') AS dt
         FROM workouts WHERE user_id = ANY($1::uuid[]) ORDER BY date_iso DESC`,
        [userIds]
      )
    ).rows;
    goalRows = (
      await client.query(
        'SELECT user_id, pillar, xp_reward, status, milestones FROM goals WHERE user_id = ANY($1::uuid[])',
        [userIds]
      )
    ).rows;
    benchRows = (
      await client.query(
        'SELECT user_id, pillar, current_value, target_value FROM benchmarks WHERE user_id = ANY($1::uuid[])',
        [userIds]
      )
    ).rows;
    setRows = (
      await client.query(
        'SELECT user_id, daily_xp_target, pillar_configs FROM user_settings WHERE user_id = ANY($1::uuid[])',
        [userIds]
      )
    ).rows;
    sqMemRows = (
      await client.query(
        'SELECT user_id, squad_id FROM squad_members WHERE user_id = ANY($1::uuid[])',
        [userIds]
      )
    ).rows;
  } finally {
    client.release();
  }

  const avatarUrls = await Promise.all(
    rows.map((m) =>
      m.avatar_key && storageReady
        ? getPresignedUrl(m.avatar_key, 3600).catch(() => null)
        : Promise.resolve(null)
    )
  );

  const groupByUser = <T extends { user_id: string }>(items: T[]): Map<string, T[]> => {
    const map = new Map<string, T[]>();
    for (const item of items) {
      const list = map.get(item.user_id);
      if (list) list.push(item);
      else map.set(item.user_id, [item]);
    }
    return map;
  };

  const habitsByUser = groupByUser(habRows);
  const logsByUser = groupByUser(logRows);
  const missesByUser = groupByUser(missRows);
  const workoutsByUser = groupByUser(woRows);
  const goalsByUser = groupByUser(goalRows);
  const benchmarksByUser = groupByUser(benchRows);
  const settingsByUser = new Map(setRows.map((s) => [s.user_id, s]));
  const squadIdByUser = new Map(sqMemRows.map((s) => [s.user_id, s.squad_id]));
  const colors = ['#2081f9', '#f99820', '#09264a'];
  const windowDays = Math.max(1, weekKeys.size);

  // Pass 1: compute base XP, non-crown achievement bonus XP, and all member metrics
  const computed = rows.map((m, idx) => {
    const userHabits = habitsByUser.get(m.id) ?? [];
    const userLogs = logsByUser.get(m.id) ?? [];
    const userMisses = missesByUser.get(m.id) ?? [];
    const userWorkouts = workoutsByUser.get(m.id) ?? [];
    const userGoals = goalsByUser.get(m.id) ?? [];
    const userBenchmarks = benchmarksByUser.get(m.id) ?? [];
    const userSet = settingsByUser.get(m.id);

    const logsByHabit = new Map<string, string[]>();
    for (const row of userLogs) {
      const list = logsByHabit.get(row.habit_id);
      if (list) list.push(row.dt);
      else logsByHabit.set(row.habit_id, [row.dt]);
    }

    const missesByHabit = new Map<string, string[]>();
    for (const row of userMisses) {
      const list = missesByHabit.get(row.habit_id);
      if (list) list.push(row.dt);
      else missesByHabit.set(row.habit_id, [row.dt]);
    }

    const allDates: string[] = [];
    let habitTotalXp = 0;
    let habitMonthXp = 0;
    let habitWeekXp = 0;
    let todayHabitXp = 0;
    let completedToday = 0;
    let habitsWithAnyLog = 0;
    let weekChecks = 0;
    let detectedGapCount = 0;

    for (const h of userHabits) {
      const completed = (logsByHabit.get(h.id) ?? []).filter(
        (d) => d >= EPOCH_START_KEY
      );
      if (completed.length > 0) habitsWithAnyLog++;
      if (completed.includes(tKey)) {
        completedToday++;
        todayHabitXp += FIXED_HABIT_XP;
      }

      const explicitMisses = (missesByHabit.get(h.id) ?? []).filter(
        (d) => d >= EPOCH_START_KEY
      );
      const createdDate = clampCreatedDate(h.created_dt, EPOCH_START_KEY);
      const effectiveMisses = getEffectiveHabitMissDates({
        completedDates: completed,
        missedDates: explicitMisses,
        createdDate,
        todayKey: tKey,
      });
      if (effectiveMisses.includes(tKey)) {
        todayHabitXp -= FIXED_HABIT_MISS_XP;
      }

      let habitWeekHits = 0;
      for (const dt of completed) {
        allDates.push(dt);
        habitTotalXp += FIXED_HABIT_XP;
        if (dt.startsWith(monthPrefix)) habitMonthXp += FIXED_HABIT_XP;
        if (weekKeys.has(dt)) {
          habitWeekXp += FIXED_HABIT_XP;
          weekChecks++;
          habitWeekHits++;
        }
      }

      for (const dt of effectiveMisses) {
        habitTotalXp -= FIXED_HABIT_MISS_XP;
        if (dt.startsWith(monthPrefix)) habitMonthXp -= FIXED_HABIT_MISS_XP;
        if (weekKeys.has(dt)) habitWeekXp -= FIXED_HABIT_MISS_XP;
      }

      const minHitsNeeded = Math.min(
        windowDays,
        Math.max(3, (h.target_days_per_week ?? 6) - 2)
      );
      if (habitWeekHits < minHitsNeeded) {
        detectedGapCount++;
      }
    }

    const activeWorkouts = userWorkouts.filter((w) => w.dt >= EPOCH_START_KEY);
    const workoutTotalXp = activeWorkouts.reduce(
      (s, w) => s + fixedWorkoutXp(w.intensity),
      0
    );
    const workoutMonthXp = activeWorkouts
      .filter((w) => w.dt.startsWith(monthPrefix))
      .reduce((s, w) => s + fixedWorkoutXp(w.intensity), 0);
    const workoutWeekXp = activeWorkouts
      .filter((w) => weekKeys.has(w.dt))
      .reduce((s, w) => s + fixedWorkoutXp(w.intensity), 0);
    const todayWorkoutXp = activeWorkouts
      .filter((w) => w.dt === tKey)
      .reduce((s, w) => s + fixedWorkoutXp(w.intensity), 0);

    let milestonesDone = 0;
    let completedGoals = 0;
    const goalXp = userGoals.reduce((s, g) => {
      const ms = Array.isArray(g.milestones) ? g.milestones : [];
      const msDoneCount = ms.filter((x) => x.done).length;
      milestonesDone += msDoneCount;
      const completed = ms.length > 0 && msDoneCount === ms.length;
      if (completed) completedGoals++;
      return s + msDoneCount * FIXED_MILESTONE_XP + (completed ? FIXED_GOAL_XP : 0);
    }, 0);

    let benchmarksAbove80 = 0;
    for (const b of userBenchmarks) {
      const ratio = b.target_value > 0 ? b.current_value / b.target_value : 1;
      if (ratio < 0.72) detectedGapCount++;
      if (b.target_value > 0 && b.current_value / b.target_value >= 0.8) {
        benchmarksAbove80++;
      }
    }
    const mostRecentWo = activeWorkouts[0];
    if (mostRecentWo) {
      const daysSince = Math.floor(
        (Date.now() - new Date(mostRecentWo.dt).getTime()) / 86400000
      );
      if (daysSince >= 2) detectedGapCount++;
    }

    const baseTotalXp = habitTotalXp + workoutTotalXp + goalXp;
    const baseMonthlyXp = habitMonthXp + workoutMonthXp + goalXp;
    const weeklyXp = habitWeekXp + workoutWeekXp;
    const todayXp = todayHabitXp + todayWorkoutXp;
    const streakDays = computeStreak(allDates);

    let nonCrownBonus = 0;
    if (baseTotalXp > 0) {
      const totalHabits = userHabits.length;
      const pctToday =
        totalHabits > 0 ? Math.round((completedToday / totalHabits) * 100) : 0;
      const hasPeakEffort = activeWorkouts.some(
        (w) =>
          w.intensity === 'high' ||
          w.intensity === 'max' ||
          w.intensity === 'peak'
      );
      const distinctWorkoutDays = new Set(
        activeWorkouts.map((w) => w.dt).filter(Boolean)
      ).size;
      const woMins = activeWorkouts.reduce((s, w) => s + (w.duration_min || 0), 0);
      const pillarConfigCount =
        userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
          ? Object.keys(userSet.pillar_configs).length
          : 0;
      const pillarCount = Math.max(1, pillarConfigCount > 0 ? pillarConfigCount : 6);
      const coveredPillars = new Set<string>([
        ...userHabits.map((h) => h.pillar),
        ...userGoals.map((g) => g.pillar),
      ]);
      const dailyTarget = Math.max(1, userSet?.daily_xp_target ?? 240);

      if (completedToday >= 1) nonCrownBonus += 25;
      if (activeWorkouts.length >= 1) nonCrownBonus += 35;
      if (userGoals.length >= 1) nonCrownBonus += 30;
      if (userBenchmarks.length >= 1) nonCrownBonus += 30;
      if (milestonesDone >= 1) nonCrownBonus += 40;
      if (totalHabits > 0 && pctToday >= 50) nonCrownBonus += 45;
      if (streakDays >= 3) nonCrownBonus += 50;
      if (completedToday >= 3) nonCrownBonus += 50;
      if (totalHabits > 0 && completedToday === totalHabits) nonCrownBonus += 110;
      if (totalHabits >= 10 && habitsWithAnyLog >= 1) nonCrownBonus += 90;
      if (streakDays >= 7) nonCrownBonus += 120;
      if (streakDays >= 14) nonCrownBonus += 220;
      if (hasPeakEffort) nonCrownBonus += 45;
      if (distinctWorkoutDays >= 2) nonCrownBonus += 100;
      if (activeWorkouts.length >= 4) nonCrownBonus += 140;
      if (woMins >= 180) nonCrownBonus += 180;
      if (milestonesDone >= 5) nonCrownBonus += 120;
      if (completedGoals >= 1) nonCrownBonus += 200;
      if (benchmarksAbove80 >= 2) nonCrownBonus += 180;
      if (totalHabits > 0 && completedToday > 0 && detectedGapCount === 0) {
        nonCrownBonus += 260;
      }
      if (coveredPillars.size >= pillarCount) nonCrownBonus += 200;
      if (todayXp >= dailyTarget) nonCrownBonus += 100;
      if (baseTotalXp >= 3000) nonCrownBonus += 250;
    }

    const nonCrownXp = baseTotalXp + nonCrownBonus;
    const habitRatePct =
      userHabits.length > 0
        ? Math.min(
            100,
            Math.round((weekChecks / (userHabits.length * windowDays)) * 100)
          )
        : 0;

    const initials = m.display_name
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2);

    const pillarScores: Record<string, number> = {};
    const pillarIds = new Set<string>([
      'physical',
      'mental',
      'business',
      'skill',
      'discipline',
      'productivity',
      ...(userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
        ? Object.keys(userSet.pillar_configs)
        : []),
      ...userHabits.map((h) => h.pillar),
      ...userBenchmarks.map((b) => b.pillar),
      ...activeWorkouts.map((w) => w.pillar),
    ]);

    for (const pillar of pillarIds) {
      const pHabits = userHabits.filter((h) => h.pillar === pillar);
      const pBench = userBenchmarks.filter((b) => b.pillar === pillar);
      const pWorkouts = activeWorkouts.filter((w) => w.pillar === pillar).length;

      if (pHabits.length === 0 && pBench.length === 0 && pWorkouts === 0) {
        pillarScores[pillar] = 0;
        continue;
      }

      const habitConsistency =
        pHabits.length > 0
          ? pHabits.reduce((sum, h) => {
              const hits = (logsByHabit.get(h.id) ?? []).filter((d) =>
                weekKeys.has(d)
              ).length;
              return sum + (hits / windowDays) * 100;
            }, 0) / pHabits.length
          : 0;

      const benchPct =
        pBench.length > 0
          ? pBench.reduce(
              (sum, b) =>
                sum + Math.min(100, (b.current_value / Math.max(b.target_value, 1)) * 100),
              0
            ) / pBench.length
          : habitConsistency;

      const weightDivisor =
        (pHabits.length > 0 ? 0.5 : 0) + (pBench.length > 0 ? 0.5 : 0);
      const baseScore =
        weightDivisor > 0
          ? ((pHabits.length > 0 ? habitConsistency * 0.5 : 0) +
              (pBench.length > 0 ? benchPct * 0.5 : 0)) /
            weightDivisor
          : 0;

      const bonus = Math.min(20, pWorkouts * 8);
      pillarScores[pillar] = Math.min(99, Math.round(baseScore + bonus * 0.6));
    }

    return {
      idx,
      m,
      squadId: squadIdByUser.get(m.id) ?? m.id,
      baseTotalXp,
      baseMonthlyXp,
      weeklyXp,
      nonCrownBonus,
      nonCrownXp,
      streakDays,
      workoutsThisWeek: activeWorkouts.filter((w) => weekKeys.has(w.dt)).length,
      habitRatePct,
      pillarScores,
      lastWo: activeWorkouts[0],
      initials: initials || 'ZQ',
    };
  });

  // Pass 2: determine each squad's top non-crown XP leader for Squad #1 Crown (+50 XP)
  const squadTopXp = new Map<string, number>();
  for (const c of computed) {
    if (c.baseTotalXp <= 0) continue;
    const prev = squadTopXp.get(c.squadId);
    if (prev === undefined || c.nonCrownXp > prev) {
      squadTopXp.set(c.squadId, c.nonCrownXp);
    }
  }

  return computed.map((c) => {
    const crownBonus =
      c.baseTotalXp > 0 && squadTopXp.get(c.squadId) === c.nonCrownXp ? 50 : 0;
    const achievementBonusXp = c.baseTotalXp > 0 ? c.nonCrownBonus + crownBonus : 0;
    const totalXp = c.baseTotalXp + achievementBonusXp;
    const monthlyXp = c.baseMonthlyXp + achievementBonusXp;

    return {
      id: c.m.id,
      name: c.m.display_name,
      handle: c.m.handle,
      avatarInitials: c.initials,
      avatarUrl: avatarUrls[c.idx] ?? null,
      accentColor: colors[c.idx % colors.length],
      isCurrentUser: c.m.id === currentUserId,
      totalXp,
      monthlyXp,
      weeklyXp: c.weeklyXp,
      nonCrownXp: c.nonCrownXp,
      streakDays: c.streakDays,
      workoutsThisWeek: c.workoutsThisWeek,
      habitRatePct: c.habitRatePct,
      lastAction: formatLastAction({ lastWorkout: c.lastWo, totalXp }),
      pillarScores: c.pillarScores,
    };
  });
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

  const membersRes = await query<LeaderboardUserRow>(
    `SELECT u.id, u.display_name, u.handle, u.avatar_key
     FROM users u
     JOIN squad_members sm ON sm.user_id = u.id
     WHERE sm.squad_id = $1
     ORDER BY sm.joined_at ASC
     LIMIT 4`,
    [squad.id]
  );

  const allSquadMembers = await buildMemberStatsForUsers(
    membersRes.rows,
    currentUserId,
    ({ lastWorkout, totalXp }) =>
      lastWorkout
        ? `Logged "${lastWorkout.title}" (+${fixedWorkoutXp(lastWorkout.intensity)} XP)`
        : totalXp !== 0
          ? `Active in ${squad.name}`
          : 'Ready to start logging'
  );

  const friends = allSquadMembers.filter((m) => !m.isCurrentUser);

  return {
    squad: {
      id: squad.id,
      name: squad.name,
      inviteCode: squad.invite_code,
    },
    friends,
  };
}

apiRouter.get('/squad', async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const squadData = await buildSquadFriends(req.user!.id);
    res.json(squadData);
  } catch (err) {
    console.error('Load squad error:', err);
    res.status(500).json({ error: 'Failed to load squad standings.' });
  }
});

apiRouter.get('/workspace', async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const uid = req.user!.id;
    const [uRes, setRes, habRes, logRes, missRes, woRes, goalRes, benchRes, todoRes, squadData] =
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
          created_dt: string;
        }>(
          `SELECT id, title, pillar, xp, target_days_per_week, cue,
                  COALESCE(
                    TO_CHAR(created_date, 'YYYY-MM-DD'),
                    TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
                  ) AS created_dt
           FROM habits WHERE user_id = $1 ORDER BY sort_order ASC, created_at DESC`,
          [uid]
        ),
        query<{ habit_id: string; dt: string }>(
          `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
           FROM habit_logs WHERE user_id = $1 AND completed_date >= $2`,
          [uid, EPOCH_START_KEY]
        ),
        query<{ habit_id: string; dt: string }>(
          `SELECT habit_id, TO_CHAR(missed_date, 'YYYY-MM-DD') AS dt
           FROM habit_misses WHERE user_id = $1 AND missed_date >= $2`,
          [uid, EPOCH_START_KEY]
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
           FROM workouts WHERE user_id = $1 AND date_iso >= $2 ORDER BY date_iso DESC, created_at DESC`,
          [uid, EPOCH_START_KEY]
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

    const missesByHabit = new Map<string, string[]>();
    for (const m of missRes.rows) {
      const arr = missesByHabit.get(m.habit_id) ?? [];
      arr.push(m.dt);
      missesByHabit.set(m.habit_id, arr);
    }

    const r7 = rolling7Keys();
    const tKey = todayISO();

    const habits = habRes.rows.map((h) => {
      const dates = (logsByHabit.get(h.id) ?? []).sort();
      const completedSet = new Set(dates);
      const missedDates = (missesByHabit.get(h.id) ?? [])
        .filter((d) => !completedSet.has(d))
        .sort();
      const createdAt = clampCreatedDate(h.created_dt, EPOCH_START_KEY);
      return {
        id: h.id,
        title: h.title,
        pillar: h.pillar,
        xp: FIXED_HABIT_XP,
        targetDaysPerWeek: h.target_days_per_week,
        cue: h.cue || undefined,
        completedDates: dates,
        missedDates,
        createdAt,
        completedToday: dates.includes(tKey),
        missedToday: missedDates.includes(tKey),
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

      // Block cross-tenant ID collisions / IDOR attempts in a single parallel batch
      const checks: Array<[string, string[]]> = [
        ['habits', state.habits.map((h) => h.id)],
        ['workouts', state.workouts.map((w) => w.id)],
        ['goals', state.goals.map((g) => g.id)],
        ['benchmarks', state.benchmarks.map((b) => b.id)],
        ['todos', state.todos.map((t) => t.id)],
      ].filter((pair): pair is [string, string[]] => pair[1].length > 0);

      if (checks.length > 0) {
        for (const [table, ids] of checks) {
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

      const existingHabitsRes = await client.query<{ id: string; created_dt: string }>(
        `SELECT id,
                COALESCE(
                  TO_CHAR(created_date, 'YYYY-MM-DD'),
                  TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
                ) AS created_dt
         FROM habits WHERE user_id = $1`,
        [uid]
      );
      const existingHabitDates = new Map(
        existingHabitsRes.rows.map((r) => [r.id, r.created_dt])
      );

      for (const table of [
        'habit_misses',
        'habit_logs',
        'workouts',
        'goals',
        'benchmarks',
        'todos',
        'habits',
      ] as const) {
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [uid]);
      }

      if (state.habits.length > 0) {
        const defaultCreated = todayISO();
        const habitCreatedDates = state.habits.map((h) =>
          clampCreatedDate(
            h.createdAt,
            existingHabitDates.get(h.id) ?? defaultCreated
          )
        );
        await client.query(
          `INSERT INTO habits (id, user_id, title, pillar, xp, target_days_per_week, cue, sort_order, created_date)
           SELECT t.id, $2, t.title, t.pillar, t.xp, t.target_days, t.cue, t.sort_order, t.created_date
           FROM UNNEST(
             $1::text[],
             $3::text[],
             $4::text[],
             $5::int[],
             $6::int[],
             $7::text[],
             $8::int[],
             $9::date[]
           ) AS t(id, title, pillar, xp, target_days, cue, sort_order, created_date)`,
          [
            state.habits.map((h) => h.id),
            uid,
            state.habits.map((h) => h.title),
            state.habits.map((h) => h.pillar),
            state.habits.map(() => FIXED_HABIT_XP),
            state.habits.map((h) => h.targetDaysPerWeek),
            state.habits.map((h) => h.cue || null),
            state.habits.map((_, idx) => idx),
            habitCreatedDates,
          ]
        );

        const logHabitIds: string[] = [];
        const logDates: string[] = [];
        const seenLogs = new Set<string>();
        const missHabitIds: string[] = [];
        const missDates: string[] = [];
        const seenMisses = new Set<string>();
        const maxDate = tomorrowISO();

        state.habits.forEach((h, idx) => {
          const completedForHabit = new Set<string>();
          for (const dt of h.completedDates) {
            if (dt < EPOCH_START_KEY || dt > maxDate) continue;
            const key = `${h.id}:${dt}`;
            if (seenLogs.has(key)) continue;
            seenLogs.add(key);
            completedForHabit.add(dt);
            logHabitIds.push(h.id);
            logDates.push(dt);
          }

          const startFloor =
            habitCreatedDates[idx] > EPOCH_START_KEY
              ? habitCreatedDates[idx]
              : EPOCH_START_KEY;
          for (const dt of h.missedDates ?? []) {
            if (dt < startFloor || dt > maxDate || completedForHabit.has(dt)) continue;
            const key = `${h.id}:${dt}`;
            if (seenMisses.has(key)) continue;
            seenMisses.add(key);
            missHabitIds.push(h.id);
            missDates.push(dt);
          }
        });
        if (logHabitIds.length > 0) {
          await client.query(
            `INSERT INTO habit_logs (habit_id, user_id, completed_date)
             SELECT t.habit_id, $2, t.dt
             FROM UNNEST($1::text[], $3::date[]) AS t(habit_id, dt)
             ON CONFLICT DO NOTHING`,
            [logHabitIds, uid, logDates]
          );
        }
        if (missHabitIds.length > 0) {
          await client.query(
            `INSERT INTO habit_misses (habit_id, user_id, missed_date)
             SELECT t.habit_id, $2, t.dt
             FROM UNNEST($1::text[], $3::date[]) AS t(habit_id, dt)
             ON CONFLICT DO NOTHING`,
            [missHabitIds, uid, missDates]
          );
        }
      }

      const validWorkouts = state.workouts.filter(
        (w) => w.dateISO >= EPOCH_START_KEY
      );
      if (validWorkouts.length > 0) {
        await client.query(
          `INSERT INTO workouts (id, user_id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)
           SELECT t.id, $2, t.title, t.category, t.pillar, t.date_iso, t.duration_min, t.intensity, t.xp_earned, t.exercises, t.notes
           FROM UNNEST(
             $1::text[],
             $3::text[],
             $4::text[],
             $5::text[],
             $6::date[],
             $7::int[],
             $8::text[],
             $9::int[],
             $10::jsonb[],
             $11::text[]
           ) AS t(id, title, category, pillar, date_iso, duration_min, intensity, xp_earned, exercises, notes)`,
          [
            validWorkouts.map((w) => w.id),
            uid,
            validWorkouts.map((w) => w.title),
            validWorkouts.map((w) => w.category),
            validWorkouts.map((w) => w.pillar),
            validWorkouts.map((w) => w.dateISO),
            validWorkouts.map((w) => w.durationMin),
            validWorkouts.map((w) => w.intensity),
            validWorkouts.map((w) => fixedWorkoutXp(w.intensity)),
            validWorkouts.map((w) => JSON.stringify(w.exercises)),
            validWorkouts.map((w) => w.notes || null),
          ]
        );
      }

      if (state.goals.length > 0) {
        await client.query(
          `INSERT INTO goals (id, user_id, title, pillar, target_date, xp_reward, milestones, status)
           SELECT t.id, $2, t.title, t.pillar, t.target_date, t.xp_reward, t.milestones, t.status
           FROM UNNEST(
             $1::text[],
             $3::text[],
             $4::text[],
             $5::date[],
             $6::int[],
             $7::jsonb[],
             $8::text[]
           ) AS t(id, title, pillar, target_date, xp_reward, milestones, status)`,
          [
            state.goals.map((g) => g.id),
            uid,
            state.goals.map((g) => g.title),
            state.goals.map((g) => g.pillar),
            state.goals.map((g) => g.targetDate),
            state.goals.map(() => FIXED_GOAL_XP),
            state.goals.map((g) => JSON.stringify(g.milestones)),
            state.goals.map((g) =>
              g.milestones.length > 0 && g.milestones.every((m) => m.done)
                ? 'completed'
                : 'active'
            ),
          ]
        );
      }

      if (state.benchmarks.length > 0) {
        await client.query(
          `INSERT INTO benchmarks (id, user_id, pillar, metric, unit, current_value, target_value, action_step)
           SELECT t.id, $2, t.pillar, t.metric, t.unit, t.current_value, t.target_value, t.action_step
           FROM UNNEST(
             $1::text[],
             $3::text[],
             $4::text[],
             $5::text[],
             $6::double precision[],
             $7::double precision[],
             $8::text[]
           ) AS t(id, pillar, metric, unit, current_value, target_value, action_step)`,
          [
            state.benchmarks.map((b) => b.id),
            uid,
            state.benchmarks.map((b) => b.pillar),
            state.benchmarks.map((b) => b.metric),
            state.benchmarks.map((b) => b.unit),
            state.benchmarks.map((b) => b.current),
            state.benchmarks.map((b) => b.target),
            state.benchmarks.map((b) => b.actionStep),
          ]
        );
      }

      if (state.todos.length > 0) {
        await client.query(
          `INSERT INTO todos (id, user_id, title, horizon, pillar, priority, done, due_date, notes, sort_order)
           SELECT t.id, $2, t.title, t.horizon, t.pillar, t.priority, t.done, t.due_date, t.notes, t.sort_order
           FROM UNNEST(
             $1::text[],
             $3::text[],
             $4::text[],
             $5::text[],
             $6::text[],
             $7::boolean[],
             $8::date[],
             $9::text[],
             $10::int[]
           ) AS t(id, title, horizon, pillar, priority, done, due_date, notes, sort_order)`,
          [
            state.todos.map((t) => t.id),
            uid,
            state.todos.map((t) => t.title),
            state.todos.map((t) => t.horizon),
            state.todos.map((t) => t.pillar),
            state.todos.map((t) => t.priority),
            state.todos.map((t) => t.done),
            state.todos.map((t) => t.dueDate || null),
            state.todos.map((t) => t.notes || null),
            state.todos.map((_, idx) => idx),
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

apiRouter.get('/leaderboard/all', async (req: Request, res: Response) => {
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
