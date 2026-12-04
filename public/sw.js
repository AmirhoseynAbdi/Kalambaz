const CACHE_NAME = 'kalambaz-pwa-v5';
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

const RAGE_BAIT_NOTIFICATIONS = [
  { mood: 'fire', title: '🔥 {name}، کم آوردی؟', body: 'کلمه امروز سخته، فکر نکنم از پسش بربیای... 😏' },
  { mood: 'amber', title: '⏰ استریکت داره میپره {name}!', body: 'دو دقیقه وقت نداری یا میترسی ببازی؟' },
  { mood: 'chaos', title: '👀 بقیه حل کردن {name}...', body: 'فقط تو موندی! کلمه امروز رو ببین.' },
  { mood: 'toxic', title: '🥦 {name}، مغزت خاموش شده؟', body: 'کلمه امروز ۲ ثانیه کار داره، بیا ثابت کن.' },
  { mood: 'ice', title: '🥶 استریک {name} یخ زد!', body: 'یه روز نیای همه زحمتات میپره ها...' },
  { mood: 'fire', title: '😤 {name}، قهر کردی؟', body: 'دیروز که خیلی ادعات میشد، پس کجایی؟' },
  { mood: 'chaos', title: '😈 شرط میبندم نمیتونی {name}!', body: 'کلمه ۵ حرفی امروز اشکتو درمیاره.' },
  { mood: 'amber', title: '🚨 اخطار به {name}!', body: 'بروکلی کلمباز از دستت شاکی شده. بیا یه دست بزن.' },
  { mood: 'toxic', title: '🤭 {name}، جا زدی؟', body: 'همه دارن رکورد میزنن، تو هنوز نیومدی!' },
  { mood: 'ice', title: '💔 {name}، ما رو یادت رفت...', body: 'کلمباز تنها مونده. فقط یه کلمه حدس بزن!' },
  { mood: 'fire', title: '🔥 {name}، اینو حل کن ببینم!', body: '۹۰٪ امروز تو ۶ حرفی گیر کردن، تو چی؟' },
  { mood: 'chaos', title: '⚡ {name}، وقت کمه!', body: 'رقیبات ازت جلو زدن، جدول منتظرته.' },
  { mood: 'amber', title: '👀 {name}، هنوز اسکرول میکنی؟', body: 'به جای گوشی‌گردی الکی، کلمه امروزو بزن!' },
  { mood: 'toxic', title: '🧠 {name}، لغت‌هات تموم شد؟', body: 'بیا ببینیم امروز تو چند حدس میبازی 😜' },
  { mood: 'ice', title: '⏳ آخرین اخطار به {name}!', body: 'نصف روز رفت و هنوز یه دونه هم حل نکردی!' },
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
  const count = RAGE_BAIT_NOTIFICATIONS.length;
  const cleanName = username && username.trim() ? username.trim() : 'رفیق';
  let idx = Math.floor(Math.random() * count);
  if (count > 1 && typeof lastIndex === 'number' && idx === lastIndex) {
    idx = (idx + 1) % count;
  }
  const chosen = RAGE_BAIT_NOTIFICATIONS[idx] || RAGE_BAIT_NOTIFICATIONS[0];
  return {
    index: idx,
    iconPath: MOOD_ICON_PATHS[chosen.mood] || '/icon-192.png',
    title: chosen.title.replace(/\{name\}/g, cleanName),
    body: chosen.body.replace(/\{name\}/g, cleanName),
  };
}

// Handle real background Web Push notifications even when Chrome/PWA is closed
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

      if (!parsedPayload && self.registration && self.registration.pushManager) {
        try {
          const sub = await self.registration.pushManager.getSubscription();
          if (sub && sub.endpoint) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3000);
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
        const path =
          typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//')
            ? candidate
            : fallbackPath;
        return new URL(path, self.location.origin).href;
      };

      const cleanName = activeUsername || 'رفیق';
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

      await self.registration.showNotification(title, {
        body,
        icon: resolveSameOriginAsset(parsedPayload?.icon, picked.iconPath),
        badge: resolveSameOriginAsset(parsedPayload?.badge, '/notification-badge-96.png') || defaultBadgeUrl,
        dir: 'rtl',
        lang: 'fa-IR',
        tag,
        renotify: true,
        data: { url },
      });
    })()
  );
});

// Focus or open Kalambaz when the user taps a daily reminder notification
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
