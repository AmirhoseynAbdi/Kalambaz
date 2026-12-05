import { DailyGameState, PlayerStats } from '../types';
import { GAME_LAUNCH_DATE_KEY } from '../game/dailyWordPlaylist';
import { calculateGuessPoints, ensureStarterBonus } from '../game/wordleLogic';
import { gregorianToJalaliParts, PERSIAN_MONTH_NAMES } from './streakCalendar';

export { GAME_LAUNCH_DATE_KEY };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns true if dateKey is a valid YYYY-MM-DD calendar date within
 * [launchDateKey, todayDateKey] inclusive.
 */
export function isPlayablePuzzleDate(
  dateKey: string,
  todayDateKey: string,
  launchDateKey: string = GAME_LAUNCH_DATE_KEY
): boolean {
  if (!ISO_DATE_RE.test(dateKey) || !ISO_DATE_RE.test(todayDateKey)) return false;
  const effectiveLaunch = ISO_DATE_RE.test(launchDateKey) ? launchDateKey : GAME_LAUNCH_DATE_KEY;
  if (dateKey < effectiveLaunch) return false;
  if (dateKey > todayDateKey) return false;
  return true;
}

/**
 * Formats a YYYY-MM-DD Gregorian date into a Persian Jalali label (e.g. "۱۳ آذر ۱۴۰۵").
 */
export function formatJalaliDateLabel(dateKey: string, includeYear = true): string {
  if (!ISO_DATE_RE.test(dateKey)) return dateKey;
  const parts = gregorianToJalaliParts(dateKey);
  const monthName = PERSIAN_MONTH_NAMES[(parts.month - 1) % 12] || PERSIAN_MONTH_NAMES[0];
  const dayFa = parts.day.toLocaleString('fa-IR');
  if (!includeYear) {
    return `${dayFa} ${monthName}`;
  }
  const yearFa = parts.year.toLocaleString('fa-IR', { useGrouping: false });
  return `${dayFa} ${monthName} ${yearFa}`;
}

/**
 * Builds the localStorage key for storing a player's board state for any (length, dateKey).
 */
export function getPuzzleStorageKey(length: 4 | 5 | 6, dateKey: string): string {
  return `kalabaz_state_${length}_${dateKey}`;
}

/**
 * Applies completion stats for a past (archive) puzzle without affecting ANY streak:
 * - Never touches currentStreak, maxStreak, lastPlayedDate, or live completedDates
 * - Never affects calendar streak ribbons or friend streaks
 * - Stores solved archive lengths in stats.archiveCompletedDates so the calendar displays them cleanly
 */
export function applyArchivePuzzleCompletion(
  stats: PlayerStats,
  archiveDateKey: string,
  isWin: boolean,
  guessCount: number,
  wordLength: 4 | 5 | 6
): PlayerStats {
  const baseStats = ensureStarterBonus(stats);
  const newStats: PlayerStats = {
    ...baseStats,
    guessDistribution: { ...baseStats.guessDistribution },
    completedDates: baseStats.completedDates ? { ...baseStats.completedDates } : undefined,
    archiveCompletedDates: { ...(baseStats.archiveCompletedDates || {}) },
  };

  const liveLengths = newStats.completedDates?.[archiveDateKey] || [];
  const archiveLengths = newStats.archiveCompletedDates?.[archiveDateKey] || [];
  const alreadyWonThisLength =
    liveLengths.includes(wordLength) || archiveLengths.includes(wordLength);

  // Prevent duplicate point farming if this date/length was already solved live or via archive
  if (isWin && alreadyWonThisLength) {
    return newStats;
  }

  newStats.gamesPlayed += 1;

  if (isWin) {
    newStats.gamesWon += 1;
    const clampedGuess = Math.min(6, Math.max(1, guessCount));
    newStats.guessDistribution[clampedGuess] =
      (newStats.guessDistribution[clampedGuess] || 0) + 1;
    newStats.points = (Number(newStats.points) || 0) + calculateGuessPoints(clampedGuess, true);

    const updatedArchiveLengths = Array.from(new Set([...archiveLengths, wordLength])).sort(
      (a, b) => a - b
    ) as (4 | 5 | 6)[];
    newStats.archiveCompletedDates = {
      ...(newStats.archiveCompletedDates || {}),
      [archiveDateKey]: updatedArchiveLengths,
    };
  }

  // Live streak fields (currentStreak, maxStreak, lastPlayedDate, completedDates)
  // are strictly untouched — only live-day puzzle wins affect streaks.
  return newStats;
}

/**
 * Checks whether a DailyGameState is already stored and valid for a given target word.
 */
export function isValidSavedGameState(
  candidate: unknown,
  expectedDateKey: string,
  expectedWord: string
): candidate is DailyGameState {
  if (!candidate || typeof candidate !== 'object') return false;
  const st = candidate as Partial<DailyGameState>;
  return (
    st.dateKey === expectedDateKey &&
    typeof st.targetWord?.word === 'string' &&
    st.targetWord.word === expectedWord &&
    Array.isArray(st.guesses) &&
    Array.isArray(st.evaluations)
  );
}
