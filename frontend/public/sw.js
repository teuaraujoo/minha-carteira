// Service Worker mínimo para suporte à instalação PWA, fallback offline seguro
// e tela de carregamento instantânea em cold start (sem cache de dados financeiros).
// Nunca armazena dados de API (/api/*) nem páginas HTML autenticadas em cache.
const CACHE_NAME = "mc-offline-v3";
const PRECACHE_URLS = [
  "/offline",
  "/pwa-loading.html",
  "/logo.png",
  "/logo-white.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

// Após 10 min sem resposta bem-sucedida, considera abertura a frio (ex.: cold start no Render)
// e exibe /pwa-loading.html se o servidor não responder dentro do limiar abaixo.
const COLD_START_IDLE_MS = 10 * 60 * 1000;
const COLD_START_TIMEOUT_MS = 2500;
const GATEWAY_RETRY_STATUSES = new Set([502, 503, 504]);

let lastServerSuccessAt = 0;
let bypassLoadingUntil = 0;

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

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "MC_BYPASS_LOADING_ONCE") {
    bypassLoadingUntil = Date.now() + 15000;
  }
});

async function getCachedLoadingOrOffline() {
  const loadingPage = await caches.match("/pwa-loading.html");
  if (loadingPage) return loadingPage;
  const offlinePage = await caches.match("/offline");
  return offlinePage || Response.error();
}

async function getCachedOffline() {
  const offlinePage = await caches.match("/offline");
  return offlinePage || Response.error();
}

async function handleNavigationRequest(request) {
  const now = Date.now();
  const isWarmServer =
    lastServerSuccessAt > 0 && now - lastServerSuccessAt < COLD_START_IDLE_MS;
  const shouldBypassColdStartRace = isWarmServer || now < bypassLoadingUntil;

  // Quando o servidor já está acordado ou após o reload do loading shell,
  // nunca aborta a navegação (preservando integralmente rotação de cookies/sessão).
  if (shouldBypassColdStartRace) {
    try {
      const response = await fetch(request);
      if (GATEWAY_RETRY_STATUSES.has(response.status)) {
        return getCachedLoadingOrOffline();
      }
      lastServerSuccessAt = Date.now();
      return response;
    } catch {
      return getCachedOffline();
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, COLD_START_TIMEOUT_MS);

  try {
    const response = await fetch(request, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (GATEWAY_RETRY_STATUSES.has(response.status)) {
      return getCachedLoadingOrOffline();
    }

    lastServerSuccessAt = Date.now();
    return response;
  } catch {
    clearTimeout(timeoutId);
    if (timedOut && self.navigator && self.navigator.onLine !== false) {
      return getCachedLoadingOrOffline();
    }
    return getCachedOffline();
  }
}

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

  if (
    event.request.mode === "navigate" &&
    requestUrl.pathname !== "/offline" &&
    requestUrl.pathname !== "/pwa-loading.html"
  ) {
    event.respondWith(handleNavigationRequest(event.request));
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
