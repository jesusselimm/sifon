// Uygulama kabuğunu önbellekte tutar, Sifon sunucusundan (relay/worker.js) gelen Web Push bildirimlerini gösterir.
importScripts("store.js?v=24");
const CACHE = "sifon-v24";
const SHELL = ["./", "index.html", "tokens.css?v=24", "components.css?v=24", "store.js?v=24", "app.js?v=24", "sounds/cis.mp3?v=1", "sounds/kakis.mp3?v=1", "manifest.webmanifest", "icons/touch-180.png"];
const EMOJI = { droplet: "💧", poop: "💩", toilet: "🚽", door: "🚪", hourglass_flowing_sand: "⏳", roll_of_paper: "🧻", bell: "🔔", tada: "🎉",
  white_check_mark: "✅", iphone: "📱", rotating_light: "🚨" };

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
  if (e.request.method !== "GET" || url.hostname === "ntfy.sh" || url.hostname.endsWith(".workers.dev") || url.port === "8787") return;
  const own = url.origin === location.origin;
  const nav = e.request.mode === "navigate";
  // İkonlara ve manifeste hiç karışma: iOS "Ana Ekrana Ekle" sırasında bunları doğrudan alsın.
  if (own && !nav && !/\.(css|js)$/.test(url.pathname)) return;
  // Önce ağ (güncel sürüm), ağ yoksa önbellek. Kendi dosyalarda HTTP önbelleğini atla (GitHub Pages 10 dk saklatıyor).
  const net = own ? fetch(url.href, { cache: "no-cache" }) : fetch(e.request);
  e.respondWith(
    net.then(r => {
      if (r.ok && (own || url.hostname.endsWith("gstatic.com") || url.hostname.endsWith("googleapis.com"))) {
        const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return r;
    // Ağ yoksa: önbellekteki kopya; sayfa isteğiyse ana sayfa. Resim/CSS yerine asla HTML dönme.
    }).catch(() => caches.match(e.request).then(r => r || (nav ? caches.match("./") : Response.error())))
  );
});

// Push yükü (ntfy biçimiyle aynı): { event: "message", message: {...} }
// iOS her push'ta bildirim gösterilmesini şart koşar, o yüzden her durumda bir bildirim gösterilir.
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  const home = self.registration.scope;
  let title = "Sifon", body = "Yeni hareket var", tag, url = home;
  if (d.event === "message" && d.message) {
    const m = d.message;
    // iOS her push için bildirim ister; göstermezsek aboneliği iptal edebilir. Bu yüzden hiçbir olayı sessiz geçme.
    const em = (m.tags || []).map(t => EMOJI[t]).find(Boolean);
    title = [em, m.title || "Sifon"].filter(Boolean).join(" ");
    body = m.message || body; tag = m.id; url = m.click || home;
  } else if (d.event === "subscription_expiring") {
    body = "Bildirimler kapanmak üzere. Tazelemek için Sifon'u bir kez aç.";
  }
  const saved = d.event === "message" && d.message ? archivePut([d.message]).catch(() => {}) : null; // arşive yaz (store.js)
  e.waitUntil(Promise.all([saved, self.registration.showNotification(title, { body, tag, data: { url }, icon: "icons/app-192.png", badge: "icons/app-192.png" })]));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = e.notification.data?.url || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs.find(c => c.url.startsWith(self.registration.scope));
    return c ? c.focus() : self.clients.openWindow(url);
  }));
});
