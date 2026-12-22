// Gör att sidan kan laddas om även när nätet strular. Nätet först, sparad kopia som reserv.
const CACHE = 'julklappskampen';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'keep') return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const urls = e.data.urls.filter((u) => new URL(u).origin === location.origin);
    for (const r of await cache.keys()) if (!urls.includes(r.url)) await cache.delete(r);
    await Promise.all(urls.map((u) => cache.add(u).catch(() => {})));
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const saved = () => caches.match(e.request, { ignoreSearch: true, ignoreVary: true });
    // Filer med hash i namnet ändras aldrig.
    if (url.pathname.includes('/assets/')) { const hit = await saved(); if (hit) return hit; }
    try {
      return await fetch(e.request, e.request.mode === 'navigate' ? { signal: AbortSignal.timeout?.(4000) } : {});
    } catch (err) {
      const hit = await saved();
      if (hit) return hit;
      throw err;
    }
  })());
});
