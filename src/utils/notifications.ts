import { getSessionToken } from './api';

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';
export type NotificationAutoTrigger = 'first_win' | 'first_login';
export type NotificationMood = 'fire' | 'amber' | 'toxic' | 'ice' | 'chaos';

export interface RageBaitNotificationTemplate {
  mood: NotificationMood;
  title: string;
  body: string;
}

export interface RenderedRageBaitNotification {
  index: number;
  mood: NotificationMood;
  iconPath: string;
  title: string;
  body: string;
}

const NOTIF_ENABLED_KEY = 'kalabaz_notifications_enabled_v1';
const NOTIF_OPTED_OUT_KEY = 'kalabaz_notifications_opted_out_v1';
const LAST_NOTIFIED_DATE_KEY = 'kalabaz_last_notified_date_v1';
const LAST_NOTIF_INDEX_KEY = 'kalabaz_last_notif_idx_v1';
const AUTO_PROMPT_PREFIX = 'kalabaz_notif_auto_prompted_';
const SW_META_CACHE_NAME = 'kalambaz-notif-meta-v1';
const SW_PROFILE_CACHE_URL = '/_kalambaz_notif_profile';

export const NOTIFICATION_MOOD_ICON_PATHS: Record<NotificationMood, string> = {
  fire: '/notif-icon-fire.png',
  amber: '/notif-icon-amber.png',
  toxic: '/notif-icon-toxic.png',
  ice: '/notif-icon-ice.png',
  chaos: '/notif-icon-chaos.png',
};

/**
 * Friendly, natural Persian daily puzzle reminder pool.
 * Uses `{name}` for the player's username (falls back to «رفیق» for guests)
 * and avoids scare/alarmist phrasing that triggers browser anti-spam detectors.
 */
export const RAGE_BAIT_NOTIFICATIONS: readonly RageBaitNotificationTemplate[] = [
  { mood: 'fire', title: '🥦 معمای امروز کلمباز آماده است', body: '{name}، کلمات ۴، ۵ و ۶ حرفی امروز منتشر شدند.' },
  { mood: 'amber', title: 'یادآور استریک روزانه کلمباز', body: '{name}، با حل یک کلمه استریک امروزت را حفظ کن.' },
  { mood: 'chaos', title: 'چالش تازه کلمباز منتظرته', body: '{name}، فکر می‌کنی کلمه ۵ حرفی امروز را در چند حدس پیدا کنی؟' },
  { mood: 'toxic', title: 'سلام {name}، معمای امروزت اینجاست', body: 'یک کلمه جدید برای تمرین ذهن در کلمباز آماده شده.' },
  { mood: 'ice', title: 'معمای جدید امروز در کلمباز', body: '{name}، جدول امروز آماده است؛ بیا ببینیم چطور پیش می‌رود.' },
  { mood: 'fire', title: 'کلمه امروز کلمباز را امتحان کن', body: '{name}، وقت یک دست کلمه‌بازی کوتاه و جذاب است.' },
  { mood: 'chaos', title: 'یه دست کلمباز بزنیم؟', body: '{name}، ببین کلمه ۴ یا ۵ حرفی امروز را پیدا می‌کنی؟' },
  { mood: 'amber', title: 'کلمباز امروزت آماده شده', body: '{name}، کلمه جدید امروز را همین حالا امتحان کن.' },
  { mood: 'toxic', title: 'وقت بازی کلمه روزانه است', body: '{name}، دو دقیقه استراحت کن و کلمه امروز کلمباز را حدس بزن.' },
  { mood: 'ice', title: 'کلمات تازه امروز منتشر شدند', body: '{name}، جدول ۴، ۵ و ۶ حرفی امروز منتظر حدس اولت است.' },
  { mood: 'fire', title: 'استریک روزانه‌ات را ادامه بده', body: '{name}، معماهای امروز کلمباز در دسترس هستند.' },
  { mood: 'chaos', title: 'رکورد جدیدی در راه است', body: '{name}، معمای امروز کلمباز آماده حل شدن است.' },
];

/**
 * Pure helper: pick a random short Persian rage-bait notification, interpolate username,
 * avoid repeating the immediately previous notification index, and attach its colored mood icon.
 */
export function pickRandomRageBaitNotification(
  username?: string | null,
  lastIndex?: number | null,
  rng: () => number = Math.random
): RenderedRageBaitNotification {
  const count = RAGE_BAIT_NOTIFICATIONS.length;
  const cleanName = typeof username === 'string' && username.trim() ? username.trim() : 'رفیق';

  let idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * count);
  if (count > 1 && typeof lastIndex === 'number' && idx === lastIndex) {
    idx = (idx + 1) % count;
  }

  const chosen = RAGE_BAIT_NOTIFICATIONS[idx] || RAGE_BAIT_NOTIFICATIONS[0];
  return {
    index: idx,
    mood: chosen.mood,
    iconPath: NOTIFICATION_MOOD_ICON_PATHS[chosen.mood] || '/icon-192.png',
    title: chosen.title.replace(/\{name\}/g, cleanName),
    body: chosen.body.replace(/\{name\}/g, cleanName),
  };
}

/**
 * Persist the active player's username into a lightweight Cache API entry shared with
 * the Service Worker so background Web Push wakeups can personalize rage-bait notifications
 * even when Chrome/PWA is completely closed.
 */
export async function syncNotificationProfileToSw(username?: string | null): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cleanName = typeof username === 'string' && username.trim() ? username.trim() : '';
    const cache = await window.caches.open(SW_META_CACHE_NAME);
    let existingLastIndex: number | null = null;
    try {
      const prevRes = await cache.match(SW_PROFILE_CACHE_URL);
      if (prevRes) {
        const prevData = await prevRes.json();
        if (typeof prevData?.lastIndex === 'number') {
          existingLastIndex = prevData.lastIndex;
        }
      }
    } catch {}

    await cache.put(
      SW_PROFILE_CACHE_URL,
      new Response(
        JSON.stringify({
          username: cleanName,
          lastIndex: existingLastIndex,
          updatedAt: Date.now(),
        }),
        {
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }
      )
    );
  } catch {}
}

/**
 * Pure helper: determine whether push notifications should automatically re-activate
 * on milestone events.
 *
 * IMPORTANT (Chrome Anti-Spam Compliance):
 * NEVER auto-prompt `Notification.requestPermission()` when `permission === 'default'` —
 * browsers classify unsolicited permission prompts without an explicit notification button
 * click as spam/abusive notifications. Only silently re-enable & sync push subscription
 * when the user has ALREADY granted notification permission (`permission === 'granted'`).
 */
export function shouldAutoEnableNotificationsOnTrigger(params: {
  trigger: NotificationAutoTrigger;
  permission: NotificationPermissionState;
  enabled: boolean;
  optedOut: boolean;
  alreadyAutoPromptedForTrigger: boolean;
}): boolean {
  if (params.permission !== 'granted') return false;
  if (params.optedOut) return false;
  return !params.enabled;
}

/**
 * Pure helper: whether to show a compact one-tap notification activation CTA in StatsModal
 * for players who have won at least once or signed in, if push notifications aren't active yet.
 */
export function shouldShowStatsNotificationCta(params: {
  permission: NotificationPermissionState;
  enabled: boolean;
  optedOut: boolean;
  gamesWon: number;
  isLoggedIn: boolean;
}): boolean {
  if (params.gamesWon < 1 && !params.isLoggedIn) return false;
  if (params.optedOut) return false;
  if (params.permission === 'unsupported' || params.permission === 'denied') return false;
  if (params.permission === 'granted' && params.enabled) return false;
  return true;
}

/**
 * Pure helper: determine whether a local fallback reminder should fire.
 * Never fires while the user is actively viewing the page (`isPageVisible === true`) —
 * background reminders are delivered via real encrypted server Web Push instead.
 */
export function shouldTriggerDailyNotification(params: {
  enabled: boolean;
  permission: NotificationPermissionState;
  todayDateKey: string;
  lastNotifiedDateKey: string | null;
  hasUnsolvedPuzzleToday: boolean;
  isPageVisible?: boolean;
}): boolean {
  if (params.isPageVisible) return false;
  if (!params.enabled) return false;
  if (params.permission !== 'granted') return false;
  if (!params.hasUnsolvedPuzzleToday) return false;
  if (!params.todayDateKey) return false;
  return params.lastNotifiedDateKey !== params.todayDateKey;
}

/**
 * Pure helper: Persian status summary for UI badges.
 */
export function getNotificationStatusLabel(
  permission: NotificationPermissionState,
  enabled: boolean
): string {
  if (permission === 'unsupported') return 'مرورگر شما از اعلان پشتیبانی نمی‌کند';
  if (permission === 'denied') return 'اعلان‌ها در مرورگر مسدود شده‌اند';
  if (permission === 'granted' && enabled) return 'اعلان روزانه فعال است';
  return 'اعلان روزانه غیرفعال است';
}

/**
 * Pure helper: convert a base64url VAPID public key string into a Uint8Array for PushManager.subscribe.
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export function isDailyNotificationEnabled(): boolean {
  try {
    return localStorage.getItem(NOTIF_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setDailyNotificationEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(NOTIF_ENABLED_KEY, enabled ? '1' : '0');
  } catch {}
}

export function isNotificationsOptedOut(): boolean {
  try {
    return localStorage.getItem(NOTIF_OPTED_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setNotificationsOptedOut(optedOut: boolean): void {
  try {
    if (optedOut) {
      localStorage.setItem(NOTIF_OPTED_OUT_KEY, '1');
    } else {
      localStorage.removeItem(NOTIF_OPTED_OUT_KEY);
    }
  } catch {}
}

export function hasAutoPromptedNotificationTrigger(trigger: NotificationAutoTrigger): boolean {
  try {
    return localStorage.getItem(`${AUTO_PROMPT_PREFIX}${trigger}_v1`) === '1';
  } catch {
    return false;
  }
}

export function markAutoPromptedNotificationTrigger(trigger: NotificationAutoTrigger): void {
  try {
    localStorage.setItem(`${AUTO_PROMPT_PREFIX}${trigger}_v1`, '1');
  } catch {}
}

export function getLastNotifiedDate(): string | null {
  try {
    return localStorage.getItem(LAST_NOTIFIED_DATE_KEY);
  } catch {
    return null;
  }
}

export function markDateNotified(dateKey: string): void {
  try {
    localStorage.setItem(LAST_NOTIFIED_DATE_KEY, dateKey);
  } catch {}
}

async function sendSubscriptionToServer(subscription: PushSubscription): Promise<boolean> {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return false;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getSessionToken();
  if (token && !token.startsWith('local:')) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Subscribe the browser's Service Worker to real background Web Push using the server's VAPID key.
 * Automatically replaces any stale subscription bound to an old VAPID key.
 */
export async function subscribeToWebPush(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return false;
  }

  try {
    const keyRes = await fetch('/api/push/public-key');
    if (!keyRes.ok) return false;
    const keyData = await keyRes.json();
    const publicKey = typeof keyData?.publicKey === 'string' ? keyData.publicKey.trim() : '';
    if (!publicKey) return false;

    const reg = await navigator.serviceWorker.ready;
    if (!reg || !reg.pushManager) return false;

    const expectedKeyBytes = urlBase64ToUint8Array(publicKey);
    let subscription = await reg.pushManager.getSubscription();

    if (subscription) {
      const existingKeyBuf = subscription.options?.applicationServerKey;
      const existingKeyBytes = existingKeyBuf ? new Uint8Array(existingKeyBuf) : null;
      if (existingKeyBytes && !bytesEqual(existingKeyBytes, expectedKeyBytes)) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
    }

    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: expectedKeyBytes,
      });
    }

    return await sendSubscriptionToServer(subscription);
  } catch {
    return false;
  }
}

/**
 * Send a real end-to-end encrypted Web Push test from the backend to this device's Service Worker.
 */
export async function sendServerTestPush(): Promise<{
  ok: boolean;
  viaServer: boolean;
  expired?: boolean;
  error?: string;
}> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return { ok: false, viaServer: false };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      const subscribed = await subscribeToWebPush();
      if (!subscribed) return { ok: false, viaServer: false };
      subscription = await reg.pushManager.getSubscription();
    }
    if (!subscription?.endpoint) {
      return { ok: false, viaServer: false };
    }

    // Ensure backend has the latest keys for this subscription before dispatching test
    await sendSubscriptionToServer(subscription);

    const res = await fetch('/api/push/test-self', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return { ok: true, viaServer: true };
    }
    return {
      ok: false,
      viaServer: true,
      expired: Boolean(data?.expired) || res.status === 410,
      error: typeof data?.error === 'string' ? data.error : undefined,
    };
  } catch {
    return { ok: false, viaServer: false };
  }
}

/**
 * Re-sync an existing PushSubscription with the server (e.g., right after the user logs in).
 */
export async function syncExistingPushSubscription(): Promise<void> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    getBrowserNotificationPermission() !== 'granted' ||
    !isDailyNotificationEnabled()
  ) {
    return;
  }

  try {
    await subscribeToWebPush();
  } catch {}
}

/**
 * Unsubscribe the device from background Web Push and delete the endpoint from the backend.
 */
export async function unsubscribeFromWebPush(): Promise<void> {
  setDailyNotificationEnabled(false);
  setNotificationsOptedOut(true);
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window)
  ) {
    return;
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    const existing = await reg.pushManager.getSubscription();
    if (!existing) return;

    const endpoint = existing.endpoint;
    await existing.unsubscribe().catch(() => {});

    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    }).catch(() => {});
  } catch {}
}

/**
 * Pure helper: build NotificationOptions with absolute colored mood icon & monochrome badge URLs
 * so desktop browsers and Android Chrome reliably display the Kalambaz broccoli icon.
 */
export function buildNotificationOptions(
  body: string,
  tag = 'kalambaz-daily',
  origin?: string,
  iconPath = '/icon-192.png'
): NotificationOptions {
  const baseOrigin =
    origin || (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  const safeIconPath =
    typeof iconPath === 'string' && iconPath.startsWith('/') && !iconPath.startsWith('//')
      ? iconPath
      : '/icon-192.png';
  const resolveAsset = (assetPath: string) =>
    baseOrigin ? `${baseOrigin.replace(/\/+$/, '')}${assetPath}` : assetPath;

  return {
    body,
    icon: resolveAsset(safeIconPath),
    badge: resolveAsset('/notification-badge-96.png'),
    dir: 'rtl',
    lang: 'fa-IR',
    tag,
  };
}

/**
 * Display a browser/PWA notification using ServiceWorkerRegistration when available
 * (required on Android Chrome), falling back to window.Notification on desktop.
 */
export async function showKalabazNotification(
  title: string,
  body: string,
  tag = 'kalambaz-daily',
  iconPath = '/icon-192.png'
): Promise<boolean> {
  if (getBrowserNotificationPermission() !== 'granted') {
    return false;
  }

  const options = buildNotificationOptions(body, tag, undefined, iconPath);

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall through to window.Notification
  }

  try {
    new window.Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

/**
 * Pick and display a randomized short Persian rage-bait notification personalized
 * with the player's username and a matching Duolingo-style colored mood icon.
 */
export async function showDailyRageBaitNotification(
  username?: string | null,
  tag = 'kalambaz-daily'
): Promise<boolean> {
  let lastIndex: number | null = null;
  try {
    const raw = localStorage.getItem(LAST_NOTIF_INDEX_KEY);
    if (raw !== null && /^\d+$/.test(raw)) {
      lastIndex = Number(raw);
    }
  } catch {}

  const picked = pickRandomRageBaitNotification(username, lastIndex);
  try {
    localStorage.setItem(LAST_NOTIF_INDEX_KEY, String(picked.index));
  } catch {}

  return showKalabazNotification(picked.title, picked.body, tag, picked.iconPath);
}

/**
 * Request notification permission, subscribe to real Web Push on the backend, and send a confirmation notification.
 */
export async function requestAndEnableNotifications(options?: {
  silentWelcome?: boolean;
  username?: string | null;
}): Promise<{
  ok: boolean;
  permission: NotificationPermissionState;
  pushSubscribed: boolean;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { ok: false, permission: 'unsupported', pushSubscribed: false };
  }

  let permission = window.Notification.permission;
  if (permission === 'default') {
    try {
      permission = await window.Notification.requestPermission();
    } catch {
      return { ok: false, permission: getBrowserNotificationPermission(), pushSubscribed: false };
    }
  }

  if (permission === 'granted') {
    setNotificationsOptedOut(false);
    setDailyNotificationEnabled(true);
    void syncNotificationProfileToSw(options?.username);
    const pushSubscribed = await subscribeToWebPush();
    if (!options?.silentWelcome) {
      const cleanName =
        typeof options?.username === 'string' && options.username.trim()
          ? options.username.trim()
          : 'دوست عزیز';
      await showKalabazNotification(
        '🥦 اعلان روزانه کلمباز فعال شد',
        `${cleanName}، هر روز معمای جدید و تلنگر دوستان برایت ارسال می‌شود.`,
        'kalambaz-welcome',
        NOTIFICATION_MOOD_ICON_PATHS.toxic
      );
    }
    return { ok: true, permission: 'granted', pushSubscribed };
  }

  setDailyNotificationEnabled(false);
  return { ok: false, permission, pushSubscribed: false };
}

/**
 * Automatically enable (or request permission for) Web Push notifications on first win or first login.
 * Respects explicit user opt-out in Settings and avoids repeating the browser prompt for the same trigger.
 */
export async function autoEnableNotificationsOnMilestone(
  trigger: NotificationAutoTrigger,
  username?: string | null
): Promise<{
  attempted: boolean;
  ok: boolean;
  permission: NotificationPermissionState;
  pushSubscribed: boolean;
}> {
  const permission = getBrowserNotificationPermission();
  const enabled = isDailyNotificationEnabled();
  const optedOut = isNotificationsOptedOut();
  const alreadyPrompted = hasAutoPromptedNotificationTrigger(trigger);

  if (
    !shouldAutoEnableNotificationsOnTrigger({
      trigger,
      permission,
      enabled,
      optedOut,
      alreadyAutoPromptedForTrigger: alreadyPrompted,
    })
  ) {
    return { attempted: false, ok: permission === 'granted' && enabled, permission, pushSubscribed: false };
  }

  if (permission === 'default') {
    markAutoPromptedNotificationTrigger(trigger);
  }

  const res = await requestAndEnableNotifications({
    silentWelcome: permission === 'granted',
    username,
  });
  return { attempted: true, ...res };
}
