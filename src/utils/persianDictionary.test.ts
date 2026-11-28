import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateDictionaryWord,
  parseWiktionaryExtract,
  parseWikipediaSummary,
} from './persianDictionary';

test('validateDictionaryWord accepts valid Persian words and blocks unsafe input', () => {
  assert.equal(validateDictionaryWord('عرفان'), 'عرفان');
  assert.equal(validateDictionaryWord('  اقبال  '), 'اقبال');
  assert.equal(validateDictionaryWord('يوسف'), 'یوسف'); // normalizes Arabic yeh
  assert.equal(validateDictionaryWord('كتاب'), 'کتاب'); // normalizes Arabic kaf

  // Unsafe or invalid inputs must be rejected
  assert.equal(validateDictionaryWord(''), null);
  assert.equal(validateDictionaryWord('a'), null);
  assert.equal(validateDictionaryWord('https://evil.com'), null);
  assert.equal(validateDictionaryWord('../etc/passwd'), null);
  assert.equal(validateDictionaryWord('<script>alert(1)</script>'), null);
  assert.equal(validateDictionaryWord('عرفان/تست'), null);
});

test('parseWiktionaryExtract extracts Persian definitions, POS, and pronunciation cleanly', () => {
  const sampleExtract = `
== فارسی ==

=== ریشه لغت ===
پهلوی

=== آوایش ===
/اُردَک/

=== اسم ===
اردک (جانوری)

پرنده اهلیِ شناگری که پرواز نمی‌کند، انگشتان پایش پرده دارد، و منقارش بزرگ و تخت است.
مرغابی اهلی.

==== منابع ====
فرهنگ لغت معین

==== برگردان‌ها ====
انگلیسی
duck
`;

  const parsed = parseWiktionaryExtract(sampleExtract, 'اردک');
  assert.ok(parsed);
  assert.equal(parsed.word, 'اردک');
  assert.equal(parsed.partOfSpeech, 'اسم');
  assert.equal(parsed.pronunciation, '/اُردَک/');
  assert.equal(parsed.source, 'wiktionary');
  assert.equal(parsed.definitions.length, 2);
  assert.match(parsed.definitions[0], /پرنده اهلی/);
  // Must not include sources or English translations
  assert.equal(
    parsed.definitions.some((d) => d.includes('فرهنگ لغت') || d.includes('duck')),
    false
  );
  assert.equal(
    parsed.sourceUrl,
    `https://fa.wiktionary.org/wiki/${encodeURIComponent('اردک')}`
  );
});

test('parseWiktionaryExtract handles multi-POS Persian entries like عرفان', () => {
  const sample = `
== فارسی ==

=== مصدر متعدی ===
شناختن.
(اِ م

=== صفت ===
خداشناسی.

==== منابع ====
فرهنگ لغت معین
`;
  const parsed = parseWiktionaryExtract(sample, 'عرفان');
  assert.ok(parsed);
  assert.equal(parsed.partOfSpeech, 'مصدر');
  assert.deepEqual(parsed.definitions, ['شناختن.', 'خداشناسی.']);
});

test('parseWikipediaSummary returns concise Persian definition and skips disambiguation pages', () => {
  const parsed = parseWikipediaSummary(
    {
      title: 'تبلت',
      type: 'standard',
      extract:
        'تبلت یک رایانهٔ قابل حمل است که به‌طور معمول دارای سیستم‌عامل موبایل و یک صفحهٔ لمسی است. تبلت، به‌طور معمول به جای صفحه‌کلید با استفاده از تماس صفحهٔ نمایش کار می‌کند.',
    },
    'تبلت'
  );
  assert.ok(parsed);
  assert.equal(parsed.source, 'wikipedia');
  assert.equal(parsed.definitions.length, 1);
  assert.match(parsed.definitions[0], /رایانهٔ قابل حمل/);

  const disambig = parseWikipediaSummary(
    {
      title: 'تست',
      type: 'disambiguation',
      extract: 'ممکن است به موارد زیر اشاره داشته باشد:',
    },
    'تست'
  );
  assert.equal(disambig, null);
});
