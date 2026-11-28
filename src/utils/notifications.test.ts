import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldTriggerDailyNotification,
  getNotificationStatusLabel,
  shouldAutoEnableNotificationsOnTrigger,
  shouldShowStatsNotificationCta,
} from './notifications';

test('shouldTriggerDailyNotification triggers only when enabled, granted, unsolved, and not yet notified today', () => {
  assert.equal(
    shouldTriggerDailyNotification({
      enabled: true,
      permission: 'granted',
      todayDateKey: '2026-11-21',
      lastNotifiedDateKey: null,
      hasUnsolvedPuzzleToday: true,
    }),
    true
  );

  // Already notified today -> false
  assert.equal(
    shouldTriggerDailyNotification({
      enabled: true,
      permission: 'granted',
      todayDateKey: '2026-11-21',
      lastNotifiedDateKey: '2026-11-21',
      hasUnsolvedPuzzleToday: true,
    }),
    false
  );

  // Previous day notified -> true for new day
  assert.equal(
    shouldTriggerDailyNotification({
      enabled: true,
      permission: 'granted',
      todayDateKey: '2026-11-22',
      lastNotifiedDateKey: '2026-11-21',
      hasUnsolvedPuzzleToday: true,
    }),
    true
  );

  // Disabled or permission not granted -> false
  assert.equal(
    shouldTriggerDailyNotification({
      enabled: false,
      permission: 'granted',
      todayDateKey: '2026-11-21',
      lastNotifiedDateKey: null,
      hasUnsolvedPuzzleToday: true,
    }),
    false
  );

  assert.equal(
    shouldTriggerDailyNotification({
      enabled: true,
      permission: 'denied',
      todayDateKey: '2026-11-21',
      lastNotifiedDateKey: null,
      hasUnsolvedPuzzleToday: true,
    }),
    false
  );

  // All puzzles already solved today -> false
  assert.equal(
    shouldTriggerDailyNotification({
      enabled: true,
      permission: 'granted',
      todayDateKey: '2026-11-21',
      lastNotifiedDateKey: null,
      hasUnsolvedPuzzleToday: false,
    }),
    false
  );
});

test('getNotificationStatusLabel returns accurate Persian status strings', () => {
  assert.equal(getNotificationStatusLabel('granted', true), 'اعلان روزانه فعال است');
  assert.equal(getNotificationStatusLabel('granted', false), 'اعلان روزانه غیرفعال است');
  assert.equal(getNotificationStatusLabel('denied', false), 'اعلان‌ها در مرورگر مسدود شده‌اند');
  assert.equal(
    getNotificationStatusLabel('unsupported', false),
    'مرورگر شما از اعلان پشتیبانی نمی‌کند'
  );
});

test('shouldAutoEnableNotificationsOnTrigger enables on first win and first login while respecting opt-out and denial', () => {
  // First win with default permission and not yet prompted -> true
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_win',
      permission: 'default',
      enabled: false,
      optedOut: false,
      alreadyAutoPromptedForTrigger: false,
    }),
    true
  );

  // First login with default permission -> true even if first_win happened earlier
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_login',
      permission: 'default',
      enabled: false,
      optedOut: false,
      alreadyAutoPromptedForTrigger: false,
    }),
    true
  );

  // Already granted in browser but not yet enabled in app -> silently turns ON
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_login',
      permission: 'granted',
      enabled: false,
      optedOut: false,
      alreadyAutoPromptedForTrigger: true,
    }),
    true
  );

  // Already prompted for same trigger with default permission -> do not spam
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_win',
      permission: 'default',
      enabled: false,
      optedOut: false,
      alreadyAutoPromptedForTrigger: true,
    }),
    false
  );

  // Explicitly opted out in Settings -> respect user choice
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_login',
      permission: 'default',
      enabled: false,
      optedOut: true,
      alreadyAutoPromptedForTrigger: false,
    }),
    false
  );

  // Already enabled or denied/unsupported -> false
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_win',
      permission: 'granted',
      enabled: true,
      optedOut: false,
      alreadyAutoPromptedForTrigger: false,
    }),
    false
  );
  assert.equal(
    shouldAutoEnableNotificationsOnTrigger({
      trigger: 'first_win',
      permission: 'denied',
      enabled: false,
      optedOut: false,
      alreadyAutoPromptedForTrigger: false,
    }),
    false
  );
});

test('shouldShowStatsNotificationCta shows CTA after 1 win or login only when notifications are not active', () => {
  assert.equal(
    shouldShowStatsNotificationCta({
      permission: 'default',
      enabled: false,
      optedOut: false,
      gamesWon: 0,
      isLoggedIn: false,
    }),
    false
  );
  assert.equal(
    shouldShowStatsNotificationCta({
      permission: 'default',
      enabled: false,
      optedOut: false,
      gamesWon: 1,
      isLoggedIn: false,
    }),
    true
  );
  assert.equal(
    shouldShowStatsNotificationCta({
      permission: 'default',
      enabled: false,
      optedOut: false,
      gamesWon: 0,
      isLoggedIn: true,
    }),
    true
  );
  assert.equal(
    shouldShowStatsNotificationCta({
      permission: 'granted',
      enabled: true,
      optedOut: false,
      gamesWon: 3,
      isLoggedIn: true,
    }),
    false
  );
});
