import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlayerStats } from '../types.ts';
import {
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_REFILL_DAYS,
  STREAK_FREEZE_COST,
  normalizeStreakFreezeState,
  applyStreakFreezeRefills,
  reconcileStreakWithFreezes,
  getDaysUntilNextFreezeRefill,
  purchaseStreakFreeze,
  isGapFullyBridgedByFreezes,
} from './streakFreeze.ts';
import { updateDailyStreak } from '../game/wordleLogic.ts';

function makeStats(overrides: Partial<PlayerStats> = {}): PlayerStats {
  return {
    gamesPlayed: 5,
    gamesWon: 5,
    currentStreak: 4,
    maxStreak: 4,
    lastPlayedDate: '2026-12-04',
    guessDistribution: { 1: 0, 2: 1, 3: 2, 4: 2, 5: 0, 6: 0 },
    points: 350,
    starterBonusGranted: true,
    ...overrides,
  };
}

test('normalizeStreakFreezeState initializes legacy accounts with 3 streak freezes', () => {
  assert.equal(MAX_STREAK_FREEZES, 3);
  assert.equal(STREAK_FREEZE_REFILL_DAYS, 20);
  assert.equal(STREAK_FREEZE_COST, 200);

  const legacy = makeStats({ streakFreezes: undefined });
  const normalized = normalizeStreakFreezeState(legacy);
  assert.equal(normalized.streakFreezes, 3);
  assert.deepEqual(normalized.frozenDates, []);
  assert.equal(normalized.streakFreezeRefillAnchor, undefined);
});

test('reconcileStreakWithFreezes bridges 1 to 3 missed days idempotently and preserves streak', () => {
  const base = makeStats({
    currentStreak: 5,
    lastPlayedDate: '2026-12-01',
    streakFreezes: 3,
  });

  // Missed 2026-12-02 and 2026-12-03 -> opens on 2026-12-04 (2 freezes consumed)
  const first = reconcileStreakWithFreezes(base, '2026-12-04');
  assert.equal(first.freezesConsumed, 2);
  assert.deepEqual(first.newlyFrozenDates, ['2026-12-02', '2026-12-03']);
  assert.equal(first.streakBroken, false);
  assert.equal(first.stats.currentStreak, 5);
  assert.equal(first.stats.streakFreezes, 1);
  assert.equal(first.stats.streakFreezeRefillAnchor, '2026-12-04');
  assert.deepEqual(first.stats.frozenDates, ['2026-12-02', '2026-12-03']);

  // Calling again on the same day must be 100% idempotent
  const repeat = reconcileStreakWithFreezes(first.stats, '2026-12-04');
  assert.equal(repeat.freezesConsumed, 0);
  assert.equal(repeat.stats.streakFreezes, 1);
  assert.equal(repeat.stats.currentStreak, 5);

  // Player also misses 2026-12-04 and opens on 2026-12-05 -> uses final freeze (3rd total)
  const nextDay = reconcileStreakWithFreezes(repeat.stats, '2026-12-05');
  assert.equal(nextDay.freezesConsumed, 1);
  assert.deepEqual(nextDay.newlyFrozenDates, ['2026-12-04']);
  assert.equal(nextDay.stats.streakFreezes, 0);
  assert.equal(nextDay.stats.currentStreak, 5);
  // Refill anchor from 2026-12-04 is preserved so player keeps refill progress
  assert.equal(nextDay.stats.streakFreezeRefillAnchor, '2026-12-04');
});

test('reconcileStreakWithFreezes does not waste freezes when missed days exceed available freezes', () => {
  const base = makeStats({
    currentStreak: 7,
    lastPlayedDate: '2026-12-01',
    streakFreezes: 2,
    streakFreezeRefillAnchor: '2026-11-28',
  });

  // Missed 3 days (Dec 2, 3, 4) with only 2 freezes -> streak breaks, 2 freezes preserved
  const res = reconcileStreakWithFreezes(base, '2026-12-05');
  assert.equal(res.streakBroken, true);
  assert.equal(res.freezesConsumed, 0);
  assert.equal(res.stats.currentStreak, 0);
  assert.equal(res.stats.streakFreezes, 2);
  assert.deepEqual(res.stats.frozenDates, []);
});

test('applyStreakFreezeRefills grants +1 every 20 days up to max 3 and computes exact countdown', () => {
  const base = makeStats({
    streakFreezes: 1,
    streakFreezeRefillAnchor: '2026-11-01',
  });

  // After 5 days: still 15 days left, 0 refilled
  assert.equal(getDaysUntilNextFreezeRefill(base, '2026-11-06'), 15);
  const day19 = applyStreakFreezeRefills(base, '2026-11-20');
  assert.equal(day19.refilledCount, 0);
  assert.equal(day19.stats.streakFreezes, 1);
  assert.equal(getDaysUntilNextFreezeRefill(day19.stats, '2026-11-20'), 1);

  // After exactly 20 days (Nov 21): +1 freeze -> 2/3, anchor advances to Nov 21
  const day20 = applyStreakFreezeRefills(base, '2026-11-21');
  assert.equal(day20.refilledCount, 1);
  assert.equal(day20.stats.streakFreezes, 2);
  assert.equal(day20.stats.streakFreezeRefillAnchor, '2026-11-21');
  assert.equal(getDaysUntilNextFreezeRefill(day20.stats, '2026-11-21'), 20);

  // After 45 days from Nov 1 (Dec 16): +2 freezes -> capped at 3/3, anchor cleared
  const day45 = applyStreakFreezeRefills(base, '2026-12-16');
  assert.equal(day45.refilledCount, 2);
  assert.equal(day45.stats.streakFreezes, 3);
  assert.equal(day45.stats.streakFreezeRefillAnchor, undefined);
  assert.equal(getDaysUntilNextFreezeRefill(day45.stats, '2026-12-16'), null);
});

test('purchaseStreakFreeze deducts 200 seeds, enforces max 3 capacity, and clears anchor at full', () => {
  const lowSeeds = makeStats({ points: 199, streakFreezes: 2, streakFreezeRefillAnchor: '2026-12-01' });
  const failSeeds = purchaseStreakFreeze(lowSeeds, '2026-12-06');
  assert.equal(failSeeds.ok, false);
  assert.equal(failSeeds.stats.points, 199);
  assert.equal(failSeeds.stats.streakFreezes, 2);

  const full = makeStats({ points: 500, streakFreezes: 3 });
  const failFull = purchaseStreakFreeze(full, '2026-12-06');
  assert.equal(failFull.ok, false);
  assert.equal(failFull.stats.points, 500);
  assert.equal(failFull.stats.streakFreezes, 3);

  // Buy from 1 -> 2 (preserves refill anchor)
  const oneFreeze = makeStats({ points: 450, streakFreezes: 1, streakFreezeRefillAnchor: '2026-12-01' });
  const bought1 = purchaseStreakFreeze(oneFreeze, '2026-12-06');
  assert.equal(bought1.ok, true);
  assert.equal(bought1.stats.points, 250);
  assert.equal(bought1.stats.streakFreezes, 2);
  assert.equal(bought1.stats.streakFreezeRefillAnchor, '2026-12-01');

  // Buy from 2 -> 3 (clears refill anchor)
  const bought2 = purchaseStreakFreeze(bought1.stats, '2026-12-06');
  assert.equal(bought2.ok, true);
  assert.equal(bought2.stats.points, 50);
  assert.equal(bought2.stats.streakFreezes, 3);
  assert.equal(bought2.stats.streakFreezeRefillAnchor, undefined);
});

test('updateDailyStreak extends protected streak across frozen gap and resets cleanly when unbridged', () => {
  const activeWithFreeze = makeStats({
    currentStreak: 4,
    maxStreak: 4,
    lastPlayedDate: '2026-12-04',
    streakFreezes: 2,
    completedDates: { '2026-12-04': [5] },
  });

  // Missed Dec 5, plays and wins on Dec 6 -> freeze bridges Dec 5 and streak becomes 5
  const afterFrozenWin = updateDailyStreak(activeWithFreeze, '2026-12-06', true, 3, 5);
  assert.equal(afterFrozenWin.currentStreak, 5);
  assert.equal(afterFrozenWin.maxStreak, 5);
  assert.equal(afterFrozenWin.streakFreezes, 1);
  assert.deepEqual(afterFrozenWin.frozenDates, ['2026-12-05']);
  assert.equal(isGapFullyBridgedByFreezes('2026-12-04', '2026-12-06', afterFrozenWin.frozenDates), true);

  // Now with 1 freeze left, player misses 2 days (Dec 7 & 8) and plays Dec 9 -> streak resets to 1, freeze NOT wasted
  const afterBigGap = updateDailyStreak(afterFrozenWin, '2026-12-09', true, 4, 5);
  assert.equal(afterBigGap.currentStreak, 1);
  assert.equal(afterBigGap.maxStreak, 5);
  assert.equal(afterBigGap.streakFreezes, 1);
});
