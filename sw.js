const CACHE = "buraq-offline-v55-receipt-hidpi";
const HOME = new URL("./index.html", self.location).href;
const ROOT = new URL("./", HOME).pathname;
const HOME_PATH = new URL(HOME).pathname;
const ASSETS = [HOME, "./manifest.webmanifest", "./receipt-share.js", "./receipt-viewer.js", "./vendor/pdfjs/pdf.min.mjs", "./vendor/pdfjs/pdf.worker.min.mjs", "./icon.svg?v=3", "./buraq-icon.png", "./buraq-icon.png?v=2"].map(path => new URL(path, HOME).href);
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
  if (request.method === "POST" && url.origin === self.location.origin && url.pathname === ROOT + "share-receipt") {
    event.respondWith(receiveReceipt(request));
    return;
  }
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(ROOT + ".receipt-inbox/")) { event.respondWith(new Response("",{status:404})); return; }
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

// Shared attachments are temporarily staged locally, never sent to the host or ledger.
const SHARE_CACHE = "buraq-shared-receipts-v1";
async function receiveReceipt(request) {
  const redirect = (key, value) => {
    const target = new URL(HOME);
    target.searchParams.set(key, value);
    return Response.redirect(target.href, 303);
  };
  try {
    const files = (await request.formData()).getAll("receipt");
    if (files.length !== 1 || !(files[0] instanceof File)) return redirect("receiptError", "one");
    const file = files[0];
    const type = file.type || ({pdf:"application/pdf",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp"})[file.name.split(".").pop().toLowerCase()];
    if (!["application/pdf","image/jpeg","image/png","image/webp"].includes(type) || !file.size || file.size > 15*1024*1024 || (type==="application/pdf" && file.size>400*1024)) return redirect("receiptError", "format");
    const cache = await caches.open(SHARE_CACHE);
    for (const key of await cache.keys()) {
      const old = await cache.match(key);
      if (Date.now()-Number(old?.headers.get("X-Receipt-Created")||0)>86400000) await cache.delete(key);
    }
    const id = crypto.randomUUID();
    await cache.put(new URL("./.receipt-inbox/"+id, HOME), new Response(file, {headers:{"Content-Type":type,"X-Receipt-Name":encodeURIComponent(file.name.slice(0,160)),"X-Receipt-Created":String(Date.now()),"Cache-Control":"no-store"}}));
    return redirect("sharedReceipt", id);
  } catch (_) { return redirect("receiptError", "storage"); }
}
