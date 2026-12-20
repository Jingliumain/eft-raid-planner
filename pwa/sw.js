// The build supplies a versioned list of static assets for this scope.
// Task data, map downloads and progress stay in the app's existing IndexedDB.
const prefix = "eft-raid-planner:" + self.registration.scope + ":";
const cacheName = prefix + __VERSION__;
const files = new Set(
  __FILES__.map((file) => new URL(file, self.registration.scope).href),
);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        Array.from(files, (url) => new Request(url, { cache: "reload" })),
      );
    })(),
  );
});

// Let open windows finish using their current build before replacing it.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName)
          await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    !request.url.startsWith(self.registration.scope)
  )
    return;
  const url = new URL(request.url);
  url.search = "";
  if (url.href === self.registration.scope) url.pathname += "index.html";
  if (!files.has(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      return (await cache.match(url.href)) ?? fetch(request);
    })(),
  );
});
