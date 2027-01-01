import { query } from '../../lib/db';
import { getPresignedUrl, isStorageConfigured } from '../../lib/storage';
import {
  DEFAULT_PILLAR_CONFIGS,
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  addDaysToKey,
  dateFromKey,
  getRolling7Days,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
} from '../../../../shared/dateUtils';
import {
  computeUserXpSnapshot,
  evaluateAchievementStatuses,
} from '../../../../shared/xpEngine';
import type {
  AchievementDef,
  Goal,
  SelfGapBenchmark,
  SocialLink,
  WorkoutSession,
} from '../../../../shared/types';
import {
  clampEpochDate,
  type LeaderboardUserRow,
} from '../leaderboard/leaderboard.service';

export interface PublicDailyActivity {
  dateKey: string;
  habitCount: number;
  workoutCount: number;
  xp: number;
}

export interface PublicUnlockedTrophy {
  id: string;
  title: string;
  description: string;
  rarity: AchievementDef['rarity'];
  category: AchievementDef['category'];
  xpBonus: number;
}

export interface PublicProfileData {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  bio: string;
  socialLinks: SocialLink[];
  squadName: string | null;
  joinedAt: string;
  isCurrentUser: boolean;
  totalXp: number;
  monthlyXp: number;
  weeklyXp: number;
  streakDays: number;
  habitRatePct: number;
  pillarScores: Record<string, number>;
  dailyActivity: PublicDailyActivity[];
  unlockedTrophies: PublicUnlockedTrophy[];
  totalTrophyCount: number;
}

const CANONICAL_PILLARS = new Set(Object.keys(DEFAULT_PILLAR_CONFIGS));

function sanitizePublicSocialLinks(raw: unknown): SocialLink[] {
  if (!Array.isArray(raw)) return [];
  const clean: SocialLink[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const label = String((item as { label?: unknown }).label ?? '').trim().slice(0, 24);
    const url = String((item as { url?: unknown }).url ?? '').trim();
    if (!label || !url) continue;
    try {
      const parsed = new URL(url);
      if (
        parsed.protocol === 'https:' &&
        !parsed.username &&
        !parsed.password &&
        parsed.hostname !== 'localhost' &&
        parsed.hostname.includes('.')
      ) {
        clean.push({ label, url: parsed.toString() });
      }
    } catch {
      // skip invalid URLs
    }
  }
  return clean;
}

export async function getPublicProfileByHandle(
  rawHandle: string,
  viewerId: string
): Promise<PublicProfileData | null> {
  const normalizedHandle = `@${rawHandle.trim().toLowerCase().replace(/^@+/, '')}`;
  const userRes = await query<LeaderboardUserRow & { created_at: string }>(
    `SELECT id, display_name, handle, avatar_key, created_at
     FROM users
     WHERE LOWER(handle) = $1
     LIMIT 1`,
    [normalizedHandle]
  );
  const user = userRes.rows[0];
  if (!user) return null;

  const uid = user.id;
  const now = new Date();

  // Single parallel pass — zero duplicate DB queries or double S3 presign calls
  const [
    setRes,
    squadRes,
    habRes,
    logRes,
    missRes,
    floorRes,
    shieldRes,
    urgeRes,
    focusRes,
    woRes,
    goalsRes,
    benchRes,
    avatarUrl,
  ] = await Promise.all([
    query<{
      bio: string | null;
      social_links: unknown;
      daily_xp_target: number;
      active_pillars: unknown;
      pillar_configs: Record<string, unknown>;
      timezone: string | null;
    }>(
      `SELECT bio, social_links, daily_xp_target, active_pillars, pillar_configs, timezone
       FROM user_settings WHERE user_id = $1 LIMIT 1`,
      [uid]
    ),
    query<{ id: string; name: string }>(
      `SELECT s.id, s.name
       FROM squads s
       JOIN squad_members sm ON sm.squad_id = s.id
       WHERE sm.user_id = $1
       ORDER BY sm.joined_at ASC
       LIMIT 1`,
      [uid]
    ),
    query<{
      id: string;
      pillar: string;
      target_days_per_week: number;
      created_dt: string;
      month_key: string;
      lineage_id: string | null;
    }>(
      `SELECT id, pillar, target_days_per_week,
              COALESCE(
                TO_CHAR(created_date, 'YYYY-MM-DD'),
                TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')
              ) AS created_dt,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key,
              lineage_id
       FROM habits WHERE user_id = $1`,
      [uid, EPOCH_MONTH_KEY]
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
    query<{ habit_id: string; dt: string }>(
      `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
       FROM habit_floor_logs WHERE user_id = $1 AND completed_date >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{ habit_id: string; dt: string }>(
      `SELECT habit_id, TO_CHAR(shield_date, 'YYYY-MM-DD') AS dt
       FROM habit_shield_logs WHERE user_id = $1 AND shield_date >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{ dt: string }>(
      `SELECT TO_CHAR(date_key, 'YYYY-MM-DD') AS dt
       FROM urge_surfs WHERE user_id = $1 AND date_key >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{ duration_min: number; dt: string }>(
      `SELECT duration_min, TO_CHAR(date_key, 'YYYY-MM-DD') AS dt
       FROM focus_sessions WHERE user_id = $1 AND date_key >= $2`,
      [uid, EPOCH_START_KEY]
    ),
    query<{
      id: string;
      pillar: string;
      category: string;
      intensity: string;
      duration_min: number;
      dt: string;
    }>(
      `SELECT id, pillar, category, intensity, duration_min,
              TO_CHAR(date_iso, 'YYYY-MM-DD') AS dt
       FROM workouts WHERE user_id = $1 AND date_iso >= $2 ORDER BY date_iso DESC`,
      [uid, EPOCH_START_KEY]
    ),
    query<{
      id: string;
      pillar: string;
      target_dt: string | null;
      status: string;
      milestones: unknown;
      month_key: string;
    }>(
      `SELECT id, pillar, TO_CHAR(target_date, 'YYYY-MM-DD') AS target_dt, status,
              COALESCE(
                (SELECT jsonb_agg(jsonb_build_object('id', m->'id', 'done', m->'done'))
                 FROM jsonb_array_elements(COALESCE(milestones, '[]'::jsonb)) AS m),
                '[]'::jsonb
              ) AS milestones,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key
       FROM goals WHERE user_id = $1`,
      [uid, EPOCH_MONTH_KEY]
    ),
    query<{
      id: string;
      pillar: string;
      current_value: number;
      target_value: number;
      month_key: string;
    }>(
      `SELECT id, pillar, current_value, target_value,
              COALESCE(NULLIF(month_key, ''), $2) AS month_key
       FROM benchmarks WHERE user_id = $1`,
      [uid, EPOCH_MONTH_KEY]
    ),
    user.avatar_key && isStorageConfigured()
      ? getPresignedUrl(user.avatar_key, 21600).catch(() => null)
      : Promise.resolve(null),
  ]);

  const userSet = setRes.rows[0];
  const todayKey = toDateKeyInTimeZone(now, userSet?.timezone);
  const currentMonth = toMonthKeyInTimeZone(now, userSet?.timezone);
  const userToday = dateFromKey(todayKey);
  const rolling = getRolling7Days(userToday);
  const weekKeys = new Set(rolling.map((d) => d.key));
  const heatmapCutoffKey = addDaysToKey(todayKey, -370);

  const activityMap = new Map<string, PublicDailyActivity>();
  const groupByHabit = (rows: Array<{ habit_id: string; dt: string }>) => {
    const map = new Map<string, string[]>();
    for (const r of rows) {
      const arr = map.get(r.habit_id);
      if (arr) arr.push(r.dt);
      else map.set(r.habit_id, [r.dt]);
    }
    return map;
  };
  const addActivity = (dt: string, patch: { habit?: number; workout?: number; xp: number }) => {
    if (dt < heatmapCutoffKey) return;
    const existing = activityMap.get(dt) ?? {
      dateKey: dt,
      habitCount: 0,
      workoutCount: 0,
      xp: 0,
    };
    existing.habitCount += patch.habit ?? 0;
    existing.workoutCount += patch.workout ?? 0;
    existing.xp += patch.xp;
    activityMap.set(dt, existing);
  };

  const logsByHabit = groupByHabit(logRes.rows);
  const missesByHabit = groupByHabit(missRes.rows);
  const floorsByHabit = groupByHabit(floorRes.rows);
  const shieldsByHabit = groupByHabit(shieldRes.rows);

  for (const r of logRes.rows) addActivity(r.dt, { habit: 1, xp: FIXED_HABIT_XP });
  for (const r of floorRes.rows) addActivity(r.dt, { habit: 1, xp: FIXED_HABIT_FLOOR_XP });
  for (const u of urgeRes.rows) addActivity(u.dt, { xp: FIXED_URGE_SURF_XP });
  for (const f of focusRes.rows) addActivity(f.dt, { xp: getFixedFocusXp(f.duration_min) });

  const workouts: WorkoutSession[] = woRes.rows.map((w) => {
    const xpEarned = getFixedWorkoutXp(w.intensity);
    addActivity(w.dt, { workout: 1, xp: xpEarned });
    return {
      id: w.id,
      title: '',
      category: (w.category === 'yoga' ? 'yoga' : 'calisthenics') as 'yoga' | 'calisthenics',
      pillar: w.pillar || 'physical',
      dateISO: w.dt,
      durationMin: Number(w.duration_min) || 0,
      intensity: (w.intensity === 'max' || w.intensity === 'peak' ? w.intensity : w.intensity === 'high' ? 'high' : 'moderate') as WorkoutSession['intensity'],
      xpEarned,
      exercises: [],
    };
  });

  const allGoals: Goal[] = goalsRes.rows.map((g) => {
    const ms = Array.isArray(g.milestones)
      ? (g.milestones as Array<{ id?: string; done?: boolean }>).map((m, i) => ({
          id: String(m?.id || `m-${i}`),
          title: '',
          done: Boolean(m?.done),
        }))
      : [];
    const doneAll = ms.length > 0 && ms.every((m) => m.done);
    return {
      id: g.id,
      title: '',
      pillar: g.pillar,
      targetDate: g.target_dt || todayKey,
      xpReward: FIXED_GOAL_XP,
      milestones: ms,
      status: doneAll ? 'completed' : 'active',
      monthKey: g.month_key || EPOCH_MONTH_KEY,
    };
  });

  const allBenchmarks: SelfGapBenchmark[] = benchRes.rows.map((b) => ({
    id: b.id,
    pillar: b.pillar,
    metric: '',
    unit: '',
    current: Number(b.current_value) || 0,
    target: Number(b.target_value) || 1,
    actionStep: '',
    monthKey: b.month_key || EPOCH_MONTH_KEY,
  }));

  const pillarConfigCount =
    userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
      ? Object.keys(userSet.pillar_configs).length
      : 0;
  const pillarCount = Math.max(1, pillarConfigCount > 0 ? pillarConfigCount : 6);
  const dailyXpTarget = Math.max(1, userSet?.daily_xp_target ?? 240);

  const snap = computeUserXpSnapshot({
    habits: habRes.rows.map((h) => ({
      id: h.id,
      title: '',
      pillar: h.pillar,
      targetDaysPerWeek: h.target_days_per_week ?? 6,
      createdAt: clampEpochDate(h.created_dt, EPOCH_START_KEY, todayKey),
      monthKey: h.month_key || EPOCH_MONTH_KEY,
      lineageId: h.lineage_id,
      completedDates: logsByHabit.get(h.id) ?? [],
      floorDates: floorsByHabit.get(h.id) ?? [],
      shieldDates: shieldsByHabit.get(h.id) ?? [],
      missedDates: missesByHabit.get(h.id) ?? [],
    })),
    workouts,
    goals: allGoals,
    benchmarks: allBenchmarks,
    urgeDates: urgeRes.rows.map((u) => u.dt),
    focusSessions: focusRes.rows.map((f) => ({
      dateKey: f.dt,
      durationMin: f.duration_min,
    })),
    todayKey,
    monthKey: currentMonth,
    userTodayDate: userToday,
    rollingDays: rolling,
    weekKeys,
    dailyXpTarget,
    pillarCount,
    activePillars: Array.isArray(userSet?.active_pillars)
      ? (userSet.active_pillars as string[])
      : undefined,
    pillarIds: Array.from(CANONICAL_PILLARS),
  });

  const squadRow = squadRes.rows[0] ?? null;
  const achievementBonusXp = snap.baseTotalXp > 0 ? snap.nonCrownBonusXp : 0;
  const totalXp = snap.baseTotalXp + achievementBonusXp;
  const monthlyXp = snap.baseMonthlyXp;
  const weeklyXp = snap.weeklyXp;
  const streakDays = snap.streakDays;
  const habitRatePct = snap.habitRatePct;

  const publicPillars: Record<string, number> = {};
  for (const [k, v] of Object.entries(snap.pillarScores)) {
    if (CANONICAL_PILLARS.has(k)) {
      publicPillars[k] = v;
    }
  }

  const statuses = evaluateAchievementStatuses({
    habits: snap.allHabits,
    workouts,
    goals: allGoals,
    benchmarks: allBenchmarks,
    userStreak: snap.streakDays,
    userXp: snap.baseTotalXp,
    todayXp: snap.todayXp,
    dailyXpTarget,
    detectedGapCount: snap.detectedGaps.length,
    squadRank: 99,
    pillarCount,
  });

  const unlockedTrophies: PublicUnlockedTrophy[] = statuses
    .filter((s) => s.unlocked)
    .map(({ def }) => ({
      id: def.id,
      title: def.title,
      description: def.description,
      rarity: def.rarity,
      category: def.category,
      xpBonus: def.xpBonus,
    }));

  return {
    id: user.id,
    displayName: user.display_name,
    handle: user.handle,
    avatarUrl,
    bio: userSet?.bio ?? '',
    socialLinks: sanitizePublicSocialLinks(userSet?.social_links),
    squadName: squadRow?.name ?? null,
    joinedAt: user.created_at,
    isCurrentUser: user.id === viewerId,
    totalXp,
    monthlyXp,
    weeklyXp,
    streakDays,
    habitRatePct,
    pillarScores: publicPillars,
    dailyActivity: Array.from(activityMap.values()),
    unlockedTrophies,
    totalTrophyCount: statuses.length,
  };
}
