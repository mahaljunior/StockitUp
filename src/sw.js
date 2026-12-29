const CACHE = 'stockitup-shell-v33';
const SUPABASE_SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.90.0';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(['/', '/receipt.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png']);
    // Keep the exact, version-pinned Supabase client available for offline startup.
    try {
      const response = await fetch(SUPABASE_SDK_URL, { mode: 'cors', credentials: 'omit', cache: 'reload' });
      if (response.ok && response.type !== 'opaque') await cache.put(SUPABASE_SDK_URL, response.clone());
    } catch (error) {
      // Do not fail installation; online use still works and the SDK is cached on a later visit.
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requestUrl = new URL(event.request.url);
  const sameOrigin = requestUrl.origin === self.location.origin;
  const isSupabaseSdk = event.request.url === SUPABASE_SDK_URL;
  if (!sameOrigin && !isSupabaseSdk) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request);
      if (response && response.ok && response.type !== 'opaque') {
        await cache.put(event.request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      const cached = await cache.match(event.request);
      if (cached) return cached;
      if (sameOrigin) {
        const shell = await cache.match('/');
        if (shell) return shell;
      }
      return new Response('This offline dependency has not been cached on this device. Connect once and reload StockitUP.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL('/', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin)) {
        await client.focus();
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});