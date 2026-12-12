import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_SLOT_COUNT,
  DEFAULT_AD_SLOTS,
  DEFAULT_BG_OVERLAY_OPACITY,
  DEFAULT_BG_POS_X,
  DEFAULT_BG_POS_Y,
  DEFAULT_BG_SCALE,
  clampAdBgNumber,
  cloneDefaultAdSlots,
  isSafeAdImageUrl,
  isSafeAdLinkUrl,
  normalizeAdSlotIconKey,
  normalizeAdSlots,
  resolveAdThemeClasses,
  validateAdSlotsInput,
} from './adSlots';

test('DEFAULT_AD_SLOTS provides exactly 4 slots with vector icon keys and default background framing', () => {
  assert.equal(DEFAULT_AD_SLOTS.length, AD_SLOT_COUNT);
  assert.deepEqual(
    DEFAULT_AD_SLOTS.map((s) => s.theme),
    ['emerald', 'purple', 'sky', 'amber']
  );
  assert.deepEqual(
    DEFAULT_AD_SLOTS.map((s) => s.icon),
    ['megaphone', 'megaphone', 'sprout', 'megaphone']
  );
  assert.equal(DEFAULT_AD_SLOTS[0].bgPosX, DEFAULT_BG_POS_X);
  assert.equal(DEFAULT_AD_SLOTS[0].bgPosY, DEFAULT_BG_POS_Y);
  assert.equal(DEFAULT_AD_SLOTS[0].bgScale, DEFAULT_BG_SCALE);
  assert.equal(DEFAULT_AD_SLOTS[0].bgOverlayOpacity, DEFAULT_BG_OVERLAY_OPACITY);
});

test('normalizeAdSlotIconKey maps valid icon keys and migrates legacy emojis cleanly', () => {
  assert.equal(normalizeAdSlotIconKey('coffee'), 'coffee');
  assert.equal(normalizeAdSlotIconKey('SHOPPING-BAG'), 'shopping-bag');
  assert.equal(normalizeAdSlotIconKey('none'), 'none');
  assert.equal(normalizeAdSlotIconKey('📣'), 'megaphone');
  assert.equal(normalizeAdSlotIconKey('🥦'), 'sprout');
  assert.equal(normalizeAdSlotIconKey('☕'), 'coffee');
  assert.equal(normalizeAdSlotIconKey('unknown-icon', 'star'), 'star');
});

test('validateAdSlotsInput accepts custom icon, iconImageUrl, and adjustable background framing', () => {
  const edited = cloneDefaultAdSlots();
  edited[0] = {
    ...edited[0],
    theme: 'amber',
    badgeText: 'اسپانسر ویژه',
    subLabel: 'پیشنهاد امروز',
    icon: 'coffee',
    iconImageUrl: '/api/social/media/0123456789abcdef0123456789abcdef.png',
    title: 'قهوه تخصصی کلمباز',
    tagline: '۲۰ درصد تخفیف اولین سفارش با کد KALAM',
    ctaText: 'خرید آنلاین',
    linkUrl: 'https://example.com/coffee',
    contactEmail: '',
    bgImageUrl: '/api/social/media/abcdef0123456789abcdef0123456789.webp',
    bgPosX: 35,
    bgPosY: 70,
    bgScale: 145,
    bgOverlayOpacity: 60,
  };

  const result = validateAdSlotsInput({ adSlots: edited });
  assert.equal(result.valid, true);
  assert.ok(result.value);
  assert.equal(result.value[0].icon, 'coffee');
  assert.equal(result.value[0].iconImageUrl, '/api/social/media/0123456789abcdef0123456789abcdef.png');
  assert.equal(result.value[0].bgImageUrl, '/api/social/media/abcdef0123456789abcdef0123456789.webp');
  assert.equal(result.value[0].bgPosX, 35);
  assert.equal(result.value[0].bgPosY, 70);
  assert.equal(result.value[0].bgScale, 145);
  assert.equal(result.value[0].bgOverlayOpacity, 60);
});

test('clampAdBgNumber and validateAdSlotsInput clamp out-of-range background sliders safely', () => {
  assert.equal(clampAdBgNumber(-20, 0, 100, 50), 0);
  assert.equal(clampAdBgNumber(180, 0, 100, 50), 100);
  assert.equal(clampAdBgNumber('not-a-num', 0, 100, 50), 50);

  const edited = cloneDefaultAdSlots();
  edited[1].bgPosX = -50;
  edited[1].bgPosY = 200;
  edited[1].bgScale = 500;
  edited[1].bgOverlayOpacity = 99;
  const result = validateAdSlotsInput(edited);
  assert.equal(result.valid, true);
  assert.equal(result.value?.[1].bgPosX, 0);
  assert.equal(result.value?.[1].bgPosY, 100);
  assert.equal(result.value?.[1].bgScale, 220);
  assert.equal(result.value?.[1].bgOverlayOpacity, 85);
});

test('URL validators strictly allow safe URLs and reject javascript:, data:, and http:// for iconImageUrl and bgImageUrl', () => {
  assert.equal(isSafeAdLinkUrl('https://kalambaz.ir/shop'), true);
  assert.equal(isSafeAdLinkUrl('javascript:alert(1)'), false);

  assert.equal(isSafeAdImageUrl('/api/social/media/abcdef0123456789abcdef0123456789.jpg'), true);
  assert.equal(isSafeAdImageUrl('data:image/svg+xml;base64,abc'), false);
  assert.equal(isSafeAdImageUrl('http://insecure.example.com/a.png'), false);

  const badBg = cloneDefaultAdSlots();
  badBg[0].bgImageUrl = 'javascript:alert(1)';
  assert.equal(validateAdSlotsInput(badBg).valid, false);

  const badIconImg = cloneDefaultAdSlots();
  badIconImg[2].iconImageUrl = 'http://example.com/logo.png';
  assert.equal(validateAdSlotsInput(badIconImg).valid, false);
});

test('normalizeAdSlots falls back to defaults on invalid stored JSON and resolveAdThemeClasses handles unknown themes', () => {
  const fallback = normalizeAdSlots({ broken: true });
  assert.equal(fallback.length, 4);
  assert.equal(fallback[2].variant, 'social');
  assert.equal(fallback[2].icon, 'sprout');

  assert.equal(resolveAdThemeClasses('purple').swatch, 'bg-purple-500');
  assert.equal(resolveAdThemeClasses('unknown').swatch, 'bg-emerald-500');
});
