import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VEGGIE_ACCESSORIES,
  VEGGIE_BACKDROPS,
  VEGGIE_EXPRESSIONS,
  VEGGIE_KINDS,
  areAvatarsEqual,
  extractStoredVeggieAvatar,
  getDefaultVeggieAvatar,
  randomizeVeggieAvatar,
  sanitizeVeggieAvatar,
} from './veggieAvatar';

test('getDefaultVeggieAvatar is deterministic per username and falls back to broccoli for guest', () => {
  const guest = getDefaultVeggieAvatar(null);
  assert.equal(guest.veggie, 'broccoli');
  assert.equal(guest.backdrop, 'mint');

  const first = getDefaultVeggieAvatar('سارا');
  const second = getDefaultVeggieAvatar('  سارا  ');
  assert.deepEqual(first, second);
  assert.ok(VEGGIE_KINDS.some((v) => v.id === first.veggie));
  assert.ok(VEGGIE_EXPRESSIONS.some((v) => v.id === first.expression));
  assert.ok(VEGGIE_ACCESSORIES.some((v) => v.id === first.accessory));
  assert.ok(VEGGIE_BACKDROPS.some((v) => v.id === first.backdrop));
});

test('sanitizeVeggieAvatar preserves valid fields and replaces invalid values safely', () => {
  const sanitized = sanitizeVeggieAvatar(
    {
      veggie: 'carrot',
      expression: 'invalid_mood',
      accessory: 'crown',
      backdrop: '<script>',
    },
    'آرش'
  );
  const fallback = getDefaultVeggieAvatar('آرش');
  assert.equal(sanitized.veggie, 'carrot');
  assert.equal(sanitized.expression, fallback.expression);
  assert.equal(sanitized.accessory, 'crown');
  assert.equal(sanitized.backdrop, fallback.backdrop);
});

test('extractStoredVeggieAvatar returns undefined for partial/corrupt payloads and config for valid payloads', () => {
  assert.equal(extractStoredVeggieAvatar(null), undefined);
  assert.equal(extractStoredVeggieAvatar({ veggie: 'tomato' }), undefined);
  const valid = {
    veggie: 'avocado' as const,
    expression: 'cool' as const,
    accessory: 'chef' as const,
    backdrop: 'plum' as const,
  };
  assert.deepEqual(extractStoredVeggieAvatar(valid), valid);
  assert.equal(areAvatarsEqual(valid, { ...valid }), true);
  assert.equal(areAvatarsEqual(valid, { ...valid, veggie: 'corn' }), false);
});

test('randomizeVeggieAvatar always produces valid options from all catalogs', () => {
  for (let i = 0; i < 20; i++) {
    const seed = i / 20;
    const picked = randomizeVeggieAvatar(() => seed);
    assert.ok(VEGGIE_KINDS.some((v) => v.id === picked.veggie));
    assert.ok(VEGGIE_EXPRESSIONS.some((v) => v.id === picked.expression));
    assert.ok(VEGGIE_ACCESSORIES.some((v) => v.id === picked.accessory));
    assert.ok(VEGGIE_BACKDROPS.some((v) => v.id === picked.backdrop));
  }
});
