import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeStreakFromDates,
  dateFromKey,
  getHabitEffectiveMissDates,
  getMonthBounds,
  safeTimeZone,
  shiftMonthKey,
  toDateKeyInTimeZone,
  toMonthKeyInTimeZone,
} from '../dateUtils';
import {
  ACHIEVEMENTS,
  computePillarScores,
  detectSelfGaps,
  evaluateNonCrownBonusXp,
  getRankTitle,
} from '../scoring';
import type { Habit } from '../types';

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
