import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_SLOT_COUNT,
  DEFAULT_AD_SLOTS,
  cloneDefaultAdSlots,
  isSafeAdImageUrl,
  isSafeAdLinkUrl,
  normalizeAdSlots,
  resolveAdThemeClasses,
  validateAdSlotsInput,
} from './adSlots';

test('DEFAULT_AD_SLOTS provides exactly 4 slots with expected default themes and slot 3 as social', () => {
  assert.equal(DEFAULT_AD_SLOTS.length, AD_SLOT_COUNT);
  assert.deepEqual(
    DEFAULT_AD_SLOTS.map((s) => s.theme),
    ['emerald', 'purple', 'sky', 'amber']
  );
  assert.equal(DEFAULT_AD_SLOTS[0].variant, 'ad');
  assert.equal(DEFAULT_AD_SLOTS[1].variant, 'ad');
  assert.equal(DEFAULT_AD_SLOTS[2].variant, 'social');
  assert.equal(DEFAULT_AD_SLOTS[3].variant, 'ad');
});

test('validateAdSlotsInput accepts valid 4-slot payload with custom sponsor link and image', () => {
  const edited = cloneDefaultAdSlots();
  edited[0] = {
    ...edited[0],
    theme: 'amber',
    badgeText: 'اسپانسر ویژه',
    subLabel: 'پیشنهاد امروز',
    icon: '☕',
    title: 'قهوه تخصصی کلمباز',
    tagline: '۲۰ درصد تخفیف اولین سفارش با کد KALAM',
    ctaText: 'خرید آنلاین',
    linkUrl: 'https://example.com/coffee',
    contactEmail: '',
    imageUrl: '/api/social/media/0123456789abcdef0123456789abcdef.png',
  };

  const result = validateAdSlotsInput({ adSlots: edited });
  assert.equal(result.valid, true);
  assert.ok(result.value);
  assert.equal(result.value.length, 4);
  assert.equal(result.value[0].id, 'ad_slot_1');
  assert.equal(result.value[0].title, 'قهوه تخصصی کلمباز');
  assert.equal(result.value[0].linkUrl, 'https://example.com/coffee');
  assert.equal(result.value[0].theme, 'amber');
});

test('validateAdSlotsInput rejects wrong slot count or missing title', () => {
  const tooFew = validateAdSlotsInput(cloneDefaultAdSlots().slice(0, 3));
  assert.equal(tooFew.valid, false);

  const missingTitle = cloneDefaultAdSlots();
  missingTitle[1].title = '   ';
  const res = validateAdSlotsInput(missingTitle);
  assert.equal(res.valid, false);
  assert.match(res.error || '', /Slot 2/i);
});

test('URL validators strictly allow safe URLs and reject javascript:, data:, and http://', () => {
  assert.equal(isSafeAdLinkUrl(''), true);
  assert.equal(isSafeAdLinkUrl('https://kalambaz.ir/shop'), true);
  assert.equal(isSafeAdLinkUrl('http://kalambaz.ir/shop'), false);
  assert.equal(isSafeAdLinkUrl('javascript:alert(1)'), false);

  assert.equal(isSafeAdImageUrl(''), true);
  assert.equal(isSafeAdImageUrl('https://cdn.example.com/banner.webp'), true);
  assert.equal(isSafeAdImageUrl('/api/social/media/abcdef0123456789abcdef0123456789.jpg'), true);
  assert.equal(isSafeAdImageUrl('/updates/veggie-avatars.png'), true);
  assert.equal(isSafeAdImageUrl('/updates/../secret.png'), false);
  assert.equal(isSafeAdImageUrl('data:image/svg+xml;base64,abc'), false);
  assert.equal(isSafeAdImageUrl('http://insecure.example.com/a.png'), false);

  const badLink = cloneDefaultAdSlots();
  badLink[0].linkUrl = 'javascript:alert(1)';
  assert.equal(validateAdSlotsInput(badLink).valid, false);

  const badImg = cloneDefaultAdSlots();
  badImg[3].imageUrl = 'http://example.com/banner.png';
  assert.equal(validateAdSlotsInput(badImg).valid, false);
});

test('normalizeAdSlots falls back to defaults on invalid stored JSON and resolveAdThemeClasses handles unknown themes', () => {
  const fallback = normalizeAdSlots({ broken: true });
  assert.equal(fallback.length, 4);
  assert.equal(fallback[2].variant, 'social');

  assert.equal(resolveAdThemeClasses('purple').swatch, 'bg-purple-500');
  assert.equal(resolveAdThemeClasses('unknown').swatch, 'bg-emerald-500');
});
