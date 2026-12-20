const CACHE = "buraq-offline-v4";
const HOME = new URL("./index.html", self.location).href;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll([HOME, new URL("./manifest.webmanifest", self.location).href, new URL("./icon.svg?v=3", self.location).href]))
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
      const current = await caches.open(CACHE);
      const requested = new URL(event.request.url);
      const home = new URL(HOME);
      // Prefer the current offline app shell over older query-string launch URLs.
      if (event.request.mode === "navigate" &&
          (requested.pathname === home.pathname || requested.pathname === new URL("./", HOME).pathname)) {
        return await current.match(event.request) || await current.match(HOME)
          || await caches.match(event.request) || await caches.match(HOME) || Response.error();
      }
      return await current.match(event.request) || await caches.match(event.request)
        || (event.request.mode === "navigate" ? await current.match(HOME) || await caches.match(HOME) : Response.error());
    })
  );
});
