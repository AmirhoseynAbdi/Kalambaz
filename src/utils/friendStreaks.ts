import type { DailyGameState, FriendStreakEntry, FriendStreakStatus, PlayerStats } from '../types.ts';
import { addDaysToDateKey } from './streakCalendar.ts';

/**
 * Canonical lexicographical ordering of a pair of usernames so friendships are
 * stored uniquely regardless of who sent the request.
 */
export function canonicalFriendPair(userA: string, userB: string): [string, string] {
  const a = userA.trim();
  const b = userB.trim();
  return a.localeCompare(b, 'en') <= 0 ? [a, b] : [b, a];
}

/**
 * Return today's YYYY-MM-DD key in Asia/Tehran timezone (matches daily puzzle rollover).
 */
export function getTehranTodayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Extract the set of YYYY-MM-DD dates on which a user solved at least one daily puzzle.
 * Supports modern `completedDates`, active `gameStates`, and legacy `lastPlayedDate` + `currentStreak`.
 */
export function extractUserCompletedDateSet(
  stats?: Partial<PlayerStats> | null,
  gameStates?: Record<string, Partial<DailyGameState>> | null
): Set<string> {
  const dates = new Set<string>();
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;

  if (stats?.completedDates && typeof stats.completedDates === 'object') {
    for (const [dateKey, lengths] of Object.entries(stats.completedDates)) {
      if (dateRe.test(dateKey) && Array.isArray(lengths) && lengths.length > 0) {
        dates.add(dateKey);
      }
    }
  }

  // Include won gameStates directly (covers edge cases before stats.completedDates migrated)
  if (gameStates && typeof gameStates === 'object') {
    for (const state of Object.values(gameStates)) {
      if (state && state.status === 'won' && typeof state.dateKey === 'string' && dateRe.test(state.dateKey)) {
        dates.add(state.dateKey);
      }
    }
  }

  // Backfill legacy accounts that have lastPlayedDate + currentStreak without completedDates
  if (
    stats &&
    typeof stats.lastPlayedDate === 'string' &&
    dateRe.test(stats.lastPlayedDate) &&
    Number(stats.currentStreak) > 0
  ) {
    const streakLen = Math.min(365, Math.max(0, Math.floor(Number(stats.currentStreak) || 0)));
    for (let i = 0; i < streakLen; i++) {
      dates.add(addDaysToDateKey(stats.lastPlayedDate, -i));
    }
  }

  return dates;
}

export interface ComputedFriendStreak {
  currentStreak: number;
  bestStreak: number;
  meSolvedToday: boolean;
  friendSolvedToday: boolean;
  bothSolvedToday: boolean;
  atRisk: boolean;
  status: FriendStreakStatus;
  canNudge: boolean;
}

/**
 * Pure, deterministic Friend Streak computation between two players.
 *
 * Rules:
 * - A mutual day counts when BOTH players solved at least one daily puzzle on that date.
 * - If both solved today, `currentStreak` counts consecutive mutual days ending today.
 * - If not both solved today yet, `currentStreak` preserves consecutive mutual days ending yesterday
 *   (marking `atRisk = true` when `currentStreak > 0`).
 * - A friend can be nudged if they have not solved today and have not already been nudged today.
 */
export function computeFriendStreakState(params: {
  myDates: Set<string>;
  friendDates: Set<string>;
  todayKey: string;
  previousBestStreak?: number;
  nudgedToday?: boolean;
  sinceDate?: string;
}): ComputedFriendStreak {
  const {
    myDates,
    friendDates,
    todayKey,
    previousBestStreak = 0,
    nudgedToday = false,
    sinceDate,
  } = params;

  const meSolvedToday = myDates.has(todayKey);
  const friendSolvedToday = friendDates.has(todayKey);
  const bothSolvedToday = meSolvedToday && friendSolvedToday;

  const validSince = sinceDate && /^\d{4}-\d{2}-\d{2}$/.test(sinceDate) ? sinceDate : null;

  // Walk backwards counting consecutive mutual days
  let cursor = bothSolvedToday ? todayKey : addDaysToDateKey(todayKey, -1);
  let currentStreak = 0;

  for (let i = 0; i < 3650; i++) {
    if (validSince && cursor < validSince) break;
    if (myDates.has(cursor) && friendDates.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    } else {
      break;
    }
  }

  const bestStreak = Math.max(Math.max(0, Math.floor(Number(previousBestStreak) || 0)), currentStreak);
  const atRisk = currentStreak > 0 && !bothSolvedToday;

  let status: FriendStreakStatus;
  if (bothSolvedToday) {
    status = 'extended_today';
  } else if (meSolvedToday && !friendSolvedToday) {
    status = 'waiting_friend';
  } else if (!meSolvedToday && friendSolvedToday) {
    status = 'waiting_me';
  } else {
    status = 'waiting_both';
  }

  const canNudge = !friendSolvedToday && !nudgedToday;

  return {
    currentStreak,
    bestStreak,
    meSolvedToday,
    friendSolvedToday,
    bothSolvedToday,
    atRisk,
    status,
    canNudge,
  };
}

/**
 * Filter friends eligible to receive a nudge right now (haven't solved today and not yet nudged today).
 */
export function getNudgeableFriends(friends: FriendStreakEntry[]): FriendStreakEntry[] {
  return friends.filter((f) => f.canNudge && !f.friendSolvedToday && !f.nudgedToday);
}

/**
 * Sort friend streaks so the most actionable/highest streaks surface first:
 * 1. Active streaks waiting on friend (nudgeable & at risk)
 * 2. Active streaks extended today
 * 3. Higher currentStreak
 * 4. Alphabetical username
 */
export function sortFriendStreaks(friends: FriendStreakEntry[]): FriendStreakEntry[] {
  const rankStatus = (f: FriendStreakEntry): number => {
    if (f.atRisk && !f.friendSolvedToday) return 0;
    if (f.bothSolvedToday && f.currentStreak > 0) return 1;
    if (f.currentStreak > 0) return 2;
    if (f.meSolvedToday && !f.friendSolvedToday) return 3;
    return 4;
  };
  return [...friends].sort((a, b) => {
    const rDiff = rankStatus(a) - rankStatus(b);
    if (rDiff !== 0) return rDiff;
    if (b.currentStreak !== a.currentStreak) return b.currentStreak - a.currentStreak;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    return a.username.localeCompare(b.username, 'fa');
  });
}

/**
 * Build playful, personalized Persian notification title & body for a Friend Streak nudge.
 */
export function buildFriendNudgeCopy(
  fromUsername: string,
  streakCount: number
): { title: string; body: string; iconPath: string } {
  const cleanSender = fromUsername.trim() || 'دوستت';
  const daysFa = Math.max(0, Math.floor(streakCount)).toLocaleString('fa-IR');

  if (streakCount >= 3) {
    return {
      title: `🔥 تلنگر از طرف ${cleanSender}`,
      body: `«${cleanSender}» منتظرته تا استریک ${daysFa} روزه‌تون در کلمباز ادامه پیدا کنه! کلمه امروز آماده است 🥦`,
      iconPath: '/notif-icon-fire.png',
    };
  }
  if (streakCount >= 1) {
    return {
      title: `✨ ${cleanSender} بهت یادآوری کرد`,
      body: `با حل یک کلمه امروز، استریک ${daysFa} روزه مشترکتون با «${cleanSender}» حفظ می‌شود.`,
      iconPath: '/notif-icon-amber.png',
    };
  }
  return {
    title: `👋 دعوت کلمبازی از ${cleanSender}`,
    body: `«${cleanSender}» امروز معمای کلمباز را حل کرد و منتظرته استریک مشترکتون را شروع کنید 🥦`,
    iconPath: '/notif-icon-toxic.png',
  };
}
