import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_LAUNCH_DATE_KEY,
  isPlayablePuzzleDate,
  formatJalaliDateLabel,
  applyArchivePuzzleCompletion,
} from './archivePuzzle.ts';
import { buildPersianCalendarMonth, gregorianToJalaliParts } from './streakCalendar.ts';
import { PlayerStats } from '../types.ts';

test('isPlayablePuzzleDate enforces launch date lower bound and today upper bound', () => {
  assert.equal(isPlayablePuzzleDate('2025-12-31', '2026-12-04'), false);
  assert.equal(isPlayablePuzzleDate(GAME_LAUNCH_DATE_KEY, '2026-12-04'), true);
  assert.equal(isPlayablePuzzleDate('2026-06-15', '2026-12-04'), true);
  assert.equal(isPlayablePuzzleDate('2026-12-04', '2026-12-04'), true);
  assert.equal(isPlayablePuzzleDate('2026-12-05', '2026-12-04'), false);
  assert.equal(isPlayablePuzzleDate('not-a-date', '2026-12-04'), false);
});

test('buildPersianCalendarMonth marks days before launch date as unplayable', () => {
  const launchJalali = gregorianToJalaliParts(GAME_LAUNCH_DATE_KEY); // 1404-10-11
  const month = buildPersianCalendarMonth(launchJalali.year, launchJalali.month, '2026-12-04', {});
  const preLaunchDay = month.days.find((d) => d.dateKey === '2025-12-31');
  const launchDay = month.days.find((d) => d.dateKey === GAME_LAUNCH_DATE_KEY);

  assert.ok(preLaunchDay);
  assert.equal(preLaunchDay.isBeforeLaunch, true);
  assert.equal(preLaunchDay.isPlayable, false);

  assert.ok(launchDay);
  assert.equal(launchDay.isBeforeLaunch, false);
  assert.equal(launchDay.isPlayable, true);
});

test('applyArchivePuzzleCompletion records past win and seeds without breaking active daily streak', () => {
  const initial: PlayerStats = {
    gamesPlayed: 10,
    gamesWon: 9,
    currentStreak: 5,
    maxStreak: 5,
    points: 80,
    starterBonusGranted: true,
    guessDistribution: { 1: 1, 2: 2, 3: 3, 4: 2, 5: 1, 6: 0 },
    lastPlayedDate: '2026-12-04',
    completedDates: { '2026-12-04': [5] },
  };

  // Winning a past puzzle updates completedDates + seeds + totals, preserves currentStreak & lastPlayedDate
  const afterWin = applyArchivePuzzleCompletion(initial, '2026-11-20', true, 2, 5);
  assert.equal(afterWin.gamesPlayed, 11);
  assert.equal(afterWin.gamesWon, 10);
  assert.equal(afterWin.currentStreak, 5);
  assert.equal(afterWin.lastPlayedDate, '2026-12-04');
  assert.deepEqual(afterWin.completedDates?.['2026-11-20'], [5]);
  assert.ok((afterWin.points || 0) > 80);

  // Re-submitting same won archive length does not farm extra seeds
  const duplicateWin = applyArchivePuzzleCompletion(afterWin, '2026-11-20', true, 1, 5);
  assert.equal(duplicateWin.points, afterWin.points);
  assert.equal(duplicateWin.gamesWon, afterWin.gamesWon);

  // Losing a past puzzle NEVER resets the player's active daily streak
  const afterLoss = applyArchivePuzzleCompletion(afterWin, '2026-11-19', false, 6, 4);
  assert.equal(afterLoss.currentStreak, 5);
  assert.equal(afterLoss.lastPlayedDate, '2026-12-04');
  assert.equal(afterLoss.gamesPlayed, 12);
  assert.equal(afterLoss.gamesWon, 10);
});

test('formatJalaliDateLabel formats ISO dates to Persian Jalali labels', () => {
  const label = formatJalaliDateLabel('2026-01-01');
  assert.ok(label.includes('دی'));
  assert.ok(label.includes('۱۴۰۴'));
});
