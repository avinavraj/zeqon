import { query } from '../../lib/db';
import { getPresignedUrl, isStorageConfigured } from '../../lib/storage';
import {
  DEFAULT_PILLAR_CONFIGS,
  EPOCH_START_KEY,
  FIXED_HABIT_XP,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  getMonthBounds,
  toDateKey,
  toMonthKey,
} from '../../../../shared/dateUtils';
import { evaluateAchievementStatuses } from '../../../../shared/scoring';
import type { AchievementDef, SocialLink } from '../../../../shared/types';
import {
  buildMemberStatsForUsers,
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
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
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
  const currentMonth = toMonthKey();
  const todayKey = toDateKey();
  const { start: monthStart, end: monthEnd } = getMonthBounds(currentMonth);

  const [setRes, squadRes, statsList, habitLogsRes, workoutLogsRes, monthHabRes, goalsRes, benchRes, avatarUrl] =
    await Promise.all([
      query<{ bio: string | null; social_links: unknown; daily_xp_target: number }>(
        `SELECT bio, social_links, daily_xp_target FROM user_settings WHERE user_id = $1 LIMIT 1`,
        [uid]
      ),
      query<{ name: string }>(
        `SELECT s.name
         FROM squads s
         JOIN squad_members sm ON sm.squad_id = s.id
         WHERE sm.user_id = $1
         ORDER BY sm.joined_at ASC
         LIMIT 1`,
        [uid]
      ),
      buildMemberStatsForUsers(
        [user],
        viewerId,
        ({ totalXp }) => (totalXp !== 0 ? 'Active on Zeqon' : 'Getting started')
      ),
      query<{ dt: string; cnt: number }>(
        `SELECT TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt, COUNT(*)::int AS cnt
         FROM habit_logs
         WHERE user_id = $1 AND completed_date >= GREATEST($2::date, CURRENT_DATE - INTERVAL '370 days')
         GROUP BY completed_date`,
        [uid, EPOCH_START_KEY]
      ),
      query<{ dt: string; intensity: string; category: string; duration_min: number }>(
        `SELECT TO_CHAR(date_iso, 'YYYY-MM-DD') AS dt, intensity, category, duration_min
         FROM workouts
         WHERE user_id = $1 AND date_iso >= GREATEST($2::date, CURRENT_DATE - INTERVAL '370 days')`,
        [uid, EPOCH_START_KEY]
      ),
      query<{ id: string; pillar: string; target_days_per_week: number; created_dt: string }>(
        `SELECT id, pillar, target_days_per_week,
                COALESCE(TO_CHAR(created_date, 'YYYY-MM-DD'), TO_CHAR((created_at AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD')) AS created_dt
         FROM habits
         WHERE user_id = $1 AND COALESCE(NULLIF(month_key, ''), '2026-12') = $2`,
        [uid, currentMonth]
      ),
      query<{ id: string; pillar: string; status: string; milestones: unknown }>(
        `SELECT id, pillar, status, milestones
         FROM goals
         WHERE user_id = $1 AND COALESCE(NULLIF(month_key, ''), '2026-12') = $2`,
        [uid, currentMonth]
      ),
      query<{ id: string; pillar: string; current_value: number; target_value: number }>(
        `SELECT id, pillar, current_value, target_value
         FROM benchmarks
         WHERE user_id = $1 AND COALESCE(NULLIF(month_key, ''), '2026-12') = $2`,
        [uid, currentMonth]
      ),
      user.avatar_key && isStorageConfigured()
        ? getPresignedUrl(user.avatar_key, 3600).catch(() => null)
        : Promise.resolve(null),
    ]);

  // Build anonymized daily activity map (counts & XP only — zero private titles!)
  const activityMap = new Map<string, PublicDailyActivity>();
  for (const r of habitLogsRes.rows) {
    activityMap.set(r.dt, {
      dateKey: r.dt,
      habitCount: r.cnt,
      workoutCount: 0,
      xp: r.cnt * FIXED_HABIT_XP,
    });
  }
  for (const w of workoutLogsRes.rows) {
    const existing = activityMap.get(w.dt) ?? {
      dateKey: w.dt,
      habitCount: 0,
      workoutCount: 0,
      xp: 0,
    };
    existing.workoutCount += 1;
    existing.xp += getFixedWorkoutXp(w.intensity);
    activityMap.set(w.dt, existing);
  }

  const stat = statsList[0];
  const publicPillars: Record<string, number> = {};
  if (stat?.pillarScores) {
    for (const [k, v] of Object.entries(stat.pillarScores)) {
      if (CANONICAL_PILLARS.has(k)) {
        publicPillars[k] = v;
      }
    }
  }

  // Fetch per-habit dates for accurate current-month trophy showcase
  const habitDatesRes = await query<{ habit_id: string; dt: string }>(
    `SELECT habit_id, TO_CHAR(completed_date, 'YYYY-MM-DD') AS dt
     FROM habit_logs
     WHERE user_id = $1 AND completed_date BETWEEN $2::date AND $3::date`,
    [uid, monthStart, monthEnd]
  );
  const datesByHabit = new Map<string, string[]>();
  for (const r of habitDatesRes.rows) {
    const arr = datesByHabit.get(r.habit_id) ?? [];
    arr.push(r.dt);
    datesByHabit.set(r.habit_id, arr);
  }

  const evalHabits = monthHabRes.rows.map((h) => {
    const dates = datesByHabit.get(h.id) ?? [];
    return {
      id: h.id,
      title: '',
      pillar: h.pillar,
      xp: FIXED_HABIT_XP,
      streak: 0,
      targetDaysPerWeek: h.target_days_per_week,
      completedToday: dates.includes(todayKey),
      completedDates: dates,
      history7d: [],
      createdAt: h.created_dt,
      monthKey: currentMonth,
    };
  });

  const evalWorkouts = workoutLogsRes.rows
    .filter((w) => w.dt.startsWith(currentMonth))
    .map((w, idx) => ({
      id: `w-${idx}`,
      title: '',
      category: (w.category === 'yoga' ? 'yoga' : 'calisthenics') as 'yoga' | 'calisthenics',
      pillar: 'physical',
      dateISO: w.dt,
      durationMin: Number(w.duration_min) || 0,
      intensity: (w.intensity === 'max' ? 'max' : w.intensity === 'high' ? 'high' : 'moderate') as 'moderate' | 'high' | 'max',
      xpEarned: getFixedWorkoutXp(w.intensity),
      exercises: [],
    }));

  const evalGoals = goalsRes.rows.map((g) => {
    const ms = Array.isArray(g.milestones)
      ? (g.milestones as Array<{ done?: boolean }>).map((m, i) => ({
          id: `m-${i}`,
          title: '',
          done: Boolean(m?.done),
        }))
      : [];
    const doneAll = ms.length > 0 && ms.every((m) => m.done);
    return {
      id: g.id,
      title: '',
      pillar: g.pillar,
      targetDate: todayKey,
      xpReward: 150,
      milestones: ms,
      status: (doneAll ? 'completed' : 'active') as 'active' | 'completed',
    };
  });

  const evalBenchmarks = benchRes.rows.map((b) => ({
    id: b.id,
    pillar: b.pillar,
    metric: '',
    unit: '',
    current: Number(b.current_value) || 0,
    target: Number(b.target_value) || 1,
    actionStep: '',
  }));

  const todayEntry = activityMap.get(todayKey);
  const statuses = evaluateAchievementStatuses({
    habits: evalHabits,
    workouts: evalWorkouts,
    goals: evalGoals,
    benchmarks: evalBenchmarks,
    userStreak: stat?.streakDays ?? 0,
    userXp: stat?.totalXp ?? 0,
    todayXp: todayEntry?.xp ?? 0,
    dailyXpTarget: setRes.rows[0]?.daily_xp_target ?? 240,
    detectedGapCount: 99,
    squadRank: 99,
    pillarCount: Object.keys(DEFAULT_PILLAR_CONFIGS).length,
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
    bio: setRes.rows[0]?.bio ?? '',
    socialLinks: sanitizePublicSocialLinks(setRes.rows[0]?.social_links),
    squadName: squadRes.rows[0]?.name ?? null,
    joinedAt: user.created_at,
    isCurrentUser: user.id === viewerId,
    totalXp: stat?.totalXp ?? 0,
    monthlyXp: stat?.monthlyXp ?? 0,
    weeklyXp: stat?.weeklyXp ?? 0,
    streakDays: stat?.streakDays ?? 0,
    habitRatePct: stat?.habitRatePct ?? 0,
    pillarScores: publicPillars,
    dailyActivity: Array.from(activityMap.values()),
    unlockedTrophies,
    totalTrophyCount: statuses.length,
  };
}
