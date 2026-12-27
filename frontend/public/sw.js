// Service Worker mínimo para suporte à instalação PWA e fallback offline seguro.
// Nunca armazena dados de API (/api/*) nem páginas HTML autenticadas em cache.
const CACHE_NAME = "mc-offline-v1";
const PRECACHE_URLS = [
  "/offline",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("mc-offline-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") {
    return;
  }

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  // Requisições de API nunca são interceptadas ou cacheadas pelo Service Worker.
  if (requestUrl.pathname.startsWith("/api/")) {
    return;
  }

  // Navegações usam exclusivamente a rede; apenas em falha offline servem /offline em cache.
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(async () => {
        const offlinePage = await caches.match("/offline");
        return offlinePage || Response.error();
      }),
    );
    return;
  }

  if (
    PRECACHE_URLS.includes(requestUrl.pathname) ||
    requestUrl.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches
        .match(event.request)
        .then((cached) => cached || fetch(event.request)),
    );
  }
});
