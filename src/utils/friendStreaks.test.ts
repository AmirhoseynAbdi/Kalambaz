import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalFriendPair,
  extractUserCompletedDateSet,
  computeFriendStreakState,
  getNudgeableFriends,
  sortFriendStreaks,
  buildFriendNudgeCopy,
} from './friendStreaks';
import { FriendStreakEntry } from '../types';

test('canonicalFriendPair orders pairs consistently regardless of argument order', () => {
  assert.deepEqual(canonicalFriendPair('sara', 'ali'), ['ali', 'sara']);
  assert.deepEqual(canonicalFriendPair('ali', 'sara'), ['ali', 'sara']);
  assert.deepEqual(canonicalFriendPair('  سارا ', 'آرش'), canonicalFriendPair('آرش', 'سارا'));
});

test('extractUserCompletedDateSet merges completedDates, won gameStates, and legacy streak', () => {
  const dates = extractUserCompletedDateSet(
    {
      completedDates: {
        '2026-12-02': [5],
        '2026-12-03': [4, 5],
      },
      lastPlayedDate: '2026-12-01',
      currentStreak: 2,
    },
    {
      5: { status: 'won', dateKey: '2026-12-04' },
      4: { status: 'playing', dateKey: '2026-12-04' },
    }
  );
  assert.equal(dates.has('2026-12-04'), true);
  assert.equal(dates.has('2026-12-03'), true);
  assert.equal(dates.has('2026-12-02'), true);
  assert.equal(dates.has('2026-12-01'), true);
  assert.equal(dates.has('2026-11-30'), true);
  assert.equal(dates.has('2026-11-29'), false);
});

test('computeFriendStreakState counts consecutive mutual days, preserves yesterday streak at risk, and updates bestStreak', () => {
  const myDates = new Set(['2026-12-02', '2026-12-03', '2026-12-04']);
  const friendDates = new Set(['2026-12-02', '2026-12-03']);

  // Before friend solves today: streak from yesterday is preserved (2), atRisk=true, canNudge=true
  const beforeFriend = computeFriendStreakState({
    myDates,
    friendDates,
    todayKey: '2026-12-04',
    previousBestStreak: 1,
    nudgedToday: false,
  });
  assert.equal(beforeFriend.currentStreak, 2);
  assert.equal(beforeFriend.bestStreak, 2);
  assert.equal(beforeFriend.meSolvedToday, true);
  assert.equal(beforeFriend.friendSolvedToday, false);
  assert.equal(beforeFriend.bothSolvedToday, false);
  assert.equal(beforeFriend.atRisk, true);
  assert.equal(beforeFriend.status, 'waiting_friend');
  assert.equal(beforeFriend.canNudge, true);

  // After friend solves today: streak advances to 3, atRisk=false, canNudge=false
  friendDates.add('2026-12-04');
  const afterFriend = computeFriendStreakState({
    myDates,
    friendDates,
    todayKey: '2026-12-04',
    previousBestStreak: 2,
    nudgedToday: false,
  });
  assert.equal(afterFriend.currentStreak, 3);
  assert.equal(afterFriend.bestStreak, 3);
  assert.equal(afterFriend.bothSolvedToday, true);
  assert.equal(afterFriend.atRisk, false);
  assert.equal(afterFriend.status, 'extended_today');
  assert.equal(afterFriend.canNudge, false);
});

test('computeFriendStreakState resets streak to 0 after a missed day and respects sinceDate and nudgedToday', () => {
  const myDates = new Set(['2026-12-01', '2026-12-02', '2026-12-04']);
  const friendDates = new Set(['2026-12-01', '2026-12-02']);

  const broken = computeFriendStreakState({
    myDates,
    friendDates,
    todayKey: '2026-12-04',
    previousBestStreak: 5,
    nudgedToday: true,
  });
  assert.equal(broken.currentStreak, 0);
  assert.equal(broken.bestStreak, 5);
  assert.equal(broken.atRisk, false);
  assert.equal(broken.canNudge, false);

  // Respects sinceDate so days before friendship don't retroactively count
  const scoped = computeFriendStreakState({
    myDates: new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']),
    friendDates: new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']),
    todayKey: '2026-12-04',
    sinceDate: '2026-12-03',
  });
  assert.equal(scoped.currentStreak, 2);
});

test('getNudgeableFriends, sortFriendStreaks, and buildFriendNudgeCopy behave cleanly', () => {
  const entries: FriendStreakEntry[] = [
    {
      username: 'آرش',
      friendPersonalStreak: 2,
      currentStreak: 4,
      bestStreak: 4,
      meSolvedToday: true,
      friendSolvedToday: true,
      bothSolvedToday: true,
      atRisk: false,
      status: 'extended_today',
      nudgedToday: false,
      canNudge: false,
      sinceDate: '2026-12-01',
    },
    {
      username: 'سارا',
      friendPersonalStreak: 5,
      currentStreak: 3,
      bestStreak: 7,
      meSolvedToday: true,
      friendSolvedToday: false,
      bothSolvedToday: false,
      atRisk: true,
      status: 'waiting_friend',
      nudgedToday: false,
      canNudge: true,
      sinceDate: '2026-12-01',
    },
    {
      username: 'نیما',
      friendPersonalStreak: 1,
      currentStreak: 0,
      bestStreak: 0,
      meSolvedToday: true,
      friendSolvedToday: false,
      bothSolvedToday: false,
      atRisk: false,
      status: 'waiting_friend',
      nudgedToday: true,
      canNudge: false,
      sinceDate: '2026-12-04',
    },
  ];

  const nudgeable = getNudgeableFriends(entries);
  assert.equal(nudgeable.length, 1);
  assert.equal(nudgeable[0].username, 'سارا');

  const sorted = sortFriendStreaks(entries);
  assert.equal(sorted[0].username, 'سارا'); // atRisk + waiting on friend comes first
  assert.equal(sorted[1].username, 'آرش'); // extended today comes second

  const copy = buildFriendNudgeCopy('سهراب', 5);
  assert.ok(copy.title.includes('سهراب'));
  assert.ok(copy.body.includes('۵'));
  assert.equal(copy.iconPath, '/notif-icon-fire.png');
});
