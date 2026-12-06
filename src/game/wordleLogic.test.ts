import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePersian,
  evaluateGuess,
  validateHardMode,
  updateDailyStreak,
  getDailyWord,
  normalizeWordList,
  getWordPrefix,
  mergeWordLists,
  isWordInVocabulary,
  calculateGuessPoints,
  getAvailableGreenHint,
  applyGreenHint,
  ensureStarterBonus,
  HINT_COST,
  STARTING_POINTS,
} from './wordleLogic';
import { PlayerStats, WordEntry } from '../types';
import { DAILY_WORDS, ELIGIBLE_WORDS } from '../data/wordLists';

test('normalizePersian handles Arabic variants, diacritics, and spaces', () => {
  assert.equal(normalizePersian(' كِتاب '), 'کتاب');
  assert.equal(normalizePersian('علي'), 'علی');
  assert.equal(normalizePersian('کلم\u200Cباز'), 'کلمباز');
});

test('evaluateGuess calculates correct, present, and absent statuses', () => {
  const resExact = evaluateGuess('باران', 'باران');
  assert.equal(resExact.every((r) => r.status === 'correct'), true);

  const res2 = evaluateGuess('آسمان', 'باران');
  assert.equal(res2[4].status, 'correct');
  assert.equal(res2[3].status, 'correct');
  assert.equal(res2[1].status, 'absent');

  const res3 = evaluateGuess('دریا', 'بهار');
  assert.equal(res3[0].status, 'absent');
  assert.equal(res3[1].status, 'present');
  assert.equal(res3[2].status, 'absent');
  assert.equal(res3[3].status, 'present');
});

test('validateHardMode enforces green and yellow constraints', () => {
  const previous = [
    {
      word: 'بهار',
      result: [
        { letter: 'ب', status: 'correct' as const },
        { letter: 'ه', status: 'absent' as const },
        { letter: 'ا', status: 'present' as const },
        { letter: 'ر', status: 'absent' as const },
      ],
    },
  ];

  const checkGreenFail = validateHardMode('دریا', previous);
  assert.equal(checkGreenFail.valid, false);
  assert.match(checkGreenFail.reason || '', /حرف ۱ام باید «ب» باشد/);

  const checkYellowFail = validateHardMode('بلبل', previous);
  assert.equal(checkYellowFail.valid, false);
  assert.match(checkYellowFail.reason || '', /شامل حرف «ا» باشد/);

  const checkPass = validateHardMode('باران'.slice(0, 4), previous);
  assert.equal(checkPass.valid, true);
});

test('updateDailyStreak updates streak even when failing to guess the word and awards points on wins', () => {
  const initialStats: PlayerStats = {
    gamesPlayed: 5,
    gamesWon: 4,
    currentStreak: 3,
    maxStreak: 3,
    lastPlayedDate: '2026-10-25',
    guessDistribution: { 1: 0, 2: 1, 3: 1, 4: 2, 5: 0, 6: 0 },
    points: 20,
    starterBonusGranted: true,
    streakFreezes: 0,
  };

  const updatedLost = updateDailyStreak(initialStats, '2026-10-26', false, 6);
  assert.equal(updatedLost.gamesPlayed, 6);
  assert.equal(updatedLost.gamesWon, 4);
  assert.equal(updatedLost.currentStreak, 4);
  assert.equal(updatedLost.maxStreak, 4);
  assert.equal(updatedLost.lastPlayedDate, '2026-10-26');
  assert.equal(updatedLost.points, 20);

  const sameDay = updateDailyStreak(updatedLost, '2026-10-26', true, 3);
  assert.equal(sameDay.currentStreak, 4);
  assert.equal(sameDay.points, 28); // 20 + 8 pts for winning in 3 tries

  const afterGap = updateDailyStreak(sameDay, '2026-10-30', false, 6);
  assert.equal(afterGap.currentStreak, 1);
  assert.equal(afterGap.points, 28);
});

test('calculateGuessPoints awards 2 points per remaining guess (more points for fewer tries, 0 for losses)', () => {
  assert.equal(calculateGuessPoints(1, true), 12);
  assert.equal(calculateGuessPoints(2, true), 10);
  assert.equal(calculateGuessPoints(3, true), 8);
  assert.equal(calculateGuessPoints(4, true), 6);
  assert.equal(calculateGuessPoints(5, true), 4);
  assert.equal(calculateGuessPoints(6, true), 2);
  assert.equal(calculateGuessPoints(6, false), 0);
});

test('ensureStarterBonus grants 50 points once to existing users without duplicating', () => {
  assert.equal(STARTING_POINTS, 50);
  assert.equal(HINT_COST, 10);

  const legacyStats: PlayerStats = {
    gamesPlayed: 1,
    gamesWon: 0,
    currentStreak: 1,
    maxStreak: 1,
    lastPlayedDate: '2026-11-10',
    guessDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
    points: 0,
  };

  const migrated = ensureStarterBonus(legacyStats);
  assert.equal(migrated.points, 50);
  assert.equal(migrated.starterBonusGranted, true);

  // Calling again does not grant an extra 50 points
  const secondPass = ensureStarterBonus({ ...migrated, points: 40 });
  assert.equal(secondPass.points, 40);
  assert.equal(secondPass.starterBonusGranted, true);
});

test('getAvailableGreenHint and applyGreenHint reveal unfound green letters and deduct HINT_COST (10 pts)', () => {
  const evaluations = [
    [
      { letter: 'ب', status: 'correct' as const },
      { letter: 'ر', status: 'absent' as const },
      { letter: 'ف', status: 'absent' as const },
      { letter: 'ی', status: 'absent' as const },
    ],
  ];

  // Index 0 ('ب') is already green, so next unfound green letter in 'بهار' is index 1 ('ه')
  const hint1 = getAvailableGreenHint('بهار', evaluations, []);
  assert.deepEqual(hint1, { index: 1, letter: 'ه' });

  // Not enough points (< HINT_COST = 10)
  const failRes = applyGreenHint(5, 'بهار', evaluations, []);
  assert.equal(failRes.ok, false);
  assert.equal(failRes.remainingPoints, 5);

  // Enough points (>= HINT_COST = 10)
  const passRes = applyGreenHint(50, 'بهار', evaluations, []);
  assert.equal(passRes.ok, true);
  assert.deepEqual(passRes.hint, { index: 1, letter: 'ه' });
  assert.equal(passRes.remainingPoints, 40);
  assert.deepEqual(passRes.updatedHints, [1]);

  // Next hint skips index 0 (already green) and index 1 (already hinted) -> reveals index 2 ('ا')
  const passRes2 = applyGreenHint(passRes.remainingPoints, 'بهار', evaluations, passRes.updatedHints);
  assert.equal(passRes2.ok, true);
  assert.deepEqual(passRes2.hint, { index: 2, letter: 'ا' });
  assert.equal(passRes2.remainingPoints, 30);
});

test('getDailyWord selects deterministically from DAILY_WORDS only, never from guess-only eligible words', () => {
  const daily4Only: WordEntry[] = [
    { id: 'four1', word: 'بهار' },
    { id: 'four2', word: 'کتاب' },
  ];
  const eligible4Broad: WordEntry[] = [
    ...daily4Only,
    { id: 'four3', word: 'لرکر' }, // uncommon guess-only word
  ];

  assert.equal(getWordPrefix(4), 'four');
  assert.equal(getWordPrefix(5), 'five');
  assert.equal(getWordPrefix(6), 'six');

  // Verify daily selection only chooses from daily4Only across many dates
  for (let day = 1; day <= 20; day++) {
    const picked = getDailyWord(`2026-10-${String(day).padStart(2, '0')}`, 4, daily4Only);
    assert.equal(
      daily4Only.some((d) => d.word === picked.word),
      true
    );
    assert.notEqual(picked.word, 'لرکر');
  }

  // Meanwhile, 'لرکر' IS accepted as a valid guess via eligible4Broad
  assert.equal(isWordInVocabulary('لرکر', eligible4Broad, daily4Only), true);
  // And any daily word is always accepted as a valid guess
  assert.equal(isWordInVocabulary('بهار', eligible4Broad, daily4Only), true);
});

test('DAILY_WORDS and ELIGIBLE_WORDS are separated and properly formatted for 4, 5, and 6 letters', () => {
  assert.equal(DAILY_WORDS[4].length, 681);
  assert.equal(DAILY_WORDS[5].length, 503);
  assert.equal(DAILY_WORDS[6].length, 285);

  assert.equal(ELIGIBLE_WORDS[4].length > DAILY_WORDS[4].length, true);
  assert.equal(ELIGIBLE_WORDS[5].length > DAILY_WORDS[5].length, true);
  assert.equal(ELIGIBLE_WORDS[6].length > DAILY_WORDS[6].length, true);

  // Curated words (including newly added daily words) are in DAILY_WORDS and valid guesses
  assert.equal(DAILY_WORDS[4].some((w) => w.word === 'اردک'), true);
  assert.equal(DAILY_WORDS[4].some((w) => w.word === 'کتاب'), true);
  assert.equal(DAILY_WORDS[4].some((w) => w.word === 'تبلت'), true);
  assert.equal(DAILY_WORDS[5].some((w) => w.word === 'سرباز'), true);
  assert.equal(DAILY_WORDS[5].some((w) => w.word === 'مغازه'), true);
  assert.equal(DAILY_WORDS[5].some((w) => w.word === 'دلستر'), true);
  assert.equal(DAILY_WORDS[6].some((w) => w.word === 'خارپشت'), true);
  assert.equal(DAILY_WORDS[6].some((w) => w.word === 'کمربند'), true);
  assert.equal(DAILY_WORDS[6].some((w) => w.word === 'موهیتو'), true);

  // Verb forms like نترسی must NEVER be in DAILY_WORDS (daily puzzle targets),
  // but MUST remain in ELIGIBLE_WORDS so players can guess them to clear letters
  assert.equal(DAILY_WORDS[5].some((w) => w.word === 'نترسی'), false);
  assert.equal(ELIGIBLE_WORDS[5].some((w) => w.word === 'نترسی'), true);
  assert.equal(isWordInVocabulary('نترسی', ELIGIBLE_WORDS[5], DAILY_WORDS[5]), true);

  assert.equal(isWordInVocabulary('تبلت', ELIGIBLE_WORDS[4], DAILY_WORDS[4]), true);
  assert.equal(isWordInVocabulary('دلستر', ELIGIBLE_WORDS[5], DAILY_WORDS[5]), true);
  assert.equal(isWordInVocabulary('موهیتو', ELIGIBLE_WORDS[6], DAILY_WORDS[6]), true);
});

test('Orthography check: مسئله, رئیس, پنگوئن are properly spelled in word lists', () => {
  const e4 = ELIGIBLE_WORDS[4].map((w) => w.word);
  const e5 = ELIGIBLE_WORDS[5].map((w) => w.word);
  const e6 = ELIGIBLE_WORDS[6].map((w) => w.word);

  assert.equal(e4.includes('رئیس'), true);
  assert.equal(e4.includes('رییس'), false);
  assert.equal(e5.includes('مسئله'), true);
  assert.equal(e5.includes('مسیله'), false);
  assert.equal(e6.includes('پنگوئن'), true);
});

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

test('getDailyWord plays every word in a shuffled playlist once per cycle, then purely reshuffles for the next cycle', () => {
  for (const len of [4, 5, 6] as const) {
    const list = DAILY_WORDS[len];
    const n = list.length;

    // Cycle 0: all N days from 2026-01-01 .. 2026-01-01 + (N - 1) must yield N unique words
    const cycle0Words: string[] = [];
    const cycle0Set = new Set<string>();
    for (let day = 0; day < n; day++) {
      const dateStr = addDaysIso('2026-01-01', day);
      const picked = getDailyWord(dateStr, len, list);
      assert.equal(
        cycle0Set.has(picked.word),
        false,
        `Duplicate word "${picked.word}" found within cycle 0 for length ${len} at day ${day}`
      );
      cycle0Set.add(picked.word);
      cycle0Words.push(picked.word);
    }
    assert.equal(cycle0Set.size, n);

    // Cycle 1: once finished, next N days also yield all N unique words in a freshly randomized order
    const cycle1Words: string[] = [];
    const cycle1Set = new Set<string>();
    for (let day = n; day < 2 * n; day++) {
      const dateStr = addDaysIso('2026-01-01', day);
      const picked = getDailyWord(dateStr, len, list);
      assert.equal(
        cycle1Set.has(picked.word),
        false,
        `Duplicate word "${picked.word}" found within cycle 1 for length ${len} at day ${day}`
      );
      cycle1Set.add(picked.word);
      cycle1Words.push(picked.word);
    }
    assert.equal(cycle1Set.size, n);

    // Cycle 1 order must differ from Cycle 0 (freshly reshuffled)
    assert.notDeepEqual(cycle0Words, cycle1Words);

    // Determinism check: calling getDailyWord again returns the exact same word
    assert.deepEqual(
      getDailyWord('2026-12-01', len, list),
      getDailyWord('2026-12-01', len, list)
    );
  }
});

test('getDailyWord exhausts every word per cycle on small lists before reshuffling', () => {
  const threeWords: WordEntry[] = [
    { id: 'four1', word: 'بهار' },
    { id: 'four2', word: 'کتاب' },
    { id: 'four3', word: 'دریا' },
  ];
  for (let cycle = 0; cycle < 4; cycle++) {
    const seen = new Set<string>();
    for (let pos = 0; pos < 3; pos++) {
      const picked = getDailyWord(addDaysIso('2026-01-01', cycle * 3 + pos), 4, threeWords);
      seen.add(picked.word);
    }
    assert.equal(seen.size, 3);
  }
});

