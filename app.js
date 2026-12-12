const NTFY = "https://ntfy.sh";
// ntfy.sh'in herkese açık Web Push anahtarı (https://ntfy.sh/config.js → web_push_public_key)
const VAPID = "BEMjM0sNxh41x0a6Lz3YaqkJ7AUhZefxsOQgw-at69i0fM1CybVBcj7-QQXf4N_tPCgFnOXdRbQ5jrSrr9Yg9Lc";
const APP_URL = location.origin + location.pathname;
const MSGS = {
  toilet: { i: "drop",             t: "çişte",                   tags: "droplet",                sent: "Çiş bildirildi" },
  poop:   { i: "toilet",           t: "kakişte",                 tags: "poop",                   sent: "Kakiş bildirildi" },
  out:    { i: "door-open",        t: "tuvaletten çıktı",        tags: "door",                   sent: "Çıktığın bildirildi" },
  long:   { i: "hourglass-medium", t: "uzun süre tuvalette",     tags: "hourglass_flowing_sand", sent: "Uzun süreceği bildirildi" },
  paper:  { i: "toilet-paper",     t: "kağıtsız kaldı, yardım!", tags: "roll_of_paper",          sent: "Yardım çağrıldı", prio: 5 },
};
const INSIDE = ["toilet", "poop", "long", "paper"];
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
async function joinPair() {
  const name = $("myName").value.trim();
  const pair = cleanPair($("codeInput").value);
  const err = msg => { $("codeError").textContent = msg; $("codeError").classList.remove("hide"); };
  if (pair.length !== 6) return err("Kod 6 karakter olmalı.");
  const code = "sifon-" + pair.toLowerCase();
  $("joinGo").disabled = true; $("joinGo").textContent = "Kontrol ediliyor…";
  try {
    const r = await fetch(`${NTFY}/${code}-b/json?poll=1&since=all`, { cache: "no-store" });
    const hello = (await r.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l))
      .filter(x => x.event === "message" && (x.tags || []).includes("k_hello")).pop();
    if (!hello) return err("Bu kodu bulamadım. Harfleri kontrol et. Kod 12 saat geçerli; süresi geçtiyse sevgilin Sifon'u bir kez açsın.");
    cfg = { code, pair, role: "b", nameA: hello.title || "", nameB: name };
    persist();
    await publish({ topic: topic("a"), title: name, message: `${name} Sifon'a bağlandı`, tags: ["tada", "k_join"] }).catch(() => {});
    afterPair();
  } catch (e) {
    err("İnternete ulaşamadım, tekrar dene.");
  } finally {
    $("joinGo").disabled = false; $("joinGo").textContent = "Eşleş";
  }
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
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) }));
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
  if (cfg.pending) { toast("Sevgilin henüz bağlanmadı, kodu ona gönder", true); return; }
  toast("Gönderiliyor…");
  try {
    // Tek emoji etiketi: ntfy başlığa emoji koyar, uygulama türü bundan okur.
    const r = await publish({ topic: topic(other(cfg.role)), title: me, message: `${me} ${m.t}`, tags: [m.tags], priority: m.prio || 4, click: APP_URL });
    if (!r.ok) throw new Error(r.status);
    archivePut([await r.json()]).catch(() => {});
    toast(m.sent);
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
    const inside = !cfg.pending && last && INSIDE.includes(kindOf(last)) && Date.now() / 1000 - last.time < 3600;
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
      <span class="person__n" aria-label="Kakiş">${ico("toilet")}${n(w, "poop")}</span></li>`).join("");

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
