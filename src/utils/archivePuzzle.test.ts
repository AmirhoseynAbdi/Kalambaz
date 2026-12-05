import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_LAUNCH_DATE_KEY,
  isPlayablePuzzleDate,
  formatJalaliDateLabel,
  applyArchivePuzzleCompletion,
} from './archivePuzzle.ts';
import {
  buildPersianCalendarMonth,
  computeWinningStreakRuns,
  getEffectiveCompletedDates,
  gregorianToJalaliParts,
} from './streakCalendar.ts';
import { computeFriendStreakState, extractUserCompletedDateSet } from './friendStreaks.ts';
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

test('applyArchivePuzzleCompletion NEVER affects daily streaks, calendar streak runs, or friend streaks', () => {
  const initial: PlayerStats = {
    gamesPlayed: 10,
    gamesWon: 9,
    currentStreak: 1,
    maxStreak: 2,
    points: 80,
    starterBonusGranted: true,
    guessDistribution: { 1: 1, 2: 2, 3: 3, 4: 2, 5: 1, 6: 0 },
    lastPlayedDate: '2026-12-04',
    completedDates: { '2026-12-04': [5] },
  };

  // Win yesterday & 2 days ago via Archive
  const afterArchive1 = applyArchivePuzzleCompletion(initial, '2026-12-03', true, 2, 5);
  const afterArchive2 = applyArchivePuzzleCompletion(afterArchive1, '2026-12-02', true, 3, 5);

  // Totals & points & archiveCompletedDates updated
  assert.equal(afterArchive2.gamesPlayed, 12);
  assert.equal(afterArchive2.gamesWon, 11);
  assert.deepEqual(afterArchive2.archiveCompletedDates?.['2026-12-03'], [5]);
  assert.deepEqual(afterArchive2.archiveCompletedDates?.['2026-12-02'], [5]);
  assert.ok((afterArchive2.points || 0) > 80);

  // Live streak fields completely untouched!
  assert.equal(afterArchive2.currentStreak, 1);
  assert.equal(afterArchive2.maxStreak, 2);
  assert.equal(afterArchive2.lastPlayedDate, '2026-12-04');
  assert.deepEqual(afterArchive2.completedDates, { '2026-12-04': [5] });

  // Calendar streak runs ONLY count live completedDates (still 1 day, NOT 3!)
  const liveMap = getEffectiveCompletedDates(afterArchive2);
  const runs = computeWinningStreakRuns(liveMap);
  assert.equal(runs.longestWinningStreak, 1);
  assert.equal(runs.totalWonDays, 1);

  // Friend streaks ONLY count live completedDates (still 1 day, NOT 3!)
  const myLiveDates = extractUserCompletedDateSet(afterArchive2);
  const friendLiveDates = new Set(['2026-12-02', '2026-12-03', '2026-12-04']);
  const friendStreak = computeFriendStreakState({
    myDates: myLiveDates,
    friendDates: friendLiveDates,
    todayKey: '2026-12-04',
  });
  assert.equal(friendStreak.currentStreak, 1);

  // Re-submitting same won archive length does not farm extra seeds
  const duplicateWin = applyArchivePuzzleCompletion(afterArchive2, '2026-12-03', true, 1, 5);
  assert.equal(duplicateWin.points, afterArchive2.points);
  assert.equal(duplicateWin.gamesWon, afterArchive2.gamesWon);

  // Losing a past puzzle NEVER resets the player's active daily streak
  const afterLoss = applyArchivePuzzleCompletion(afterArchive2, '2026-11-19', false, 6, 4);
  assert.equal(afterLoss.currentStreak, 1);
  assert.equal(afterLoss.maxStreak, 2);
  assert.equal(afterLoss.lastPlayedDate, '2026-12-04');
  assert.equal(afterLoss.gamesPlayed, 13);
  assert.equal(afterLoss.gamesWon, 11);
});

test('formatJalaliDateLabel formats ISO dates to Persian Jalali labels', () => {
  const label = formatJalaliDateLabel('2026-01-01');
  assert.ok(label.includes('دی'));
  assert.ok(label.includes('۱۴۰۴'));
});
