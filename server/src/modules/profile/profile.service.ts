import { query } from '../../lib/db';
import { getPresignedUrl, isStorageConfigured } from '../../lib/storage';
import {
  DEFAULT_PILLAR_CONFIGS,
  EPOCH_MONTH_KEY,
  EPOCH_START_KEY,
  FIXED_GOAL_XP,
  FIXED_HABIT_FLOOR_XP,
  FIXED_HABIT_MISS_XP,
  FIXED_HABIT_XP,
  FIXED_MILESTONE_XP,
  FIXED_URGE_SURF_XP,
  getFixedFocusXp,
  getFixedWorkoutXp,
} from '../../../../shared/constants';
import {
  computeStreakFromDates,
  dateFromKey,
  getHabitEffectiveMissDates,
  getMonthBounds,
  getRolling7Days,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
} from '../../../../shared/dateUtils';
import {
  computePillarScores,
  detectSelfGaps,
  evaluateAchievementStatuses,
  evaluateNonCrownBonusXp,
} from '../../../../shared/scoring';
import type {
  AchievementDef,
  Goal,
  Habit,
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
      pillar_configs: Record<string, unknown>;
      timezone: string | null;
    }>(
      `SELECT bio, social_links, daily_xp_target, pillar_configs, timezone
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
      status: string;
      milestones: unknown;
      month_key: string;
    }>(
      `SELECT id, pillar, status, milestones,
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
  const windowDays = Math.max(1, weekKeys.size);
  const heatmapCutoffDate = new Date(userToday);
  heatmapCutoffDate.setDate(heatmapCutoffDate.getDate() - 370);
  const heatmapCutoffKey = toDateKeyInTimeZone(heatmapCutoffDate, userSet?.timezone);

  const logsByHabit = new Map<string, string[]>();
  const activityMap = new Map<string, PublicDailyActivity>();
  for (const r of logRes.rows) {
    const arr = logsByHabit.get(r.habit_id);
    if (arr) arr.push(r.dt);
    else logsByHabit.set(r.habit_id, [r.dt]);

    if (r.dt >= heatmapCutoffKey) {
      const existing = activityMap.get(r.dt) ?? {
        dateKey: r.dt,
        habitCount: 0,
        workoutCount: 0,
        xp: 0,
      };
      existing.habitCount += 1;
      existing.xp += FIXED_HABIT_XP;
      activityMap.set(r.dt, existing);
    }
  }

  const missesByHabit = new Map<string, string[]>();
  for (const r of missRes.rows) {
    const arr = missesByHabit.get(r.habit_id);
    if (arr) arr.push(r.dt);
    else missesByHabit.set(r.habit_id, [r.dt]);
  }

  const floorsByHabit = new Map<string, string[]>();
  for (const r of floorRes.rows) {
    const arr = floorsByHabit.get(r.habit_id);
    if (arr) arr.push(r.dt);
    else floorsByHabit.set(r.habit_id, [r.dt]);
  }

  const shieldsByHabit = new Map<string, string[]>();
  for (const r of shieldRes.rows) {
    const arr = shieldsByHabit.get(r.habit_id);
    if (arr) arr.push(r.dt);
    else shieldsByHabit.set(r.habit_id, [r.dt]);
  }

  const datesByLineage = new Map<string, Set<string>>();
  for (const h of habRes.rows) {
    const lin = h.lineage_id || h.id;
    const set = datesByLineage.get(lin) ?? new Set<string>();
    for (const dt of logsByHabit.get(h.id) ?? []) {
      if (dt >= EPOCH_START_KEY) set.add(dt);
    }
    for (const dt of floorsByHabit.get(h.id) ?? []) {
      if (dt >= EPOCH_START_KEY) set.add(dt);
    }
    for (const dt of shieldsByHabit.get(h.id) ?? []) {
      if (dt >= EPOCH_START_KEY) set.add(dt);
    }
    datesByLineage.set(lin, set);
  }

  const allDates: string[] = [];
  let habitTotalXp = 0;
  let habitMonthXp = 0;
  let habitWeekXp = 0;
  let todayHabitXp = 0;
  let weekChecks = 0;

  const allHabits: Habit[] = habRes.rows.map((h) => {
    const completed = (logsByHabit.get(h.id) ?? []).filter(
      (d) => d >= EPOCH_START_KEY
    );
    const floorDates = (floorsByHabit.get(h.id) ?? []).filter(
      (d) => d >= EPOCH_START_KEY
    );
    const shieldDates = (shieldsByHabit.get(h.id) ?? []).filter(
      (d) => d >= EPOCH_START_KEY
    );
    const explicitMisses = (missesByHabit.get(h.id) ?? []).filter(
      (d) => d >= EPOCH_START_KEY
    );
    const createdAt = clampEpochDate(h.created_dt, EPOCH_START_KEY, todayKey);
    const monthKey = h.month_key || EPOCH_MONTH_KEY;
    const { start: monthStart, end: monthEnd } = getMonthBounds(monthKey);
    const lineageId = h.lineage_id || h.id;
    const lineageDates = Array.from(datesByLineage.get(lineageId) ?? completed);
    const effectiveMisses = getHabitEffectiveMissDates({
      completedDates: completed,
      missedDates: explicitMisses,
      floorDates,
      shieldDates,
      createdAt,
      monthKey,
      todayKey,
    });

    if (monthKey === currentMonth) {
      if (completed.includes(todayKey)) todayHabitXp += FIXED_HABIT_XP;
      else if (floorDates.includes(todayKey)) todayHabitXp += FIXED_HABIT_FLOOR_XP;
      if (effectiveMisses.includes(todayKey)) todayHabitXp -= FIXED_HABIT_MISS_XP;
    }

    for (const dt of completed) {
      if (dt < monthStart || dt > monthEnd) continue;
      allDates.push(dt);
      habitTotalXp += FIXED_HABIT_XP;
      if (dt.startsWith(currentMonth)) habitMonthXp += FIXED_HABIT_XP;
      if (weekKeys.has(dt)) {
        habitWeekXp += FIXED_HABIT_XP;
        weekChecks++;
      }
    }

    for (const dt of floorDates) {
      if (dt < monthStart || dt > monthEnd) continue;
      allDates.push(dt);
      habitTotalXp += FIXED_HABIT_FLOOR_XP;
      if (dt.startsWith(currentMonth)) habitMonthXp += FIXED_HABIT_FLOOR_XP;
      if (weekKeys.has(dt)) {
        habitWeekXp += FIXED_HABIT_FLOOR_XP;
        weekChecks++;
      }
      if (dt >= heatmapCutoffKey) {
        const existing = activityMap.get(dt) ?? {
          dateKey: dt,
          habitCount: 0,
          workoutCount: 0,
          xp: 0,
        };
        existing.habitCount += 1;
        existing.xp += FIXED_HABIT_FLOOR_XP;
        activityMap.set(dt, existing);
      }
    }

    for (const dt of shieldDates) {
      if (dt < monthStart || dt > monthEnd) continue;
      allDates.push(dt);
    }

    for (const dt of effectiveMisses) {
      habitTotalXp -= FIXED_HABIT_MISS_XP;
      if (dt.startsWith(currentMonth)) habitMonthXp -= FIXED_HABIT_MISS_XP;
      if (weekKeys.has(dt)) habitWeekXp -= FIXED_HABIT_MISS_XP;
    }

    return {
      id: h.id,
      title: '',
      pillar: h.pillar,
      xp: FIXED_HABIT_XP,
      streak: computeStreakFromDates(lineageDates, userToday),
      targetDaysPerWeek: h.target_days_per_week ?? 6,
      completedToday: completed.includes(todayKey),
      floorToday: floorDates.includes(todayKey),
      shieldToday: shieldDates.includes(todayKey),
      missedToday: effectiveMisses.includes(todayKey),
      completedDates: completed,
      floorDates,
      shieldDates,
      missedDates: explicitMisses,
      createdAt,
      monthKey,
      lineageId,
      history7d: rolling.map((d) => completed.includes(d.key) || floorDates.includes(d.key)),
    };
  });

  const currentHabits = allHabits.filter((h) => h.monthKey === currentMonth);

  const workouts: WorkoutSession[] = woRes.rows.map((w) => {
    const xpEarned = getFixedWorkoutXp(w.intensity);
    if (w.dt >= heatmapCutoffKey) {
      const existing = activityMap.get(w.dt) ?? {
        dateKey: w.dt,
        habitCount: 0,
        workoutCount: 0,
        xp: 0,
      };
      existing.workoutCount += 1;
      existing.xp += xpEarned;
      activityMap.set(w.dt, existing);
    }
    return {
      id: w.id,
      title: '',
      category: (w.category === 'yoga' ? 'yoga' : 'calisthenics') as 'yoga' | 'calisthenics',
      pillar: w.pillar || 'physical',
      dateISO: w.dt,
      durationMin: Number(w.duration_min) || 0,
      intensity: (w.intensity === 'max' ? 'max' : w.intensity === 'high' ? 'high' : 'moderate') as 'moderate' | 'high' | 'max',
      xpEarned,
      exercises: [],
    };
  });

  const workoutTotalXp = workouts.reduce((s, w) => s + w.xpEarned, 0);
  const workoutMonthXp = workouts
    .filter((w) => w.dateISO.startsWith(currentMonth))
    .reduce((s, w) => s + w.xpEarned, 0);
  const workoutWeekXp = workouts
    .filter((w) => weekKeys.has(w.dateISO))
    .reduce((s, w) => s + w.xpEarned, 0);
  const todayWorkoutXp = workouts
    .filter((w) => w.dateISO === todayKey)
    .reduce((s, w) => s + w.xpEarned, 0);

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
      targetDate: todayKey,
      xpReward: FIXED_GOAL_XP,
      milestones: ms,
      status: doneAll ? 'completed' : 'active',
      monthKey: g.month_key || EPOCH_MONTH_KEY,
    };
  });

  const goalXp = allGoals.reduce((s, g) => {
    const doneCount = g.milestones.filter((x) => x.done).length;
    return (
      s +
      doneCount * FIXED_MILESTONE_XP +
      (g.status === 'completed' ? FIXED_GOAL_XP : 0)
    );
  }, 0);
  const goalMonthXp = allGoals
    .filter((g) => g.monthKey === currentMonth)
    .reduce((s, g) => {
      const doneCount = g.milestones.filter((x) => x.done).length;
      return (
        s +
        doneCount * FIXED_MILESTONE_XP +
        (g.status === 'completed' ? FIXED_GOAL_XP : 0)
      );
    }, 0);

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
  const currentBenchmarks = allBenchmarks.filter((b) => b.monthKey === currentMonth);

  let urgeTotalXp = 0;
  let urgeMonthXp = 0;
  let urgeWeekXp = 0;
  let todayUrgeXp = 0;
  for (const u of urgeRes.rows) {
    urgeTotalXp += FIXED_URGE_SURF_XP;
    if (u.dt.startsWith(currentMonth)) urgeMonthXp += FIXED_URGE_SURF_XP;
    if (weekKeys.has(u.dt)) urgeWeekXp += FIXED_URGE_SURF_XP;
    if (u.dt === todayKey) todayUrgeXp += FIXED_URGE_SURF_XP;
    if (u.dt >= heatmapCutoffKey) {
      const existing = activityMap.get(u.dt) ?? {
        dateKey: u.dt,
        habitCount: 0,
        workoutCount: 0,
        xp: 0,
      };
      existing.xp += FIXED_URGE_SURF_XP;
      activityMap.set(u.dt, existing);
    }
  }

  let focusTotalXp = 0;
  let focusMonthXp = 0;
  let focusWeekXp = 0;
  let todayFocusXp = 0;
  for (const f of focusRes.rows) {
    const fxp = getFixedFocusXp(f.duration_min);
    focusTotalXp += fxp;
    if (f.dt.startsWith(currentMonth)) focusMonthXp += fxp;
    if (weekKeys.has(f.dt)) focusWeekXp += fxp;
    if (f.dt === todayKey) todayFocusXp += fxp;
    if (f.dt >= heatmapCutoffKey) {
      const existing = activityMap.get(f.dt) ?? {
        dateKey: f.dt,
        habitCount: 0,
        workoutCount: 0,
        xp: 0,
      };
      existing.xp += fxp;
      activityMap.set(f.dt, existing);
    }
  }

  const baseTotalXp = habitTotalXp + workoutTotalXp + goalXp + urgeTotalXp + focusTotalXp;
  const baseMonthlyXp = habitMonthXp + workoutMonthXp + goalMonthXp + urgeMonthXp + focusMonthXp;
  const weeklyXp = habitWeekXp + workoutWeekXp + urgeWeekXp + focusWeekXp;
  const todayXp = todayHabitXp + todayWorkoutXp + todayUrgeXp + todayFocusXp;
  const streakDays = computeStreakFromDates(allDates, userToday);

  const currentWorkouts = workouts.filter((w) => w.dateISO.startsWith(currentMonth));
  const currentGoals = allGoals.filter((g) => g.monthKey === currentMonth);

  const detectedGaps = detectSelfGaps({
    habits: currentHabits,
    benchmarks: currentBenchmarks,
    workouts,
    goals: currentGoals,
    weekKeys,
    windowDays,
  });

  const pillarConfigCount =
    userSet?.pillar_configs && typeof userSet.pillar_configs === 'object'
      ? Object.keys(userSet.pillar_configs).length
      : 0;
  const pillarCount = Math.max(1, pillarConfigCount > 0 ? pillarConfigCount : 6);
  const dailyXpTarget = Math.max(1, userSet?.daily_xp_target ?? 240);

  // Evaluate lifetime achievements against all-time history so month rollover never wipes earned trophies/XP
  const nonCrownBonus = evaluateNonCrownBonusXp({
    habits: allHabits,
    workouts,
    goals: allGoals,
    benchmarks: allBenchmarks,
    userStreak: streakDays,
    userXp: baseTotalXp,
    todayXp,
    dailyXpTarget,
    detectedGapCount: detectedGaps.length,
    pillarCount,
  });

  const squadRow = squadRes.rows[0] ?? null;
  const achievementBonusXp = baseTotalXp > 0 ? nonCrownBonus : 0;
  const totalXp = baseTotalXp + achievementBonusXp;
  const monthlyXp = baseMonthlyXp;
  const habitRatePct =
    currentHabits.length > 0
      ? Math.min(
          100,
          Math.round((weekChecks / (currentHabits.length * windowDays)) * 100)
        )
      : 0;

  const rawPillarScores = computePillarScores({
    pillarIds: Array.from(CANONICAL_PILLARS),
    habits: currentHabits,
    benchmarks: currentBenchmarks,
    workouts,
    weekKeys,
    windowDays,
  });

  const publicPillars: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawPillarScores)) {
    if (CANONICAL_PILLARS.has(k)) {
      publicPillars[k] = v;
    }
  }

  const statuses = evaluateAchievementStatuses({
    habits: allHabits,
    workouts,
    goals: allGoals,
    benchmarks: allBenchmarks,
    userStreak: streakDays,
    userXp: baseTotalXp,
    todayXp,
    dailyXpTarget,
    detectedGapCount: detectedGaps.length,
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
