const CACHE_NAME = 'med-tracker-shell-v2';
const SHELL_ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];

function getIconUrl() {
  return new URL('./icon.svg', self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && (url.pathname.endsWith('/') || url.pathname.includes('/assets/'))) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./')))
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'SHOW_REMINDER') return;

  const { title, body, tag } = data.payload || {};
  if (!title) return;

  const iconUrl = getIconUrl();
  event.waitUntil(
    self.registration.showNotification(title, {
      body: body || '',
      tag: tag || 'med-tracker-reminder',
      icon: iconUrl,
      badge: iconUrl,
      requireInteraction: true,
    })
  );
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = { title: 'Medicine & Meal Reminder', body: 'You have a scheduled activity.' };
  try {
    payload = event.data.json();
  } catch {
    payload.body = event.data.text();
  }
  const iconUrl = getIconUrl();
  event.waitUntil(
    self.registration.showNotification(payload.title || 'Medicine & Meal Reminder', {
      body: payload.body || '',
      tag: payload.tag || 'med-tracker-push',
      icon: iconUrl,
      badge: iconUrl,
      requireInteraction: true,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = self.registration.scope || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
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
