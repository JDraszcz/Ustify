// PWA : manifeste + service worker "network-first".
// L'application installée charge toujours la dernière version en ligne :
// les modifications du site se mettent à jour automatiquement.
export function registerPWA() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  try {
    const link = document.createElement("link");
    link.rel = "manifest";
    link.href = "/manifest.webmanifest";
    document.head.appendChild(link);
    // Logo de l'onglet navigateur (favicon) + icône mobile
    const add = (rel, href, extra) => {
      const l = document.createElement("link");
      l.rel = rel;
      l.href = href;
      if (extra) Object.assign(l, extra);
      document.head.appendChild(l);
    };
    add("icon", "/favicon.ico");
    add("icon", "/icon-192.png", { type: "image/png", sizes: "192x192" });
    add("apple-touch-icon", "/icon-512.png");
  } catch (e) { /* non bloquant : on ignore */ }
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}
