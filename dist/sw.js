const CACHE_NAME = 'kalambaz-pwa-v6';
const META_CACHE_NAME = 'kalambaz-notif-meta-v1';
const PROFILE_CACHE_URL = '/_kalambaz_notif_profile';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-48x48.png',
  '/favicon-96x96.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-512.png',
  '/notification-badge-96.png',
  '/notif-icon-fire.png',
  '/notif-icon-amber.png',
  '/notif-icon-toxic.png',
  '/notif-icon-ice.png',
  '/notif-icon-chaos.png',
  '/apple-touch-icon.png',
];

const MOOD_ICON_PATHS = {
  fire: '/notif-icon-fire.png',
  amber: '/notif-icon-amber.png',
  toxic: '/notif-icon-toxic.png',
  ice: '/notif-icon-ice.png',
  chaos: '/notif-icon-chaos.png',
};

// Warm, natural Persian daily puzzle reminders (avoids alarmist/spam trigger phrases)
const DAILY_REMINDER_NOTIFICATIONS = [
  { mood: 'toxic', title: '🥦 معمای امروز کلمباز آماده است', body: '{name}، کلمات ۴، ۵ و ۶ حرفی امروز منتشر شدند.' },
  { mood: 'fire', title: 'کلمه امروز کلمباز را امتحان کن', body: '{name}، وقت یک دست کلمه‌بازی کوتاه و جذاب است.' },
  { mood: 'amber', title: 'یادآور استریک روزانه کلمباز', body: '{name}، با حل یک کلمه استریک امروزت را حفظ کن.' },
  { mood: 'chaos', title: 'چالش تازه کلمباز منتظرته', body: '{name}، فکر می‌کنی کلمه ۵ حرفی امروز را در چند حدس پیدا کنی؟' },
  { mood: 'ice', title: 'معمای جدید امروز در کلمباز', body: '{name}، جدول امروز آماده است؛ بیا ببینیم چطور پیش می‌رود.' },
  { mood: 'toxic', title: 'وقت بازی کلمه روزانه است', body: '{name}، دو دقیقه استراحت کن و کلمه امروز کلمباز را حدس بزن.' },
  { mood: 'fire', title: 'استریک روزانه‌ات را ادامه بده', body: '{name}، معماهای امروز کلمباز در دسترس هستند.' },
  { mood: 'amber', title: 'کلمباز امروزت آماده شده', body: '{name}، کلمه جدید امروز را همین حالا امتحان کن.' },
  { mood: 'chaos', title: 'یه دست کلمباز بزنیم؟', body: '{name}، ببین کلمه ۴ یا ۵ حرفی امروز را پیدا می‌کنی؟' },
  { mood: 'ice', title: 'کلمات تازه امروز منتشر شدند', body: '{name}، جدول ۴، ۵ و ۶ حرفی امروز منتظر حدس اولت است.' },
  { mood: 'fire', title: 'رکورد جدیدی در راه است', body: '{name}، معمای امروز کلمباز آماده حل شدن است.' },
  { mood: 'toxic', title: 'سلام {name}، معمای امروزت اینجاست', body: 'یک کلمه جدید برای تمرین ذهن در کلمباز آماده شده.' },
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== META_CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === PROFILE_CACHE_URL) return;

  // Network-first for HTML navigations so users always get fresh daily app updates
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Stale-while-revalidate for static assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

async function readNotificationProfile() {
  try {
    const cache = await caches.open(META_CACHE_NAME);
    const res = await cache.match(PROFILE_CACHE_URL);
    if (!res) return { username: '', lastIndex: null };
    const data = await res.json();
    return {
      username: typeof data?.username === 'string' ? data.username.trim() : '',
      lastIndex: typeof data?.lastIndex === 'number' ? data.lastIndex : null,
    };
  } catch {
    return { username: '', lastIndex: null };
  }
}

async function saveNotificationLastIndex(username, lastIndex) {
  try {
    const cache = await caches.open(META_CACHE_NAME);
    await cache.put(
      PROFILE_CACHE_URL,
      new Response(
        JSON.stringify({
          username: username || '',
          lastIndex,
          updatedAt: Date.now(),
        }),
        { headers: { 'Content-Type': 'application/json; charset=utf-8' } }
      )
    );
  } catch {}
}

function pickRandomSwNotification(username, lastIndex) {
  const count = DAILY_REMINDER_NOTIFICATIONS.length;
  const cleanName = username && username.trim() ? username.trim() : 'دوست عزیز';
  let idx = Math.floor(Math.random() * count);
  if (count > 1 && typeof lastIndex === 'number' && idx === lastIndex) {
    idx = (idx + 1) % count;
  }
  const chosen = DAILY_REMINDER_NOTIFICATIONS[idx] || DAILY_REMINDER_NOTIFICATIONS[0];
  return {
    index: idx,
    iconPath: MOOD_ICON_PATHS[chosen.mood] || '/icon-192.png',
    title: chosen.title.replace(/\{name\}/g, cleanName),
    body: chosen.body.replace(/\{name\}/g, cleanName),
  };
}

function base64UrlToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

// Handle real background Web Push notifications (with RFC 8291 encrypted payload) even when Chrome/PWA is closed
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const profile = await readNotificationProfile();
      const defaultBadgeUrl = new URL('/notification-badge-96.png', self.location.origin).href;

      let parsedPayload = null;
      if (event.data) {
        try {
          const parsed = event.data.json();
          if (parsed && typeof parsed === 'object') {
            parsedPayload = parsed;
          }
        } catch {
          try {
            const text = event.data.text();
            if (text) parsedPayload = { body: text };
          } catch {}
        }
      }

      // Fallback only for legacy empty wakeup pushes without an encrypted RFC 8291 payload
      if (!parsedPayload && self.registration && self.registration.pushManager) {
        try {
          const sub = await self.registration.pushManager.getSubscription();
          if (sub && sub.endpoint) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3500);
            try {
              const res = await fetch('/api/push/pending-notification', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ endpoint: sub.endpoint }),
                signal: controller.signal,
              });
              if (res.ok) {
                const pending = await res.json();
                if (pending && pending.hasNotification && pending.title && pending.body) {
                  parsedPayload = {
                    title: pending.title,
                    body: pending.body,
                    icon: pending.icon || '/notif-icon-fire.png',
                    tag: pending.tag || 'kalambaz-friend-nudge',
                    url: pending.url || '/',
                  };
                }
              }
            } finally {
              clearTimeout(timer);
            }
          }
        } catch {
          // Fall back cleanly to daily reminder notification
        }
      }

      const activeUsername =
        typeof parsedPayload?.username === 'string' && parsedPayload.username.trim()
          ? parsedPayload.username.trim()
          : profile.username;

      const picked = pickRandomSwNotification(activeUsername, profile.lastIndex);
      await saveNotificationLastIndex(activeUsername, picked.index);

      const resolveSameOriginAsset = (candidate, fallbackPath) => {
        const assetPath =
          typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//')
            ? candidate
            : fallbackPath;
        return new URL(assetPath, self.location.origin).href;
      };

      const cleanName = activeUsername || 'دوست عزیز';
      const title =
        typeof parsedPayload?.title === 'string' && parsedPayload.title
          ? parsedPayload.title.replace(/\{name\}/g, cleanName)
          : picked.title;
      const body =
        typeof parsedPayload?.body === 'string' && parsedPayload.body
          ? parsedPayload.body.replace(/\{name\}/g, cleanName)
          : picked.body;
      const url =
        typeof parsedPayload?.url === 'string' &&
        parsedPayload.url.startsWith('/') &&
        !parsedPayload.url.startsWith('//')
          ? parsedPayload.url
          : '/';
      const tag =
        typeof parsedPayload?.tag === 'string' && parsedPayload.tag
          ? parsedPayload.tag
          : 'kalambaz-daily-push';
      const renotify = parsedPayload?.renotify === true;

      await self.registration.showNotification(title, {
        body,
        icon: resolveSameOriginAsset(parsedPayload?.icon, picked.iconPath),
        badge: resolveSameOriginAsset(parsedPayload?.badge, '/notification-badge-96.png') || defaultBadgeUrl,
        dir: 'rtl',
        lang: 'fa-IR',
        tag,
        renotify,
        data: { url },
      });
    })()
  );
});

// Automatically re-subscribe if the browser rotates the push endpoint in the background
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keyRes = await fetch('/api/push/public-key');
        if (!keyRes.ok) return;
        const keyData = await keyRes.json();
        const publicKey = typeof keyData?.publicKey === 'string' ? keyData.publicKey.trim() : '';
        if (!publicKey) return;

        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(publicKey),
        });
        const json = newSub.toJSON();
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;

        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            endpoint: json.endpoint,
            keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          }),
        });
      } catch {}
    })()
  );
});

// Focus or open Kalambaz when the user taps a notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';
  const targetUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
