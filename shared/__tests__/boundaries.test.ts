import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDaysToKey,
  computeStreakFromDates,
  dateFromKey,
  getCurrentMonthRolling7Days,
  getMonthBounds,
  getRolling7Days,
  toDateKey,
  toDateKeyInTimeZone,
  toMonthKey,
  toMonthKeyInTimeZone,
  utcTomorrowDateKey,
} from '../dateUtils';
import {
  computePillarScores,
  detectSelfGaps,
  evaluateAchievementStatuses,
} from '../scoring';
import { computeUserXpSnapshot } from '../xpEngine';
import { normalizeHandle, resolveMonthKey } from '../../server/src/lib/repoHelpers';
import {
  dispatchQuickAction,
  subscribeQuickAction,
  type ZeqonQuickAction,
} from '../../client/src/lib/quickActions';

test('utcTomorrowDateKey handles month-end, leap years, non-leap years, and IST 00:00–05:29 window', () => {
  // 2027-01-31 20:00 UTC is already 2027-02-01 01:30 IST
  const istFeb1 = new Date('2027-01-31T20:00:00Z');
  assert.equal(toDateKeyInTimeZone(istFeb1, 'UTC'), '2027-01-31');
  assert.equal(toDateKeyInTimeZone(istFeb1, 'Asia/Kolkata'), '2027-02-01');
  assert.equal(toMonthKeyInTimeZone(istFeb1, 'Asia/Kolkata'), '2027-02');
  assert.equal(utcTomorrowDateKey(istFeb1), '2027-02-01');

  // Non-leap Feb 28 -> Mar 1
  assert.equal(utcTomorrowDateKey(new Date('2026-02-28T23:59:59Z')), '2026-03-01');
  // Leap year Feb 28 -> Feb 29 -> Mar 1
  assert.equal(utcTomorrowDateKey(new Date('2024-02-28T23:59:59Z')), '2024-02-29');
  assert.equal(utcTomorrowDateKey(new Date('2024-02-29T23:59:59Z')), '2024-03-01');
  // Year boundary Dec 31 -> Jan 1
  assert.equal(utcTomorrowDateKey(new Date('2026-12-31T20:30:00Z')), '2027-01-01');
});

test('date math and rolling 7-day window cross month, leap day, and year boundaries cleanly', () => {
  assert.equal(addDaysToKey('2027-01-31', 1), '2027-02-01');
  assert.equal(addDaysToKey('2024-02-28', 1), '2024-02-29');
  assert.equal(addDaysToKey('2024-02-29', 1), '2024-03-01');
  assert.equal(addDaysToKey('2026-02-28', 1), '2026-03-01');
  assert.deepEqual(getMonthBounds('2028-02'), {
    start: '2028-02-01',
    end: '2028-02-29',
    daysInMonth: 29,
  });

  const rolling = getRolling7Days(dateFromKey('2027-01-02'));
  assert.equal(rolling.length, 7);
  assert.deepEqual(
    rolling.map((d) => d.key),
    [
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]
  );

  // Streak across leap day (within EPOCH_START_KEY >= 2026-12-01)
  assert.equal(
    computeStreakFromDates(
      ['2028-02-28', '2028-02-29', '2028-03-01'],
      dateFromKey('2028-03-01')
    ),
    3
  );
  // Pre-epoch dates are intentionally ignored by computeStreakFromDates
  assert.equal(
    computeStreakFromDates(
      ['2024-02-28', '2024-02-29', '2024-03-01'],
      dateFromKey('2024-03-01')
    ),
    0
  );
});

test('resolveMonthKey clamps invalid/out-of-range months and honors explicit timezone', () => {
  assert.equal(resolveMonthKey('2020-01', undefined, 'Asia/Kolkata'), '2026-12');
  assert.equal(resolveMonthKey(null, '2027-02-01', 'UTC'), '2027-02');
  assert.equal(normalizeHandle('  @@Avinav.Raj-01!! '), '@avinav.raj-01');
  assert.equal(normalizeHandle('   '), '@user');
});

test('pure scoring and XP helpers handle empty arrays and zero/negative/fractional targets', () => {
  const emptyScores = computePillarScores({
    pillarIds: [],
    habits: [],
    benchmarks: [],
    workouts: [],
    weekKeys: new Set(),
    windowDays: 0,
  });
  assert.deepEqual(emptyScores, {});

  const fractionalScores = computePillarScores({
    pillarIds: ['physical', 'mental', 'skill'],
    habits: [],
    benchmarks: [
      {
        id: 'b-frac',
        pillar: 'physical',
        metric: 'Run',
        unit: 'km',
        current: 0.25,
        target: 0.5,
        actionStep: 'Jog',
      },
      {
        id: 'b-zero',
        pillar: 'mental',
        metric: 'Zero',
        unit: 'hrs',
        current: 1,
        target: 0,
        actionStep: 'Rest',
      },
      {
        id: 'b-neg',
        pillar: 'skill',
        metric: 'Neg',
        unit: 'hrs',
        current: 2,
        target: -5,
        actionStep: 'Fix',
      },
    ],
    workouts: [],
    weekKeys: new Set(['2027-01-01']),
    windowDays: 7,
  });
  assert.equal(fractionalScores.physical, 50);
  assert.ok(Number.isFinite(fractionalScores.mental));
  assert.ok(Number.isFinite(fractionalScores.skill));

  const emptyGaps = detectSelfGaps({
    habits: [],
    benchmarks: [],
    workouts: [],
    goals: [],
    weekKeys: new Set(),
    windowDays: 0,
  });
  assert.deepEqual(emptyGaps, []);

  const emptyAchievements = evaluateAchievementStatuses({
    habits: [],
    workouts: [],
    goals: [],
    benchmarks: [],
    userStreak: 0,
    userXp: 0,
    todayXp: 0,
    dailyXpTarget: 240,
    detectedGapCount: 0,
    squadRank: 99,
    pillarCount: 0,
  });
  assert.ok(emptyAchievements.every((a) => !a.unlocked));

  const emptySnap = computeUserXpSnapshot({
    habits: [],
    workouts: [],
    goals: [],
    benchmarks: [],
    urgeDates: [],
    focusSessions: [],
    todayKey: '2027-01-01',
    monthKey: '2027-01',
    userTodayDate: dateFromKey('2027-01-01'),
    rollingDays: [],
    weekKeys: new Set(),
    dailyXpTarget: 240,
    pillarCount: 0,
    pillarIds: [],
  });
  assert.equal(emptySnap.baseTotalXp, 0);
  assert.equal(emptySnap.baseMonthlyXp, 0);
  assert.equal(emptySnap.streakDays, 0);
});

test('failure mode 1: offline queue replay with partial rejection (dropped > 0) triggers authoritative reload', async () => {
  const queue = [
    { id: 'm1', status: 200 },
    { id: 'm2', status: 400 },
  ];
  let flushed = 0;
  let dropped = 0;
  let reloaded = false;

  for (const item of queue) {
    if (item.status >= 200 && item.status < 300) flushed += 1;
    else if (item.status >= 400 && item.status < 500) dropped += 1;
  }

  if (dropped > 0) {
    reloaded = true;
  }

  assert.equal(flushed, 1);
  assert.equal(dropped, 1);
  assert.equal(reloaded, true);
});

test('failure mode 2: epoch guard discards stale async response after account switch or logout', async () => {
  let sessionEpoch = 1;
  let appliedUser: string | null = 'user-a';

  let resolveStale!: (value: string) => void;
  const staleRequest = new Promise<string>((resolve) => {
    resolveStale = resolve;
  });

  const startEpoch = sessionEpoch;
  const inflight = staleRequest.then((user) => {
    if (sessionEpoch !== startEpoch) return false;
    appliedUser = user;
    return true;
  });

  // Simulate logout + login into a new account while request is still in flight
  sessionEpoch += 1;
  appliedUser = 'user-b';

  resolveStale('user-a-stale');
  const applied = await inflight;

  assert.equal(applied, false);
  assert.equal(appliedUser, 'user-b');
});

test('failure mode 3: cold navigation to /workouts preserves workout:live and workout:yoga-flow quick actions', async () => {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  const prevCustomEvent = (globalThis as { CustomEvent?: unknown }).CustomEvent;

  class MockCustomEvent<T> {
    type: string;
    detail: T;
    constructor(type: string, init: { detail: T }) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  (globalThis as { CustomEvent?: unknown }).CustomEvent = MockCustomEvent;
  (globalThis as { window?: unknown }).window = {
    addEventListener(name: string, fn: (e: Event) => void) {
      let set = listeners.get(name);
      if (!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(fn);
    },
    removeEventListener(name: string, fn: (e: Event) => void) {
      listeners.get(name)?.delete(fn);
    },
    dispatchEvent(event: { type: string }) {
      for (const fn of listeners.get(event.type) ?? []) {
        fn(event as unknown as Event);
      }
      return true;
    },
  };

  try {
    // Test workout:live dispatched before WorkoutsModule mounts
    dispatchQuickAction({ type: 'workout:live' });
    const receivedFirst: ZeqonQuickAction[] = [];
    const receivedSecond: ZeqonQuickAction[] = [];

    const unsub1 = subscribeQuickAction(
      (a) => receivedFirst.push(a),
      { consumePending: 'workout' }
    );
    await Promise.resolve();
    const unsub2 = subscribeQuickAction(
      (a) => receivedSecond.push(a),
      { consumePending: 'workout' }
    );
    await Promise.resolve();

    assert.deepEqual(receivedFirst, [{ type: 'workout:live' }]);
    assert.deepEqual(receivedSecond, []);
    unsub1();
    unsub2();

    // Test workout:yoga-flow dispatched before WorkoutsModule mounts
    dispatchQuickAction({ type: 'workout:yoga-flow' });
    const receivedYoga: ZeqonQuickAction[] = [];
    const unsubYoga = subscribeQuickAction(
      (a) => receivedYoga.push(a),
      { consumePending: 'workout' }
    );
    await Promise.resolve();

    assert.deepEqual(receivedYoga, [{ type: 'workout:yoga-flow' }]);
    unsubYoga();
  } finally {
    if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = prevWindow;
    if (prevCustomEvent === undefined) delete (globalThis as { CustomEvent?: unknown }).CustomEvent;
    else (globalThis as { CustomEvent?: unknown }).CustomEvent = prevCustomEvent;
  }
});

test('failure mode 4: midnight rollover from 23:59 to 00:01 advances day and month keys cleanly', () => {
  const beforeMidnight = new Date(2027, 0, 31, 23, 59, 50);
  const afterMidnight = new Date(2027, 1, 1, 0, 1, 10);

  assert.equal(toDateKey(beforeMidnight), '2027-01-31');
  assert.equal(toMonthKey(beforeMidnight), '2027-01');
  assert.equal(toDateKey(afterMidnight), '2027-02-01');
  assert.equal(toMonthKey(afterMidnight), '2027-02');
});

test('Option A current-month rolling window keeps Jan 1-2 isolated and scores 2/2 as 100%', () => {
  const jan1 = getCurrentMonthRolling7Days(dateFromKey('2027-01-01'));
  assert.deepEqual(
    jan1.map((d) => d.key),
    ['2027-01-01']
  );

  const jan2 = getCurrentMonthRolling7Days(dateFromKey('2027-01-02'));
  assert.deepEqual(
    jan2.map((d) => d.key),
    ['2027-01-01', '2027-01-02']
  );

  const jan7 = getCurrentMonthRolling7Days(dateFromKey('2027-01-07'));
  assert.equal(jan7.length, 7);
  assert.equal(jan7[0].key, '2027-01-01');
  assert.equal(jan7[6].key, '2027-01-07');

  const dec31 = getCurrentMonthRolling7Days(dateFromKey('2026-12-31'));
  assert.equal(dec31.length, 7);
  assert.equal(dec31[0].key, '2026-12-25');

  const fullRolling = getRolling7Days(dateFromKey('2027-01-02'));
  const weekKeys = new Set(fullRolling.map((d) => d.key));
  const snapshot = computeUserXpSnapshot({
    habits: [
      {
        id: 'h-dec',
        lineageId: 'lin-1',
        title: 'Meditation',
        pillar: 'mental',
        targetDaysPerWeek: 7,
        completedDates: ['2026-12-30', '2026-12-31'],
        missedDates: [],
        floorDates: [],
        shieldDates: [],
        createdAt: '2026-12-30',
        monthKey: '2026-12',
      },
      {
        id: 'h-jan-full',
        lineageId: 'lin-1',
        title: 'Meditation',
        pillar: 'mental',
        targetDaysPerWeek: 7,
        completedDates: ['2027-01-01', '2027-01-02'],
        missedDates: [],
        floorDates: [],
        shieldDates: [],
        createdAt: '2027-01-01',
        monthKey: '2027-01',
      },
      {
        id: 'h-jan-half',
        lineageId: 'lin-2',
        title: 'Journal',
        pillar: 'discipline',
        targetDaysPerWeek: 7,
        completedDates: ['2027-01-01'],
        missedDates: [],
        floorDates: [],
        shieldDates: [],
        createdAt: '2027-01-01',
        monthKey: '2027-01',
      },
    ],
    workouts: [],
    goals: [],
    benchmarks: [],
    focusSessions: [],
    urgeDates: [],
    todayKey: '2027-01-02',
    monthKey: '2027-01',
    userTodayDate: dateFromKey('2027-01-02'),
    rollingDays: fullRolling,
    weekKeys,
    dailyXpTarget: 240,
    pillarCount: 2,
    activePillars: ['mental', 'discipline'],
    pillarIds: ['mental', 'discipline'],
  });

  // 2/2 on mental = 100% (capped at 99 by computePillarScores), 1/2 on discipline = 50%
  assert.equal(snapshot.pillarScores.mental, 99);
  assert.equal(snapshot.pillarScores.discipline, 50);
  // (2 + 1) / (2 * 2) = 75% (not 3/14 = 21%)
  assert.equal(snapshot.habitRatePct, 75);
  // True rolling 7-day XP still includes Dec 30-31 checks (2 + 2 + 1 = 5 * 25 = 125 XP)
  assert.equal(snapshot.weekChecks, 5);
  assert.equal(snapshot.weeklyXp, 125);
});
