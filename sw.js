const CACHE = "buraq-offline-v2";
const HOME = new URL("./index.html", self.location).href;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll([HOME, new URL("./manifest.webmanifest", self.location).href, new URL("./buraq-icon.png?v=2", self.location).href]))
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  if (new URL(event.request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => {
          cache.put(event.request, copy);
        });
      }
      return response;
    }).catch(async () => {
      return await caches.open(CACHE).then(cache => cache.match(event.request)) || await caches.match(event.request)
        || (event.request.mode === "navigate"
          ? await caches.match(HOME)
          : Response.error());
    })
  );
});
