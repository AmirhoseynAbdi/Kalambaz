import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstagramShareSpec,
  buildWebShareFilePayload,
  dataUrlToPngBlob,
  isIosSafariLike,
} from './instagramShareCard';
import { EvaluationResult } from '../types';

const sampleEvaluations: EvaluationResult[][] = [
  [
    { letter: 'د', status: 'absent' },
    { letter: 'ر', status: 'present' },
    { letter: 'ی', status: 'absent' },
    { letter: 'ا', status: 'correct' },
    { letter: 'ی', status: 'absent' },
  ],
  [
    { letter: 'ب', status: 'correct' },
    { letter: 'ا', status: 'correct' },
    { letter: 'ر', status: 'correct' },
    { letter: 'ا', status: 'correct' },
    { letter: 'ن', status: 'correct' },
  ],
];

test('buildInstagramShareSpec hides all letters and never leaks target or guessed characters', () => {
  const spec = buildInstagramShareSpec({
    evaluations: sampleEvaluations,
    wordLength: 5,
    gameStatus: 'won',
    hardMode: false,
    currentStreak: 7,
    points: 120,
    dateKey: '2026-11-28',
  });

  const serialized = JSON.stringify(spec);
  assert.equal(serialized.includes('باران'), false);
  assert.equal(serialized.includes('دریای'), false);
  assert.equal(serialized.includes('"letter"'), false);

  assert.equal(spec.width, 1080);
  assert.equal(spec.height, 1920);
  assert.equal(spec.attemptsUsed, 2);
  assert.equal(spec.rows.length, 6);
  assert.deepEqual(spec.rows[0], ['absent', 'present', 'absent', 'correct', 'absent']);
  assert.deepEqual(spec.rows[1], ['correct', 'correct', 'correct', 'correct', 'correct']);
  assert.deepEqual(spec.rows[2], ['empty', 'empty', 'empty', 'empty', 'empty']);
});

test('buildInstagramShareSpec maps columns right-to-left (col 0 on rightmost X) to match Persian board', () => {
  const spec = buildInstagramShareSpec({
    evaluations: sampleEvaluations,
    wordLength: 5,
    gameStatus: 'won',
    hardMode: true,
    currentStreak: 3,
    points: 50,
    dateKey: '2026-11-28',
  });

  const row0 = spec.tiles.filter((t) => t.row === 0);
  assert.equal(row0.length, 5);
  const col0 = row0.find((t) => t.col === 0)!;
  const col4 = row0.find((t) => t.col === 4)!;

  assert.ok(col0.x > col4.x, 'Logical column 0 must appear to the right of column 4 for Persian RTL');
  assert.equal(col0.status, 'absent');
  assert.equal(spec.lengthBadgeFa.includes('حالت سخت'), true);
});

test('buildInstagramShareSpec handles lost games and 4/6-letter accent colors', () => {
  const lostSpec = buildInstagramShareSpec({
    evaluations: Array.from({ length: 6 }, () =>
      Array.from({ length: 6 }, () => ({ letter: 'س', status: 'absent' as const }))
    ),
    wordLength: 6,
    gameStatus: 'lost',
    hardMode: false,
    currentStreak: 0,
    points: 0,
    dateKey: '2026-11-28',
  });

  assert.equal(lostSpec.headlineScore.includes('✗'), true);
  assert.equal(lostSpec.accentHex, '#d97706');
  assert.equal(lostSpec.tiles.length, 36);

  const fourSpec = buildInstagramShareSpec({
    evaluations: [
      [
        { letter: 'آ', status: 'correct' },
        { letter: 'ب', status: 'correct' },
        { letter: 'ا', status: 'correct' },
        { letter: 'د', status: 'correct' },
      ],
    ],
    wordLength: 4,
    gameStatus: 'won',
    hardMode: false,
    currentStreak: 1,
    points: 90,
    dateKey: '2026-11-28',
  });

  assert.equal(fourSpec.accentHex, '#16a34a');
  assert.equal(fourSpec.tiles.length, 24);
});

test('isIosSafariLike detects iPhone, iPad, and iPadOS desktop-UA devices without false positives', () => {
  assert.equal(
    isIosSafariLike('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15', 5),
    true
  );
  assert.equal(
    isIosSafariLike('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5),
    true
  );
  assert.equal(
    isIosSafariLike('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0),
    false
  );
  assert.equal(
    isIosSafariLike('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36', 5),
    false
  );
});

test('dataUrlToPngBlob and buildWebShareFilePayload produce valid PNG File with files-only payload for iOS Safari', () => {
  // Minimal 1x1 PNG data URL
  const sampleDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const blob = dataUrlToPngBlob(sampleDataUrl);
  assert.equal(blob.type, 'image/png');
  assert.ok(blob.size > 20);

  const payload = buildWebShareFilePayload(blob, 'kalambaz-5letter-2026-12-04.png');
  // Must contain ONLY `files` (no `title` or `text`) so iOS Safari Share Sheet never rejects or drops Save Image
  assert.deepEqual(Object.keys(payload), ['files']);
  assert.equal(payload.files.length, 1);
  assert.equal(payload.files[0].name, 'kalambaz-5letter-2026-12-04.png');
  assert.equal(payload.files[0].type, 'image/png');
  assert.equal(payload.files[0].size, blob.size);
});

