const CACHE = "buraq-offline-v38-jaser-cutting-comparison";
const HOME = new URL("./index.html", self.location).href;
const ROOT = new URL("./", HOME).pathname;
const HOME_PATH = new URL(HOME).pathname;
const ASSETS = [HOME, "./manifest.webmanifest", "./icon.svg?v=3", "./buraq-icon.png", "./buraq-icon.png?v=2"].map(path => new URL(path, HOME).href);
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS.map(url => new Request(url, {cache:"reload"})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const isHome = request.mode === "navigate" && (url.pathname === HOME_PATH || url.pathname === ROOT);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // All app launch URLs share one fresh app shell, including old query links.
    try {
      const response = await fetch(isHome ? HOME : request, isHome ? {cache:"no-store"} : undefined);
      if (response.ok) {
        try { await cache.put(isHome ? HOME : request, response.clone()); } catch (_) {}
        return response;
      }
      if (!isHome) return response;
    } catch (_) {}
    if (isHome) return await cache.match(HOME) || Response.error();
    return await cache.match(request) || (request.mode === "navigate" ? await cache.match(HOME) : undefined)
      || await caches.match(request) || Response.error();
  })());
});
