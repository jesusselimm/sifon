// Uygulama kabuğunu önbellekte tutar; ntfy istekleri her zaman ağdan gider.
const CACHE = "sifon-v11";
const SHELL = ["./", "index.html", "tokens.css?v=11", "components.css?v=11", "app.js?v=11", "manifest.webmanifest", "icons/icon.svg", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.all(SHELL.map(u => fetch(u, { cache: "no-cache" }).then(r => r.ok && c.put(u, r)))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.hostname === "ntfy.sh") return;
  const own = url.origin === location.origin;
  // Önce ağ (güncel sürüm), ağ yoksa önbellek.
  // Kendi dosyalarımızda HTTP önbelleğini atla: GitHub Pages 10 dk saklatıyor, güncelleme gecikmesin.
  const net = own ? fetch(url.href, { cache: "no-cache" }) : fetch(e.request);
  e.respondWith(
    net.then(r => {
      if (r.ok && (own || url.hostname.endsWith("gstatic.com") || url.hostname.endsWith("googleapis.com"))) {
        const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("./")))
  );
});
