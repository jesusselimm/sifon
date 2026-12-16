// Kendi sunucumuz (relay/worker.js, Cloudflare). ntfy.sh tarayıcıdan yazmayı engellediği için
// ntfy'nin kullandığımız kısmını aynı biçimde o sunuyor. Yerelde denerken yerel sunucuya gider.
const NTFY = location.hostname === "127.0.0.1" ? "http://127.0.0.1:8787" : "https://sifon-relay.jesusselimm.workers.dev";
// Sunucunun Web Push açık anahtarı (özel anahtar Cloudflare'de gizli değişken)
const VAPID = "BHWOBMw4MKhof81LEhbfISAa5_mNTjr6rdz_Dce56mIiIfUVidjBAbgv1cBrbRWk0qA2M5m6dqQUr8OcuMPXT18";
const APP_URL = location.origin + location.pathname;
const MSGS = {
  toilet: { i: "drop",             t: "çişte",                   tags: "droplet",                sent: "Çiş bildirildi" },
  poop:   { i: "poop",             t: "kakişte",                 tags: "poop",                   sent: "Kakiş bildirildi" },
  in:     { i: "door",             t: "tuvalette",               tags: "toilet",                 sent: "Kapın kilitlendi" },
  out:    { i: "door-open",        t: "tuvaletten çıktı",        tags: "door",                   sent: "Kapın açıldı, çıktığın bildirildi" },
  long:   { i: "hourglass-medium", t: "uzun süre tuvalette",     tags: "hourglass_flowing_sand", sent: "Uzun süreceği bildirildi" },
  paper:  { i: "toilet-paper",     t: "kağıtsız kaldı, yardım!", tags: "roll_of_paper",          sent: "Yardım çağrıldı", prio: 5 },
};
// İçeride sayılma süresi (sn): son hareketten bu kadar sonra kapı yeniden "Boş" görünür.
const STAY = { toilet: 5 * 60, poop: 15 * 60, in: 15 * 60, long: 30 * 60, paper: 15 * 60 };
const isIn = x => !!x && !!STAY[kindOf(x)] && Date.now() / 1000 - x.time < STAY[kindOf(x)];
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // karışan karakterler yok (0/O, 1/I/L)

/* ---------- durum ----------
   cfg = { code: "sifon-k7p2qx", pair: "K7P2QX", role: "a"|"b", nameA, nameB, pending }
   a = kodu başlatan, b = kodu giren. a'ya giden mesajlar "<code>-a" konusuna yazılır. */
let cfg = {};
try { cfg = JSON.parse(localStorage.getItem("tcfg") || "{}"); } catch (e) {}
const persist = () => { try { localStorage.setItem("tcfg", JSON.stringify(cfg)); } catch (e) {} };

const $ = id => document.getElementById(id);
const topic = r => `${cfg.code}-${r}`;
const other = r => (r === "a" ? "b" : "a");
const nameOf = r => (r === "a" ? cfg.nameA : cfg.nameB) || (r === cfg.role ? "Sen" : "Sevgilin");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const fmtPair = p => (p ? `${p.slice(0, 3)}-${p.slice(3)}` : "—");
const cleanPair = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
const publish = body => fetch(NTFY, { method: "POST", body: JSON.stringify(body) });

/* ---------- ekranlar ---------- */
const SCREENS = ["install", "welcome", "started", "joining", "notify", "settings", "app", "archive"];
function show(id) {
  SCREENS.forEach(s => $(s).classList.toggle("hide", s !== id));
  window.scrollTo(0, 0);
  if (id === "app") showApp();
  if (id === "settings") fillSettings();
  if (id === "archive") renderArchive();
}

/* ---------- kurulum ---------- */
function myNameInput() {
  const n = $("myName").value.trim();
  if (!n) { $("myName").focus(); toast("Önce adını yaz", true); return null; }
  return n;
}
function newPair() {
  const a = new Uint8Array(6); crypto.getRandomValues(a);
  return [...a].map(x => ALPHA[x % ALPHA.length]).join("");
}
function startPair() {
  const name = myNameInput(); if (!name) return;
  const pair = newPair();
  cfg = { code: "sifon-" + pair.toLowerCase(), pair, role: "a", nameA: name, nameB: "", pending: true };
  persist();
  sayHello();
  $("pairCode").textContent = fmtPair(pair);
  show("started");
}
// Başlatan, kodu girene adını bırakır. Kodu giren bu mesajı bulunca kod doğrulanmış olur.
function sayHello() {
  return publish({ topic: topic("b"), title: cfg.nameA, message: `${cfg.nameA} seni Sifon'da bekliyor`, tags: ["k_hello"] }).catch(() => {});
}
async function shareCode() {
  const text = `Sifon eşleşme kodum: ${fmtPair(cfg.pair)}\nSifon'u ana ekrandan aç, "Kodum var, gir"e bas ve bu kodu yaz.\n${APP_URL}`;
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast("Kod kopyalandı"); }
  } catch (e) { /* iptal */ }
}
function openJoin() {
  if (!myNameInput()) return;
  $("codeInput").value = ""; $("codeError").classList.add("hide");
  show("joining"); $("codeInput").focus();
}
// Kodla katıl ya da yeniden kurulumda geri dön. Kim olduğun adından anlaşılır:
// ad, bu kodda daha önce görülen bir isimle eşleşirse o rolle geri dönersin; yoksa yeni katılan (b) olursun.
async function joinPair() {
  const name = $("myName").value.trim();
  const pair = cleanPair($("codeInput").value);
  const err = msg => { $("codeError").textContent = msg; $("codeError").classList.remove("hide"); };
  if (pair.length !== 6) return err("Kod 6 karakter olmalı.");
  const code = "sifon-" + pair.toLowerCase();
  $("joinGo").disabled = true; $("joinGo").textContent = "Kontrol ediliyor…";
  try {
    const r = await fetch(`${NTFY}/${code}-a,${code}-b,${code}-k/json?poll=1&since=all`, { cache: "no-store" });
    const msgs = (await r.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l))
      .filter(x => x.event === "message" && x.title && x.title !== "Sifon").sort((p, q) => p.time - q.time);
    const tags = x => x.tags || [];
    // Her mesajın gönderen rolü: -b'ye a yazar, -a'ya b yazar, -k (yoklama) mesajı rolünü kendi söyler.
    const roleOf = x => x.topic.endsWith("-k") ? x.message : x.topic.endsWith("-b") ? "a" : "b";
    const names = { a: new Set(), b: new Set() };
    msgs.forEach(x => { const ro = roleOf(x); if (names[ro]) names[ro].add(x.title); });
    const last = ro => [...names[ro]].pop() || "";
    const norm = s => s.trim().toLocaleLowerCase("tr");
    const hello = msgs.filter(x => tags(x).includes("k_hello")).pop();
    const match = ro => [...names[ro]].find(n => norm(n) === norm(name)); // ilk yazılışı korunur
    let role = null, restored = false, myName = name;
    if (match("a")) { role = "a"; restored = true; myName = match("a"); }
    else if (match("b")) { role = "b"; restored = true; myName = match("b"); }
    else if (hello && !names.b.size) role = "b";
    if (!role) {
      if (names.a.size || names.b.size)
        return err(`Bu kodda ${[last("a"), last("b")].filter(Boolean).join(" ve ")} var. Adını ilk kurulumdaki gibi yaz.`);
      return err("Bu kodu bulamadım. Harfleri kontrol et. Kod son 12 saatte kullanılmış olmalı; sevgilin Sifon'u bir kez açsın, sonra tekrar dene.");
    }
    const other_ = ro => [...names[ro]].find(n => n) || "";
    cfg = { code, pair, role, nameA: role === "a" ? myName : other_("a"), nameB: role === "b" ? myName : other_("b") };
    if (role === "a" && !cfg.nameB) cfg.pending = true;
    persist();
    if (!restored) await publish({ topic: topic("a"), title: name, message: `${name} Sifon'a bağlandı`, tags: ["tada", "k_join"] }).catch(() => {});
    if (restored) toast("Eşleşme geri yüklendi");
    afterPair();
  } catch (e) {
    err("İnternete ulaşamadım, tekrar dene.");
  } finally {
    $("joinGo").disabled = false; $("joinGo").textContent = "Eşleş";
  }
}
// Yoklama: kimsenin abone olmadığı "-k" konusuna adını ve rolünü bırakır (bildirim üretmez).
// Uygulama silinip yeniden kurulursa kodla geri dönmek bunu kullanır. 6 saatte bir yeter.
function beacon() {
  if (!cfg.code || Date.now() - (+localStorage.getItem("beaconAt2") || 0) < 6 * 3600e3) return;
  publish({ topic: `${cfg.code}-k`, title: nameOf(cfg.role), message: cfg.role, tags: ["k_beacon"] })
    .then(r => { if (r.ok) localStorage.setItem("beaconAt2", String(Date.now())); }).catch(() => {});
}
function afterPair() {
  if (pushSupported() && Notification.permission !== "granted") {
    $("notifyText").textContent = `İzin ver ki ${nameOf(other(cfg.role))} bastığında haber gelsin.`;
    show("notify");
  } else {
    if (pushSupported()) enablePush(true);
    show("app");
  }
}

/* ---------- ayarlar ---------- */
function fillSettings() {
  $("setMe").textContent = nameOf(cfg.role);
  $("setThem").textContent = (cfg.role === "a" ? cfg.nameB : cfg.nameA) || "Henüz bağlanmadı";
  $("setCode").textContent = cfg.pair ? fmtPair(cfg.pair) : cfg.code;
  $("setShare").classList.toggle("hide", !(cfg.role === "a" && cfg.pair));
  updPushUI();
  updSoundUI();
}
async function resetPair() {
  if (!confirm("Eşleşme bu telefondan silinsin mi? Yeni bir kodla baştan kurarsın.")) return;
  try {
    const reg = await navigator.serviceWorker?.ready;
    const sub = await reg?.pushManager?.getSubscription();
    if (sub) {
      const s = sub.toJSON();
      await fetch(`${NTFY}/v1/webpush`, { method: "DELETE", body: JSON.stringify({ endpoint: s.endpoint, auth: s.keys.auth }) }).catch(() => {});
    }
  } catch (e) {}
  cfg = {}; persist();
  $("myName").value = "";
  show("welcome");
}

/* ---------- bildirimler: Web Push, ntfy.sh üzerinden doğrudan Sifon'a ---------- */
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const b64u = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
function updPushUI() {
  const btn = $("pushBtn"), txt = $("pushText");
  if (!pushSupported()) { btn.disabled = true; txt.textContent = "Bu cihaz bildirim desteklemiyor."; return; }
  const p = Notification.permission;
  btn.disabled = p === "denied";
  btn.classList.toggle("btn--ghost", p === "granted");
  btn.lastChild.textContent = p === "granted" ? "Bildirimler açık" : "Bildirimleri aç";
  txt.textContent = p === "denied"
    ? "İzin reddedilmiş. iPhone Ayarlar → Bildirimler → Sifon'dan izin ver."
    : p === "granted" ? "Bildirimler doğrudan Sifon'a geliyor." : "Kapalı. Açmak için aşağıdaki tuşa bas.";
}
function updPushHint() {
  $("pushHint").classList.toggle("hide", !(pushSupported() && Notification.permission !== "granted"));
}
async function enablePush(silent = false) {
  if (!pushSupported() || !cfg.code) return false;
  try {
    const perm = silent ? Notification.permission : await Notification.requestPermission();
    if (perm !== "granted") { updPushUI(); updPushHint(); return false; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    // Anahtar değiştiyse (ntfy'den kendi sunucumuza geçiş) eski abonelik yeni sunucuyla çalışmaz: yenile.
    if (sub && localStorage.getItem("pushKey") !== VAPID) { await sub.unsubscribe().catch(() => {}); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
    localStorage.setItem("pushKey", VAPID);
    const s = sub.toJSON();
    const r = await fetch(`${NTFY}/v1/webpush`, { method: "POST", body: JSON.stringify({ endpoint: s.endpoint, auth: s.keys.auth, p256dh: s.keys.p256dh, topics: [topic(cfg.role)] }) });
    if (!r.ok) throw new Error("sunucu " + r.status);
    updPushUI(); updPushHint();
    if (!silent) toast("Bildirimler açıldı");
    return true;
  } catch (e) {
    if (!silent) toast("Bildirimler açılamadı: " + e.message, true);
    return false;
  }
}
async function testNotify() {
  try {
    const r = await publish({ topic: topic(cfg.role), title: "Sifon", message: "Test bildirimi geldi. Her şey yolunda!", tags: ["bell", "k_test"], click: APP_URL });
    toast(r.ok ? "Test gönderildi, birkaç saniyede gelir" : "Gönderilemedi, tekrar dene", !r.ok);
  } catch (e) { toast("Gönderilemedi, bağlantını kontrol et", true); }
}

/* ---------- ana ekran ---------- */
function showApp() {
  $("stAn").textContent = nameOf("a"); $("stBn").textContent = nameOf("b");
  $("presTitle").textContent = `${nameOf(other(cfg.role))} dışarıda`;
  $("presSub").textContent = "Durum yükleniyor…";
  updPushHint();
  if (cfg.pending) sayHello(); // kod 12 saatten eskiyse tazelensin
  beacon();
  // Kayıt 60 günde düşmesin diye her açılışta tazele.
  if (pushSupported() && Notification.permission === "granted") enablePush(true);
  loadLog();
}

let toastT;
function toast(msg, err = false) {
  const t = $("status"); t.textContent = msg; t.classList.toggle("is-error", err); t.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("is-on"), err ? 4000 : 2200);
}

function ripple(el) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = document.createElement("span"); r.className = "ripple"; r.innerHTML = "<i></i>";
  el.appendChild(r); setTimeout(() => r.remove(), 750);
}

async function send(kind, el) {
  const m = MSGS[kind], me = nameOf(cfg.role);
  ripple(el);
  playOwn(kind, el);
  if (cfg.pending) { toast("Sevgilin henüz bağlanmadı, kodu ona gönder", true); return; }
  toast("Gönderiliyor…");
  try {
    // Tek emoji etiketi: ntfy başlığa emoji koyar, uygulama türü bundan okur.
    const r = await publish({ topic: topic(other(cfg.role)), title: me, message: `${me} ${m.t}`, tags: [m.tags], priority: m.prio || 4, click: APP_URL });
    if (!r.ok) throw new Error(r.status);
    const sentMsg = await r.json();
    archivePut([sentMsg]).catch(() => {});
    // Sunucudaki liste bu mesajı gösterene kadar kilidin durumunu yerel bilgiyle tut.
    pendingMine = { id: sentMsg.id, until: Date.now() + 60000 };
    toast(m.sent);
    if (kind !== "long" && kind !== "paper") setLock(kind !== "out");
    if (navigator.vibrate) navigator.vibrate(30);
    setTimeout(loadLog, 700);
  } catch (e) {
    toast("Gönderilemedi, bağlantını kontrol et", true);
  }
}

function ago(sec) {
  const m = Math.round((Date.now() / 1000 - sec) / 60);
  if (m < 1) return "az önce";
  if (m < 60) return `${m} dk önce`;
  return `${Math.floor(m / 60)} sa ${m % 60} dk önce`;
}
const kindOf = kindOfMsg; // store.js

function logItem(kind, message, time) {
  const t = new Date(time * 1000).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  return `<li><svg class="i e" aria-hidden="true"><use href="#i-${MSGS[kind].i}"/></svg><span>${esc(message)}</span><time>${t}</time></li>`;
}

async function loadLog() {
  if (!cfg.code) return;
  try {
    const r = await fetch(`${NTFY}/${topic("a")},${topic("b")}/json?poll=1&since=12h`, { cache: "no-store" });
    const all = (await r.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l)).filter(x => x.event === "message");
    archivePut(all).catch(() => {}); // 12 saatten eskisi ntfy'dan silinir, arşivde kalsın
    // -a konusuna gideni b gönderir, -b'ye gideni a gönderir
    const sender = x => (x.topic.endsWith("-a") ? "b" : "a");
    const them = other(cfg.role);

    // Karşı tarafın son gerçek mesajındaki başlık onun adıdır; ilk mesajı gelince bağlantı da tamamlanmış olur.
    const real = x => sender(x) === them && x.title && x.title !== "Sifon" && kindOf(x) !== "test";
    const fromThem = all.filter(real).sort((a, b) => b.time - a.time)[0];
    if (fromThem) {
      const key = them === "a" ? "nameA" : "nameB";
      let changed = false;
      if (cfg[key] !== fromThem.title) { cfg[key] = fromThem.title; changed = true; }
      if (cfg.pending) { cfg.pending = false; changed = true; toast(`${fromThem.title} bağlandı`); }
      if (changed) { persist(); $("stAn").textContent = nameOf("a"); $("stBn").textContent = nameOf("b"); }
    }

    const items = all.filter(x => MSGS[kindOf(x)]).sort((a, b) => b.time - a.time);
    let cA = 0, cB = 0;
    items.forEach(x => { const k = kindOf(x); if (k === "toilet" || k === "poop") sender(x) === "a" ? cA++ : cB++; });
    $("stA").textContent = cA; $("stB").textContent = cB;

    const last = items.find(x => sender(x) === them);
    const inside = !cfg.pending && isIn(last);
    // Senin kapın: kendi son hareketinden (çiş/kakiş/kilit → Dolu, çıktım ya da süre dolunca → Boş)
    if (pendingMine && (all.some(x => x.id === pendingMine.id) || Date.now() > pendingMine.until)) pendingMine = null;
    if (!lockBusy && !pendingMine) setLock(isIn(items.find(x => sender(x) === cfg.role)));
    lastThem = last || null;
    queueSound(last);
    $("presence").classList.toggle("is-busy", !!inside);
    $("stateChip").textContent = cfg.pending ? "Bekleniyor" : inside ? "Dolu" : "Boş";
    $("presIcon").setAttribute("href", inside ? "#i-door" : "#i-door-open");
    $("presTitle").textContent = cfg.pending ? "Sevgilin henüz bağlanmadı" : inside ? `${nameOf(them)} içeride` : `${nameOf(them)} dışarıda`;
    $("presSub").textContent = cfg.pending ? `Eşleşme kodun: ${fmtPair(cfg.pair)}` : last ? `Son hareket ${ago(last.time)}` : "Son 12 saatte hareket yok";

    $("log").innerHTML = items.length ? items.slice(0, 30).map(x => logItem(kindOf(x), x.message, x.time)).join("")
      : `<li class="empty">Henüz kimse gitmedi. İlk basan sen ol.</li>`;
  } catch (e) {
    $("presSub").textContent = "Durum şu an alınamıyor";
    $("log").innerHTML = `<li class="empty">Geçmiş yüklenemedi. Bağlantı gelince kendiliğinden yenilenir.</li>`;
  }
}

/* ---------- sesler ----------
   Gerçek kayıtlar (sounds/KAYNAK.md). iPhone ses için bir dokunuş ister;
   açılışta çalamazsak "Dinlemek için dokun" şeridi çıkar, ekrana ilk dokunuşta çalar. */
const SOUNDS = { toilet: "sounds/cis.mp3?v=1", poop: "sounds/kakis.mp3?v=1" };
let actx, curSrc = null, unheard = null, lastThem = null;
const decoded = {}, loading = {};
const soundOn = () => localStorage.getItem("sound") !== "off";
// iPhone'da sessiz anahtarı açıkken web sesleri kısılır. "playback" oturumu medya sesi gibi çalar (Safari 17+).
function audio() {
  if (!actx) {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    actx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return actx;
}
// Dosyaları önceden çöz: çalma anı dokunuşa denk gelsin, beklemesin.
function preloadSounds() {
  try {
    const ctx = audio();
    return Promise.all(Object.entries(SOUNDS).map(([k, url]) => loading[k] ||= fetch(url)
      .then(r => r.arrayBuffer())
      .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
      .then(buf => { decoded[k] = buf; })
      .catch(() => { delete loading[k]; })));
  } catch (e) { return Promise.resolve(); }
}
function playSound(kind) {
  if (!SOUNDS[kind] || !soundOn() || !decoded[kind]) return false;
  try {
    const ctx = audio(); if (ctx.state !== "running") return false;
    try { curSrc?.stop(); } catch (e) {} // üst üste binmesin
    const src = ctx.createBufferSource(); src.buffer = decoded[kind];
    src.connect(ctx.destination); src.start(); curSrc = src;
    return true;
  } catch (e) { return false; }
}
// Sevgilinin son çiş/kakişi daha önce dinlenmediyse ve 1 saatten yeniyse sırala.
function queueSound(last) {
  if (!last || !SOUNDS[kindOf(last)] || !soundOn()) return;
  if (localStorage.getItem("heard") === last.id || Date.now() / 1000 - last.time > 3600) return;
  unheard = { id: last.id, kind: kindOf(last), who: nameOf(other(cfg.role)) };
  tryUnheard();
}
function tryUnheard() {
  if (unheard && playSound(unheard.kind)) { localStorage.setItem("heard", unheard.id); unheard = null; }
  $("soundHint").classList.toggle("hide", !unheard);
  if (unheard) $("soundHintText").textContent = `${unheard.who} ${MSGS[unheard.kind].t}. Sesini duymak için dokun.`;
}
const readyAudio = () => { const ctx = audio(); return (ctx.state === "running" ? Promise.resolve() : ctx.resume()).then(preloadSounds); };
function unlockAudio(e) {
  // Çiş/kakiş tuşuna basılıyorsa o tuşun kendi sesi çalacak, sevgilinin sesini araya sokma.
  if (e?.target?.closest?.("[data-kind]")) return;
  try { readyAudio().then(tryUnheard).catch(() => {}); } catch (err) {}
}
// Kendi tuşuna basınca o hareketin sesi çalar, simge ses boyunca oynar.
function playOwn(kind, el) {
  try {
    readyAudio().then(() => {
      if (!playSound(kind) || !el) return;
      el.classList.add("is-playing"); clearTimeout(el._playT);
      el._playT = setTimeout(() => el.classList.remove("is-playing"), decoded[kind].duration * 1000);
    }).catch(() => {});
  } catch (e) {}
}
preloadSounds().then(tryUnheard);
["pointerup", "touchend", "keydown"].forEach(ev => document.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
function updSoundUI() {
  const b = $("soundToggle");
  b.lastChild.textContent = soundOn() ? "Sesler açık" : "Sesler kapalı";
  b.classList.toggle("btn--ghost", !soundOn());
}

/* ---------- kapı kilidi ----------
   Kaydırınca karar verilir (dokunmak yetmez, yanlışlıkla bildirim gitmesin).
   Dolu'ya kaydırmak "tuvalette", Boş'a kaydırmak "tuvaletten çıktı" bildirimi gönderir. */
let lockOn = false, lockBusy = false, pendingMine = null;
function setLock(on) {
  lockOn = !!on;
  const l = $("myLock");
  l.classList.toggle("is-on", lockOn);
  l.setAttribute("aria-checked", String(lockOn));
  $("lockText").textContent = lockOn ? "Dolu" : "Boş";
  $("lockIcon").setAttribute("href", lockOn ? "#i-door" : "#i-door-open");
  $("lockThumb").style.transform = "";
}
function nudgeLock() {
  const l = $("myLock"); l.classList.remove("is-nudge"); void l.offsetWidth; l.classList.add("is-nudge");
  setTimeout(() => l.classList.remove("is-nudge"), 450);
}
async function commitLock(on) {
  if (cfg.pending) { setLock(lockOn); toast("Sevgilin henüz bağlanmadı, kodu ona gönder", true); return; }
  setLock(on);
  lockBusy = true;
  await send(on ? "in" : "out", null);
  lockBusy = false;
}
(() => {
  const l = $("myLock"), th = $("lockThumb");
  let x0 = null, moved = 0, range = 0;
  l.addEventListener("pointerdown", e => {
    x0 = e.clientX; moved = 0; range = th.offsetWidth;
    l.setPointerCapture(e.pointerId); l.classList.add("is-dragging");
  });
  l.addEventListener("pointermove", e => {
    if (x0 === null) return;
    moved = e.clientX - x0;
    const pos = Math.max(0, Math.min(range, (lockOn ? range : 0) + moved));
    th.style.transform = `translateX(${pos}px)`;
  });
  const end = () => {
    if (x0 === null) return;
    l.classList.remove("is-dragging");
    const pos = (lockOn ? range : 0) + moved, want = pos > range / 2;
    x0 = null;
    if (Math.abs(moved) < 8) { setLock(lockOn); nudgeLock(); toast(lockOn ? "Çıkınca Boş'a kaydır" : "Girince Dolu'ya kaydır"); return; }
    if (want !== lockOn) commitLock(want); else setLock(lockOn);
  };
  l.addEventListener("pointerup", end);
  l.addEventListener("pointercancel", () => { x0 = null; l.classList.remove("is-dragging"); setLock(lockOn); });
  l.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); commitLock(!lockOn); } });
})();

/* ---------- arşiv ----------
   Bu telefonda biriken hareketler (store.js). Yalnız şimdiki eşleşmenin kayıtları gösterilir. */
const WEEKDAYS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const dayStart = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayKey = t => dayStart(t * 1000).getTime();
const isVisit = r => r.kind === "toilet" || r.kind === "poop";
const senderOf = x => (x.topic.endsWith("-a") ? "b" : "a");
function dayTitle(ms) {
  const diff = Math.round((dayStart(Date.now()) - ms) / 864e5);
  if (diff === 0) return "Bugün";
  if (diff === 1) return "Dün";
  return new Date(ms).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
}
const pad = n => String(n).padStart(2, "0");

async function renderArchive() {
  let rows = [];
  try { rows = await archiveAll(); } catch (e) {}
  rows = rows.filter(r => r.topic.startsWith(cfg.code + "-") && MSGS[r.kind]).sort((a, b) => b.time - a.time);

  // Bu hafta: pazartesiden pazara
  const now = new Date(), monday = dayStart(now);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  const week = rows.filter(r => r.time * 1000 >= monday.getTime());
  const visits = week.filter(isVisit);
  $("weekRange").textContent = monday.getMonth() === sunday.getMonth()
    ? `${monday.getDate()}–${sunday.toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}`
    : `${monday.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })} – ${sunday.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}`;

  const n = (who, kind) => week.filter(r => senderOf(r) === who && r.kind === kind).length;
  const ico = id => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  $("weekPeople").innerHTML = ["a", "b"].map(w => `<li class="person">
      <span class="dot dot--${w}"></span><b>${esc(nameOf(w))}</b>
      <span class="person__n" aria-label="Çiş">${ico("drop")}${n(w, "toilet")}</span>
      <span class="person__n" aria-label="Kakiş">${ico("poop")}${n(w, "poop")}</span></li>`).join("");

  // Gün gün sütunlar: alt kısım birinci kişi, üstü ikinci kişi. Yükseklik veriden gelir (--v / --max).
  const todayIdx = (now.getDay() + 6) % 7;
  const per = WEEKDAYS.map((_, i) => {
    const k = monday.getTime() + i * 864e5, v = visits.filter(r => dayKey(r.time) === dayStart(k).getTime());
    return { a: v.filter(r => senderOf(r) === "a").length, b: v.filter(r => senderOf(r) === "b").length };
  });
  const chart = $("weekChart");
  chart.style.setProperty("--max", Math.max(1, ...per.map(p => p.a + p.b)));
  chart.innerHTML = per.map((p, i) => `<div class="week-col${i === todayIdx ? " is-today" : ""}${i > todayIdx ? " is-future" : ""}">
      <div class="week-bars">${p.a ? `<span class="week-bar week-bar--a" style="--v:${p.a}"></span>` : ""}${p.b ? `<span class="week-bar week-bar--b" style="--v:${p.b}"></span>` : ""}</div>
      <span class="week-day">${WEEKDAYS[i]}</span></div>`).join("");

  // Öne çıkanlar
  const hours = {}; visits.forEach(r => { const h = new Date(r.time * 1000).getHours(); hours[h] = (hours[h] || 0) + 1; });
  const peak = Object.entries(hours).sort((x, y) => y[1] - x[1])[0];
  $("weekTotal").textContent = visits.length ? `${visits.length} ziyaret` : "Henüz yok";
  $("weekPeak").textContent = peak ? `${pad(+peak[0])}:00 – ${pad((+peak[0] + 1) % 24)}:00` : "—";
  $("weekPaper").textContent = `${week.filter(r => r.kind === "paper").length} kez`;

  // Günler: her gün bir kağıt yaprağı
  const groups = new Map();
  rows.forEach(r => { const k = dayKey(r.time); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  $("days").innerHTML = groups.size ? [...groups].slice(0, 60).map(([k, list]) => {
    const v = list.filter(isVisit), ca = v.filter(r => senderOf(r) === "a").length, cb = v.length - ca;
    return `<article class="sheet">
      <div class="score"><h3 class="t-heading">${esc(dayTitle(k))}</h3>
        <div class="tally">${esc(nameOf("a"))} <b>${ca}</b> · ${esc(nameOf("b"))} <b>${cb}</b></div></div>
      <ul class="log">${list.map(r => logItem(r.kind, r.message, r.time)).join("")}</ul></article>`;
  }).join("") : `<article class="sheet"><ul class="log"><li class="empty">Arşiv yeni başladı. Bundan sonraki her hareket burada birikecek.</li></ul></article>`;
}

/* ---------- bağlama ---------- */
$("startBtn").addEventListener("click", startPair);
$("joinBtn").addEventListener("click", openJoin);
$("joinBack").addEventListener("click", () => show("welcome"));
$("joinGo").addEventListener("click", joinPair);
$("codeInput").addEventListener("input", e => {
  const p = cleanPair(e.target.value); e.target.value = p.length > 3 ? `${p.slice(0, 3)}-${p.slice(3)}` : p;
  $("codeError").classList.add("hide");
});
$("codeInput").addEventListener("keydown", e => { if (e.key === "Enter") joinPair(); });
$("shareCodeBtn").addEventListener("click", shareCode);
$("setShare").addEventListener("click", shareCode);
$("startedNext").addEventListener("click", afterPair);
$("notifyGo").addEventListener("click", async () => { await enablePush(false); show("app"); });
$("notifySkip").addEventListener("click", () => show("app"));
$("gearBtn").addEventListener("click", () => show("settings"));
$("settingsBack").addEventListener("click", () => show("app"));
$("pushBtn").addEventListener("click", () => enablePush(false));
$("pushHint").addEventListener("click", () => enablePush(false));
$("testBtn").addEventListener("click", testNotify);
$("resetBtn").addEventListener("click", resetPair);
$("archiveBtn").addEventListener("click", () => show("archive"));
$("soundHint").addEventListener("click", unlockAudio);
$("presence").addEventListener("click", () => { if (lastThem) setTimeout(() => playSound(kindOf(lastThem)), 50); });
$("soundToggle").addEventListener("click", () => { localStorage.setItem("sound", soundOn() ? "off" : "on"); updSoundUI(); if (!soundOn()) { unheard = null; tryUnheard(); } });
$("soundTest").addEventListener("click", () => setTimeout(() => playSound(Math.random() < .5 ? "toilet" : "poop"), 50));
$("archiveBack").addEventListener("click", () => show("app"));
document.querySelectorAll("[data-kind]").forEach(b => b.addEventListener("click", () => send(b.dataset.kind, b)));

// Yenileme: eşleşme beklenirken 5 sn'de bir, sonra 30 sn'de bir.
const appVisible = () => !$("app").classList.contains("hide");
let tick = 0;
document.addEventListener("visibilitychange", () => { if (!document.hidden && appVisible()) loadLog(); });
setInterval(() => { tick++; if (!document.hidden && appVisible() && (cfg.pending || tick % 6 === 0)) loadLog(); }, 5000);

/* ---------- açılış ----------
   iPhone'da Safari ile ana ekran uygulaması ayrı hafıza kullanır; kurulum yalnız ana ekran uygulamasında yapılır. */
if (isIOS && !standalone) show("install");
else show(cfg.code ? "app" : "welcome");

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
