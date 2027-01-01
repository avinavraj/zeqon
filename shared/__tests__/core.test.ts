import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIXED_FOCUS_MAX_XP,
  FIXED_FOCUS_MIN_XP,
  getFixedFocusXp,
} from '../constants';
import {
  computeStreakFromDates,
  dateFromKey,
  formatTime12h,
  getHabitEffectiveMissDates,
  getMonthBounds,
  parseMonthKey,
  safeTimeZone,
  shiftMonthKey,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
} from '../dateUtils';
import {
  ACHIEVEMENTS,
  computeAvailableShields,
  computeCorrelationInsights,
  computePillarScores,
  detectSelfGaps,
  evaluateAchievementStatuses,
  evaluateNonCrownBonusXp,
  getRankTitle,
} from '../scoring';
import { computeE1Rm, computeUserXpSnapshot } from '../xpEngine';
import { normalizeRateLimitIp } from '../../server/src/middleware/security';
import { strictNumber, validIdParam } from '../../server/src/lib/validationHelpers';
import { resolveMonthKey } from '../../server/src/lib/repoHelpers';
import type { Goal, Habit } from '../types';

test('shiftMonthKey crosses year boundaries cleanly', () => {
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2027-01', -1), '2026-12');
  assert.equal(shiftMonthKey('2026-06', -6), '2025-12');
});

test('getMonthBounds computes leap and standard month ends', () => {
  assert.deepEqual(getMonthBounds('2026-12'), {
    start: '2026-12-01',
    end: '2026-12-31',
    daysInMonth: 31,
  });
  assert.deepEqual(getMonthBounds('2024-02'), {
    start: '2024-02-01',
    end: '2024-02-29',
    daysInMonth: 29,
  });
  assert.deepEqual(getMonthBounds('2026-02'), {
    start: '2026-02-01',
    end: '2026-02-28',
    daysInMonth: 28,
  });
});

test('getHabitEffectiveMissDates clamps strictly within its own month', () => {
  const misses = getHabitEffectiveMissDates({
    completedDates: ['2026-12-26', '2026-12-28'],
    missedDates: [],
    createdAt: '2026-12-25',
    monthKey: '2026-12',
    todayKey: '2026-12-28',
  });
  assert.deepEqual(misses, ['2026-12-25', '2026-12-27']);

  // Future month never generates missed days
  const futureMisses = getHabitEffectiveMissDates({
    completedDates: [],
    missedDates: [],
    createdAt: '2026-12-25',
    monthKey: '2027-01',
    todayKey: '2026-12-28',
  });
  assert.deepEqual(futureMisses, []);
});

test('computeStreakFromDates handles empty and contiguous dates across year boundary', () => {
  assert.equal(computeStreakFromDates([]), 0);
  assert.equal(
    computeStreakFromDates(['2026-12-30', '2026-12-31', '2027-01-01'], new Date('2027-01-01T12:00:00')),
    3
  );
});

test('ACHIEVEMENTS have unique IDs and valid definitions', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  assert.equal(ids.length, new Set(ids).size, 'Duplicate achievement IDs found');
  assert.ok(ACHIEVEMENTS.length >= 50);
  for (const def of ACHIEVEMENTS) {
    assert.ok(def.xpBonus > 0);
  }
});

test('getRankTitle progresses monotonically through all 8 tiers', () => {
  assert.equal(getRankTitle(0).tier, 'Initiate');
  assert.equal(getRankTitle(1200).tier, 'Momentum');
  assert.equal(getRankTitle(2400).tier, 'Kinetic');
  assert.equal(getRankTitle(4000).tier, 'Vanguard');
  assert.equal(getRankTitle(6000).tier, 'Vanguard Prime');
  assert.equal(getRankTitle(8500).tier, 'Apex');
  assert.equal(getRankTitle(11500).tier, 'Apex Sovereign');
  assert.equal(getRankTitle(15000).tier, 'Legend');
});

test('computePillarScores and detectSelfGaps behave deterministically', () => {
  const habit: Habit = {
    id: 'h1',
    title: 'Walk',
    pillar: 'physical',
    xp: 25,
    streak: 2,
    targetDaysPerWeek: 6,
    completedToday: true,
    completedDates: ['2026-12-27', '2026-12-28'],
    history7d: [false, false, false, false, false, true, true],
    monthKey: '2026-12',
  };
  const weekKeys = new Set(['2026-12-27', '2026-12-28']);
  const scores = computePillarScores({
    pillarIds: ['physical', 'mental'],
    habits: [habit],
    benchmarks: [],
    workouts: [],
    weekKeys,
    windowDays: 7,
  });
  assert.ok(scores.physical > 0);
  assert.equal(scores.mental, 0);

  const gaps = detectSelfGaps({
    habits: [habit],
    benchmarks: [],
    workouts: [],
    weekKeys,
    windowDays: 7,
  });
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].pillar, 'physical');
});

test('evaluateNonCrownBonusXp returns 0 for users with 0 base XP', () => {
  const bonus = evaluateNonCrownBonusXp({
    habits: [],
    workouts: [],
    goals: [],
    benchmarks: [],
    userStreak: 0,
    userXp: 0,
    todayXp: 0,
    dailyXpTarget: 240,
    detectedGapCount: 0,
    pillarCount: 5,
  });
  assert.equal(bonus, 0);
});

test('timezone helpers handle UTC vs IST day/month rollover and invalid zones', () => {
  // 2026-12-31 20:00 UTC is already 2027-01-01 01:30 in Asia/Kolkata (+05:30)
  const instant = new Date('2026-12-31T20:00:00Z');
  assert.equal(safeTimeZone('Asia/Kolkata'), 'Asia/Kolkata');
  assert.equal(safeTimeZone('Invalid/Zone'), null);
  assert.equal(toDateKeyInTimeZone(instant, 'UTC'), '2026-12-31');
  assert.equal(toMonthKeyInTimeZone(instant, 'UTC'), '2026-12');
  assert.equal(toDateKeyInTimeZone(instant, 'Asia/Kolkata'), '2027-01-01');
  assert.equal(toMonthKeyInTimeZone(instant, 'Asia/Kolkata'), '2027-01');
  const parsed = dateFromKey('2027-01-01');
  assert.equal(parsed.getFullYear(), 2027);
  assert.equal(parsed.getMonth(), 0);
  assert.equal(parsed.getDate(), 1);
});

test('getHabitEffectiveMissDates excludes floorDates and shieldDates', () => {
  const misses = getHabitEffectiveMissDates({
    completedDates: ['2026-12-25'],
    floorDates: ['2026-12-26'],
    shieldDates: ['2026-12-27'],
    missedDates: ['2026-12-26', '2026-12-27'],
    createdAt: '2026-12-25',
    monthKey: '2026-12',
    todayKey: '2026-12-29',
  });
  assert.deepEqual(misses, ['2026-12-28']);
});

test('detectSelfGaps flags stalling goals, break triggers, and dynamic workout pillar', () => {
  const breakHabit: Habit = {
    id: 'hb1',
    title: 'No late scrolling',
    pillar: 'discipline',
    habitType: 'break',
    xp: 25,
    streak: 1,
    targetDaysPerWeek: 7,
    completedToday: false,
    completedDates: [],
    history7d: [false, false, false, false, false, false, false],
    monthKey: '2026-12',
    triggers: [
      { id: 't1', habitId: 'hb1', dateKey: '2026-12-27', mood: 'bored', createdAt: '2026-12-27T22:00:00Z' },
      { id: 't2', habitId: 'hb1', dateKey: '2026-12-28', mood: 'bored', createdAt: '2026-12-28T22:00:00Z' },
    ],
  };
  const atRiskGoal: Goal = {
    id: 'g1',
    title: 'Ship v2',
    pillar: 'business',
    targetDate: '2026-12-31',
    xpReward: 150,
    status: 'active',
    milestones: [
      { id: 'm1', title: 'Spec', done: false },
      { id: 'm2', title: 'Build', done: false },
    ],
    monthKey: '2026-12',
  };
  const gaps = detectSelfGaps({
    habits: [breakHabit],
    benchmarks: [],
    workouts: [
      {
        id: 'w1',
        title: 'Flow',
        category: 'yoga',
        pillar: 'custom-body',
        dateISO: '2026-12-24',
        durationMin: 30,
        intensity: 'moderate',
        xpEarned: 60,
        exercises: [],
      },
    ],
    goals: [atRiskGoal],
    activePillars: ['custom-body', 'discipline'],
    weekKeys: new Set(['2026-12-27', '2026-12-28']),
    windowDays: 7,
    nowMs: new Date('2026-12-29T12:00:00Z').getTime(),
  });
  assert.ok(gaps.some((g) => g.source === 'trigger'));
  assert.ok(gaps.some((g) => g.source === 'goal' && g.entityId === 'g1'));
  const woGap = gaps.find((g) => g.source === 'workout');
  assert.equal(woGap?.pillar, 'custom-body');
});

test('computeAvailableShields caps at 2 earned and subtracts used', () => {
  const h: Habit = {
    id: 'h1',
    title: 'Read',
    pillar: 'skill',
    xp: 25,
    streak: 21,
    targetDaysPerWeek: 7,
    completedToday: true,
    completedDates: [],
    shieldDates: ['2026-12-20'],
    history7d: [true, true, true, true, true, true, true],
    monthKey: '2026-12',
  };
  assert.deepEqual(computeAvailableShields([h], '2026-12'), {
    earned: 2,
    used: 1,
    available: 1,
  });
});

test('computeCorrelationInsights detects sleep delta', () => {
  const h: Habit = {
    id: 'h1',
    title: 'Deep work',
    pillar: 'productivity',
    xp: 25,
    streak: 2,
    targetDaysPerWeek: 7,
    completedToday: true,
    completedDates: ['2026-12-27'],
    history7d: [false, false, false, false, false, true, false],
    monthKey: '2026-12',
  };
  const insights = computeCorrelationInsights({
    habits: [h],
    workouts: [],
    calibrations: [
      { dateKey: '2026-12-27', sleepHours: 8, eveningEnergy: 4 },
      { dateKey: '2026-12-28', sleepHours: 5, eveningEnergy: 2 },
    ],
  });
  assert.ok(insights.some((i) => i.id === 'corr-sleep' && i.deltaPct === 100));
  assert.ok(insights.some((i) => i.id === 'corr-energy'));
});

test('getFixedFocusXp clamps cleanly across bounds', () => {
  assert.equal(getFixedFocusXp(1), FIXED_FOCUS_MIN_XP);
  assert.equal(getFixedFocusXp(25), 20);
  assert.equal(getFixedFocusXp(50), 40);
  assert.equal(getFixedFocusXp(300), FIXED_FOCUS_MAX_XP);
});

test('getRankTitle handles NaN and negative XP safely', () => {
  assert.deepEqual(getRankTitle(Number.NaN), {
    tier: 'Initiate',
    level: 1,
    nextLevelXp: 400,
    levelProgressPct: 0,
  });
  assert.equal(getRankTitle(-50).level, 1);
  assert.equal(getRankTitle(-50).levelProgressPct, 0);
});

test('detectSelfGaps uses latest workout date regardless of sort order', () => {
  const gaps = detectSelfGaps({
    habits: [],
    benchmarks: [],
    workouts: [
      {
        id: 'w-old',
        title: 'Old backfill',
        category: 'calisthenics',
        pillar: 'physical',
        dateISO: '2026-12-21',
        durationMin: 30,
        intensity: 'moderate',
        xpEarned: 60,
        exercises: [],
      },
      {
        id: 'w-new',
        title: 'Today session',
        category: 'calisthenics',
        pillar: 'physical',
        dateISO: '2026-12-29',
        durationMin: 40,
        intensity: 'high',
        xpEarned: 80,
        exercises: [],
      },
    ],
    weekKeys: new Set(['2026-12-29']),
    windowDays: 7,
    nowMs: new Date('2026-12-29T12:00:00').getTime(),
  });
  assert.ok(!gaps.some((g) => g.id === 'leak-wo-gap'));
});

test('computePillarScores clamps negative benchmark values to 0', () => {
  const scores = computePillarScores({
    pillarIds: ['business'],
    habits: [],
    benchmarks: [
      {
        id: 'b1',
        pillar: 'business',
        metric: 'MRR',
        unit: '$',
        current: -500,
        target: 1000,
        actionStep: 'Ship',
      },
    ],
    workouts: [],
    weekKeys: new Set(['2026-12-29']),
    windowDays: 7,
  });
  assert.equal(scores.business, 0);
});

test('achievements survive month rollover without double-counting carried lineages', () => {
  const decHabits: Habit[] = Array.from({ length: 5 }, (_, i) => ({
    id: `dec-${i}`,
    lineageId: `lin-${i}`,
    title: `Habit ${i}`,
    pillar: 'discipline',
    xp: 25,
    streak: 5,
    targetDaysPerWeek: 7,
    completedToday: false,
    completedDates: ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'],
    history7d: [false, false, true, true, true, true, true],
    monthKey: '2026-12',
  }));
  const janHabits: Habit[] = Array.from({ length: 5 }, (_, i) => ({
    id: `jan-${i}`,
    lineageId: `lin-${i}`,
    title: `Habit ${i}`,
    pillar: 'discipline',
    xp: 25,
    streak: 6,
    targetDaysPerWeek: 7,
    completedToday: true,
    completedDates: ['2027-01-01'],
    history7d: [false, false, true, true, true, true, true],
    monthKey: '2027-01',
  }));
  const all = [...decHabits, ...janHabits];
  const statuses = evaluateAchievementStatuses({
    habits: all,
    workouts: [],
    goals: [],
    benchmarks: [],
    userStreak: 6,
    userXp: 750,
    todayXp: 125,
    dailyXpTarget: 240,
    detectedGapCount: 0,
    squadRank: 99,
    pillarCount: 6,
  });
  const byId = new Map(statuses.map((s) => [s.def.id, s]));
  // 5 carried lineages must NOT falsely unlock 10-habit Sheet Architect
  assert.equal(byId.get('ach-sheet-architect')?.unlocked, false);
  // 25 Dec checks + 5 Jan checks = 30 total keeps Steady Hands unlocked across rollover
  assert.equal(byId.get('ach-checks-25')?.unlocked, true);
  // Jan 100% completion unlocks Clean Sweep despite old Dec rows having completedToday: false
  assert.equal(byId.get('ach-clean-sweep')?.unlocked, true);
});

test('computeE1Rm rounds consistently and handles invalid inputs', () => {
  assert.equal(computeE1Rm(100, 10), 133.3);
  assert.equal(computeE1Rm(0, 10), 0);
  assert.equal(computeE1Rm(80, 0), 0);
  assert.equal(computeE1Rm(Number.NaN, 5), 0);
});

test('computeUserXpSnapshot keeps monthlyXp isolated from lifetime trophies', () => {
  const snap = computeUserXpSnapshot({
    habits: [
      {
        id: 'h-dec',
        title: 'Pushups',
        pillar: 'physical',
        createdAt: '2026-12-29',
        monthKey: '2026-12',
        lineageId: 'lin-push',
        completedDates: ['2026-12-29', '2026-12-30', '2026-12-31'],
      },
      {
        id: 'h-jan',
        title: 'Pushups',
        pillar: 'physical',
        createdAt: '2027-01-01',
        monthKey: '2027-01',
        lineageId: 'lin-push',
        completedDates: ['2027-01-01'],
      },
    ],
    workouts: [
      {
        id: 'w-jan',
        title: 'Morning Flow',
        category: 'yoga',
        pillar: 'physical',
        dateISO: '2027-01-01',
        durationMin: 30,
        intensity: 'high',
        xpEarned: 85,
        exercises: [],
      },
    ],
    goals: [],
    benchmarks: [],
    urgeDates: [],
    focusSessions: [],
    todayKey: '2027-01-01',
    monthKey: '2027-01',
    userTodayDate: new Date(2027, 0, 1),
    rollingDays: [{ key: '2026-12-31' }, { key: '2027-01-01' }],
    weekKeys: new Set(['2026-12-31', '2027-01-01']),
    dailyXpTarget: 240,
    pillarCount: 6,
    pillarIds: ['physical'],
  });
  // Monthly XP is strictly Jan activity (1 habit check = 25 + 1 high workout = 85 = 110)
  assert.equal(snap.baseMonthlyXp, 110);
  // Lifetime non-crown XP includes December checks AND lifetime trophy bonuses
  assert.ok(snap.nonCrownXp > snap.baseTotalXp);
  assert.equal(snap.streakDays, 4);
});

test('normalizeRateLimitIp canonicalizes IPv6 compression, padding, and IPv4-mapped addresses', () => {
  assert.equal(
    normalizeRateLimitIp('2001:db8::a:1'),
    '2001:0db8:0000:0000::/64'
  );
  assert.equal(
    normalizeRateLimitIp('2001:0DB8:0000:0000:0000:0000:000b:0001'),
    '2001:0db8:0000:0000::/64'
  );
  assert.equal(normalizeRateLimitIp('::ffff:192.0.2.1'), '192.0.2.1');
  assert.equal(
    normalizeRateLimitIp('2001:db8:1:2::99'),
    '2001:0db8:0001:0002::/64'
  );
});

test('validIdParam rejects prototype keys and resolveMonthKey rejects invalid months', () => {
  assert.equal(validIdParam('__proto__'), null);
  assert.equal(validIdParam('constructor'), null);
  assert.equal(validIdParam('prototype'), null);
  assert.equal(validIdParam('hab-1234'), 'hab-1234');
  assert.notEqual(resolveMonthKey('2027-00'), '2027-00');
  assert.notEqual(resolveMonthKey('2027-13'), '2027-13');
});

test('dateUtils rejects impossible times and handles ISO createdAt timestamps', () => {
  assert.equal(formatTime12h('25:99'), '');
  assert.equal(formatTime12h('00:05'), '12:05 AM');
  assert.equal(formatTime12h('13:30'), '1:30 PM');
  const parsedBad = parseMonthKey('2026-99');
  assert.ok(parsedBad.getMonth() >= 0 && parsedBad.getMonth() <= 11);
  const misses = getHabitEffectiveMissDates({
    createdAt: '2026-12-27T08:00:00.000Z',
    monthKey: '2026-12',
    todayKey: '2026-12-30',
    completedDates: ['2026-12-27', '2026-12-29'],
  });
  assert.deepEqual(misses, ['2026-12-28']);
});

test('future-month habits do not strip Clean Sweep or Halfway Clean trophies', () => {
  const janHabit: Habit = {
    id: 'jan-1',
    lineageId: 'lin-1',
    title: 'Meditate',
    pillar: 'mental',
    xp: 25,
    streak: 1,
    targetDaysPerWeek: 7,
    completedToday: true,
    completedDates: ['2027-01-01'],
    history7d: [true],
    monthKey: '2027-01',
  };
  const febHabit: Habit = {
    id: 'feb-1',
    lineageId: 'lin-1',
    title: 'Meditate',
    pillar: 'mental',
    xp: 25,
    streak: 1,
    targetDaysPerWeek: 7,
    completedToday: false,
    completedDates: [],
    history7d: [false],
    monthKey: '2027-02',
  };
  const statuses = evaluateAchievementStatuses({
    habits: [janHabit, febHabit],
    workouts: [],
    goals: [],
    benchmarks: [],
    userStreak: 1,
    userXp: 25,
    todayXp: 25,
    dailyXpTarget: 240,
    detectedGapCount: 0,
    squadRank: 99,
    pillarCount: 6,
    currentMonthKey: '2027-01',
  });
  const byId = new Map(statuses.map((s) => [s.def.id, s]));
  assert.equal(byId.get('ach-clean-sweep')?.unlocked, true);
  assert.equal(byId.get('ach-halfway-today')?.unlocked, true);
});

test('getFixedFocusXp handles 0 cleanly and computePillarScores ignores stale workouts', () => {
  assert.equal(getFixedFocusXp(0), FIXED_FOCUS_MIN_XP);
  assert.equal(getFixedFocusXp(Number.NaN), 20);
  const scores = computePillarScores({
    pillarIds: ['physical'],
    habits: [],
    benchmarks: [],
    workouts: [
      {
        id: 'w-old',
        title: 'Old',
        category: 'calisthenics',
        pillar: 'physical',
        dateISO: '2026-12-21',
        durationMin: 30,
        intensity: 'high',
        xpEarned: 85,
        exercises: [],
      },
    ],
    weekKeys: new Set(['2027-01-01']),
    windowDays: 7,
  });
  assert.equal(scores.physical, 0);
});

test('strictNumber rejects empty strings, booleans, null, and arrays while accepting finite numbers', () => {
  const schema = strictNumber({ int: true, min: 1, max: 100 });
  assert.equal(schema.safeParse(42).success, true);
  assert.equal(schema.safeParse('42').success, true);
  assert.equal(schema.safeParse('').success, false);
  assert.equal(schema.safeParse('   ').success, false);
  assert.equal(schema.safeParse(null).success, false);
  assert.equal(schema.safeParse(false).success, false);
  assert.equal(schema.safeParse(true).success, false);
  assert.equal(schema.safeParse([]).success, false);
  assert.equal(schema.safeParse(42.5).success, false);
});
