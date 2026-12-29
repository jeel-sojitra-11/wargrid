// Vite supplies the hashed game asset list. Sessions and game traffic bypass storage.
const files = ASSET_LIST;
const cacheName = "wargrid-REVISION";
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("wargrid-") && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !files.includes(url.pathname)
  )
    return;
  e.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) => (await cache.match(url.pathname)) || fetch(e.request),
      ),
  );
});
