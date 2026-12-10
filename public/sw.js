/*
 * Lianxi PWA shell service worker (phase 1, plain JS, no Workbox).
 *
 * Strategy by request class:
 *   - navigations (request.mode === "navigate"): network-updating cache.
 *     Fetch fresh HTML, update the shell cache, fall back to the cached page,
 *     then to /offline. This keeps pages current while still working offline.
 *   - /_next/static/* , /icons/* , /manifest.webmanifest : cache-first.
 *     Next's static assets are content-hashed, so caching them is safe.
 *   - /api/* : network-only, never cached or intercepted. Offline API calls
 *     fail honestly instead of showing stale data.
 *   - everything else: untouched (normal network behaviour).
 *
 * Registration is production-only (see src/components/pwa-register.tsx), so
 * dev-mode HMR is never cached. Test with `npm run build && npm run start`.
 */
const VERSION = "lianxi-pwa-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const STATIC_CACHE = `${VERSION}-static`;

/** Core routes pre-cached on install so the shell works on a cold offline load. */
const CORE_ROUTES = [
  "/",
  "/dashboard",
  "/login",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.svg",
  "/icons/icon-512.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // allSettled: a single auth redirect or transient failure must not break
      // the whole install; the runtime strategies still fill gaps on first use.
      await Promise.allSettled(CORE_ROUTES.map((url) => cache.add(url)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("lianxi-pwa-") &&
              key !== SHELL_CACHE &&
              key !== STATIC_CACHE,
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // API: network-only. Never cache; let failures surface as offline errors.
  if (url.pathname.startsWith("/api/")) return;

  // Navigations: network-updating cache with an offline fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cached = await caches.match(request);
          if (cached) return cached;
          const offline = await caches.match("/offline");
          return offline ?? Response.error();
        }
      })(),
    );
    return;
  }

  // Content-hashed static assets + icons + manifest: cache-first.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(STATIC_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      })(),
    );
  }
});
