// Service worker Ustify : network-first pour les pages (toujours la dernière
// version en ligne = mises à jour automatiques), cache-first pour les assets
// immuables (_expo, assets), repli hors-ligne sur index.html en cache.
const CACHE = "ustify-v1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Navigations : réseau d'abord, cache en secours (hors-ligne)
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((r) => {
          const c = r.clone();
          caches.open(CACHE).then((ch) => ch.put(e.request, c));
          return r;
        })
        .catch(() =>
          caches.match(e.request).then((m) => m || caches.match("/index.html"))
        )
    );
    return;
  }

  // Assets immuables : cache d'abord
  if (url.pathname.startsWith("/_expo/") || url.pathname.startsWith("/assets/")) {
    e.respondWith(
      caches.match(e.request).then(
        (m) =>
          m ||
          fetch(e.request).then((r) => {
            const c = r.clone();
            caches.open(CACHE).then((ch) => ch.put(e.request, c));
            return r;
          })
      )
    );
  }
});
