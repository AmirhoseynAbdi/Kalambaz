import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_UPDATE_ANNOUNCEMENT,
  isSafeUpdateImageUrl,
  shouldAutoShowUpdateAnnouncement,
  validateUpdateAnnouncementInput,
} from './updateAnnouncement.ts';

test('isSafeUpdateImageUrl allows local /updates/ and /api/social/media/ and https:// URLs only', () => {
  assert.equal(isSafeUpdateImageUrl('/updates/friend-streaks.png'), true);
  assert.equal(isSafeUpdateImageUrl('/api/social/media/0123456789abcdef0123456789abcdef.png'), true);
  assert.equal(isSafeUpdateImageUrl('https://kalambaz.ir/updates/photo.png'), true);
  assert.equal(isSafeUpdateImageUrl(''), true);

  assert.equal(isSafeUpdateImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUpdateImageUrl('data:image/png;base64,abc'), false);
  assert.equal(isSafeUpdateImageUrl('http://insecure.example/x.png'), false);
  assert.equal(isSafeUpdateImageUrl('/updates/../etc/passwd'), false);
});

test('validateUpdateAnnouncementInput accepts default patch notes and rejects unsafe image URLs', () => {
  const ok = validateUpdateAnnouncementInput({
    ...DEFAULT_UPDATE_ANNOUNCEMENT,
    enabled: true,
  });
  assert.equal(ok.valid, true);
  assert.ok(ok.value);
  assert.equal(ok.value.enabled, true);
  assert.ok(ok.value.sections.length >= 3);

  const badImg = validateUpdateAnnouncementInput({
    ...DEFAULT_UPDATE_ANNOUNCEMENT,
    enabled: true,
    sections: [
      {
        id: 'x',
        title: 'Test',
        description: 'Desc',
        highlights: [],
        imageUrl: 'javascript:alert(1)',
      },
    ],
  });
  assert.equal(badImg.valid, false);
});

test('shouldAutoShowUpdateAnnouncement shows once per triggerId and respects enabled flag', () => {
  const active = { ...DEFAULT_UPDATE_ANNOUNCEMENT, enabled: true, triggerId: 'trig-100' };
  assert.equal(shouldAutoShowUpdateAnnouncement(active, null), true);
  assert.equal(shouldAutoShowUpdateAnnouncement(active, 'trig-99'), true);
  assert.equal(shouldAutoShowUpdateAnnouncement(active, 'trig-100'), false);

  const disabled = { ...active, enabled: false };
  assert.equal(shouldAutoShowUpdateAnnouncement(disabled, null), false);
});
