const NTFY = "https://ntfy.sh";
// ntfy.sh'in herkese açık Web Push anahtarı (https://ntfy.sh/config.js → web_push_public_key)
const VAPID = "BEMjM0sNxh41x0a6Lz3YaqkJ7AUhZefxsOQgw-at69i0fM1CybVBcj7-QQXf4N_tPCgFnOXdRbQ5jrSrr9Yg9Lc";
const APP_URL = location.origin + location.pathname;
const MSGS = {
  toilet: { e: "💧", i: "drop", t: "çişte",            tags: "droplet",          sent: "Çiş bildirildi" },
  poop:   { e: "💩", i: "toilet", t: "kakişte",            tags: "poop",             sent: "Kakiş bildirildi" },
  out:    { e: "✅", i: "door-open", t: "tuvaletten çıktı",        tags: "door", sent: "Çıktığın bildirildi" },
  long:   { e: "📱", i: "hourglass-medium", t: "uzun süre tuvalette",     tags: "hourglass_flowing_sand",           sent: "Uzun süreceği bildirildi" },
  paper:  { e: "🧻", i: "toilet-paper", t: "kağıtsız kaldı, yardım!", tags: "roll_of_paper",   sent: "Yardım çağrıldı", prio: 5 },
};
const INSIDE = ["toilet", "poop", "long", "paper"];

let cfg = {};
try { cfg = JSON.parse(localStorage.getItem("tcfg") || "{}"); } catch (e) {}
let role = cfg.role || "a";

const $ = id => document.getElementById(id);
const topic = r => `${cfg.code}-${r}`;
const other = r => (r === "a" ? "b" : "a");
const nameOf = r => (r === "a" ? cfg.nameA : cfg.nameB) || (r === "a" ? "Birinci" : "İkinci");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cleanCode = s => s.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

/* ---------- kurulum ---------- */
function genCode() {
  const a = new Uint8Array(8); crypto.getRandomValues(a);
  $("code").value = "sifon-" + [...a].map(x => x.toString(36)).join("").slice(0, 10);
  updSub();
}
function pick(r) {
  role = r;
  $("segA").setAttribute("aria-pressed", r === "a");
  $("segB").setAttribute("aria-pressed", r === "b");
  updSub();
}
function updSub() { /* konu adı artık gösterilmiyor; bildirimler Sifon'a doğrudan gelir */ }
function showSetup() {
  $("app").classList.add("hide"); $("setup").classList.remove("hide");
  $("code").value = cfg.code || ""; if (!cfg.code) genCode();
  $("nameA").value = cfg.nameA || ""; $("nameB").value = cfg.nameB || "";
  pick(cfg.role || "a");
  updPushUI();
}
function readForm() {
  return { code: cleanCode($("code").value), nameA: $("nameA").value.trim(), nameB: $("nameB").value.trim(), role };
}
function save() {
  const f = readForm();
  if (f.code.length < 8) { alert("Çift kodu en az 8 karakter olmalı. Zar tuşuyla yeni bir kod üretebilirsin."); return; }
  const changed = f.code !== cfg.code || f.role !== cfg.role;
  cfg = f; persist();
  if (changed && window.Notification?.permission === "granted") enablePush(true);
  // Safari'de: adres çubuğuna kurulum bilgisini koy ve yenile ki "Ana Ekrana Ekle" bu adresi alsın.
  if (!standalone && location.hash !== cfgHash()) { location.replace(APP_URL + cfgHash()); location.reload(); return; }
  showApp();
}
function persist() { try { localStorage.setItem("tcfg", JSON.stringify(cfg)); } catch (e) {} }

// Kurulum linki: tüm ayar URL'nin # kısmında (sunucuya gönderilmez).
const cfgHash = () => "#cfg=" + encodeURIComponent(JSON.stringify({ k: cfg.code, a: cfg.nameA, b: cfg.nameB, r: cfg.role }));
function readCfgFrom(str) {
  const m = String(str).match(/#(cfg|join)=([^\s]+)/);
  if (!m) return null;
  try { const j = JSON.parse(decodeURIComponent(m[2])); return { type: m[1], code: cleanCode(j.k || ""), nameA: j.a || "", nameB: j.b || "", role: j.r === "a" ? "a" : "b" }; }
  catch (e) { return null; }
}
async function copyCfg() {
  if (!cfg.code) { alert("Önce kaydet."); return; }
  try { await navigator.clipboard.writeText(APP_URL + cfgHash()); const s = $("copyCfgBtn").querySelector("span"); s.textContent = "Kopyalandı"; setTimeout(() => (s.textContent = "Kurulum linkimi kopyala"), 1500); } catch (e) {}
}
function pasteCfg() {
  const c = readCfgFrom($("pasteLink").value);
  if (!c || c.code.length < 8) { alert("Bu bir Sifon linki değil gibi. Linkin tamamını yapıştır."); return; }
  $("code").value = c.code; $("nameA").value = c.nameA; $("nameB").value = c.nameB; pick(c.role);
  $("pasteLink").value = "";
  if (c.type === "cfg") save(); else $("joinNote").classList.remove("hide");
}

// Davet linki: kod ve isimler URL'nin # kısmında gider (sunucuya hiç gönderilmez).
async function invite() {
  const f = readForm();
  if (f.code.length < 8) { alert("Önce geçerli bir çift kodu gir."); return; }
  const payload = encodeURIComponent(JSON.stringify({ k: f.code, a: f.nameA, b: f.nameB, r: other(f.role) }));
  const url = `${APP_URL}#join=${payload}`;
  const text = "Sifon'a katıl 🚽 Linki Safari'de aç, Kaydet'e bas, sonra Paylaş → Ana Ekrana Ekle.";
  try {
    if (navigator.share) await navigator.share({ title: "Sifon", text, url });
    else { await navigator.clipboard.writeText(url); alert("Davet linki kopyalandı. Ona gönder."); }
  } catch (e) { /* paylaşım iptal edildi */ }
}
// Açılışta adresteki # bilgisini oku. true dönerse ekran zaten gösterildi.
function readHash() {
  const c = readCfgFrom(location.hash);
  if (!c || c.code.length < 8) return false;
  if (c.type === "cfg") {
    if (!cfg.code) { cfg = { code: c.code, nameA: c.nameA, nameB: c.nameB, role: c.role }; persist(); }
    if (standalone) history.replaceState(null, "", APP_URL);
    showApp(); return true;
  }
  history.replaceState(null, "", APP_URL);
  showSetup();
  $("code").value = c.code; $("nameA").value = c.nameA; $("nameB").value = c.nameB; pick(c.role);
  $("joinNote").classList.remove("hide");
  return true;
}

/* ---------- bildirimler: Web Push, ntfy.sh üzerinden doğrudan Sifon'a ---------- */
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const b64u = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
function updPushUI() {
  const btn = $("pushBtn"), txt = $("pushText");
  if (!pushSupported()) {
    btn.disabled = true; btn.classList.add("btn--ghost");
    txt.textContent = /iPhone|iPad/i.test(navigator.userAgent) && !standalone
      ? "iPhone'da bildirim için önce Safari'de Paylaş → Ana Ekrana Ekle yap, sonra ana ekrandaki Sifon'dan bu tuşa bas."
      : "Bu tarayıcı bildirim desteklemiyor.";
    return;
  }
  const p = Notification.permission;
  btn.disabled = p === "denied";
  btn.classList.toggle("btn--ghost", p === "granted");
  btn.lastChild.textContent = p === "granted" ? "Bildirimler açık" : "Bildirimleri aç";
  txt.textContent = p === "denied"
    ? "Bildirim izni reddedilmiş. Ayarlar → Bildirimler → Sifon'dan izin ver."
    : "Bildirimler doğrudan Sifon'a gelir, başka uygulama gerekmez.";
}
async function enablePush(silent = false) {
  if (!pushSupported() || !cfg.code) { if (!silent) alert(cfg.code ? "Bu cihaz bildirim desteklemiyor." : "Önce kaydet."); return false; }
  try {
    const perm = silent ? Notification.permission : await Notification.requestPermission();
    if (perm !== "granted") { updPushUI(); updPushHint(); return false; }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) }));
    const s = sub.toJSON();
    const r = await fetch(`${NTFY}/v1/webpush`, { method: "POST", body: JSON.stringify({ endpoint: s.endpoint, auth: s.keys.auth, p256dh: s.keys.p256dh, topics: [topic(cfg.role)] }) });
    if (!r.ok) throw new Error(r.status);
    updPushUI(); updPushHint();
    if (!silent) toast("Bildirimler açıldı");
    return true;
  } catch (e) {
    if (!silent) alert("Bildirimler açılamadı: " + e.message);
    return false;
  }
}
function updPushHint() {
  $("pushHint").classList.toggle("hide", !(standalone && pushSupported() && Notification.permission !== "granted"));
}
async function testNotify() {
  const f = readForm();
  if (f.code.length < 8) { alert("Önce kodu gir ve kaydet."); return; }
  try {
    const r = await fetch(NTFY, { method: "POST", body: JSON.stringify({
      topic: `${f.code}-${f.role}`, title: "Sifon", message: "Test bildirimi geldi. Her şey yolunda!",
      tags: ["bell"], click: APP_URL,
    }) });
    toast(r.ok ? "Test gönderildi, birkaç saniyede gelir" : "Gönderilemedi, tekrar dene", !r.ok);
  } catch (e) { alert("Gönderilemedi. İnternet bağlantını kontrol et."); }
}

/* ---------- ana ekran ---------- */
function showApp() {
  $("setup").classList.add("hide"); $("app").classList.remove("hide");
  $("installHint").classList.toggle("hide", standalone || !/iPhone|iPad/i.test(navigator.userAgent));
  updPushHint();
  // Safari'de adres çubuğunda kurulum bilgisi dursun ki Ana Ekrana Ekle onu alsın.
  if (!standalone && location.hash !== cfgHash()) history.replaceState(null, "", APP_URL + cfgHash());
  // Kayıt 60 günde düşmesin diye her açılışta tazele.
  if (pushSupported() && Notification.permission === "granted") enablePush(true);
  $("stAn").textContent = nameOf("a"); $("stBn").textContent = nameOf("b");
  $("presTitle").textContent = `${nameOf(other(cfg.role))} dışarıda`;
  $("presSub").textContent = "Durum yükleniyor…";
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
  toast("Gönderiliyor…");
  try {
    const r = await fetch(NTFY, {
      method: "POST",
      body: JSON.stringify({
        topic: topic(other(cfg.role)),
        title: me,
        message: `${me} ${m.t}`,
        // Tek etiket: ntfy bunu başlığın başına emoji olarak koyar, uygulama da türü bundan okur.
        tags: [m.tags],
        priority: m.prio || 4,
        click: APP_URL,
      }),
    });
    if (!r.ok) throw new Error(r.status);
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

async function loadLog() {
  try {
    const r = await fetch(`${NTFY}/${topic("a")},${topic("b")}/json?poll=1&since=12h`, { cache: "no-store" });
    const OLD_TAGS = { white_check_mark: "out", iphone: "long", rotating_light: "paper" };
    const kindOf = x => {
      const tags = x.tags || [], k = tags.find(t => t.startsWith("k_"));
      if (k) return k.slice(2);
      for (const t of tags) { const hit = Object.keys(MSGS).find(n => MSGS[n].tags === t) || OLD_TAGS[t]; if (hit) return hit; }
      return "";
    };
    const items = (await r.text()).trim().split("\n").filter(Boolean).map(l => JSON.parse(l))
      .filter(x => x.event === "message" && MSGS[kindOf(x)]).sort((a, b) => b.time - a.time);
    // -a konusuna gideni ikinci kişi, -b'ye gideni birinci kişi gönderir
    const sender = x => (x.topic.endsWith("-a") ? "b" : "a");

    let cA = 0, cB = 0;
    items.forEach(x => { const k = kindOf(x); if (k === "toilet" || k === "poop") sender(x) === "a" ? cA++ : cB++; });
    $("stA").textContent = cA; $("stB").textContent = cB;

    const them = other(cfg.role), last = items.find(x => sender(x) === them);
    const inside = last && INSIDE.includes(kindOf(last)) && Date.now() / 1000 - last.time < 3600;
    $("presence").classList.toggle("is-busy", !!inside);
    $("stateChip").textContent = inside ? "Dolu" : "Boş";
    $("presIcon").setAttribute("href", inside ? "#i-door" : "#i-door-open");
    $("presTitle").textContent = inside ? `${nameOf(them)} içeride` : `${nameOf(them)} dışarıda`;
    $("presSub").textContent = last ? `Son hareket ${ago(last.time)}` : "Son 12 saatte hareket yok";

    $("log").innerHTML = items.length ? items.slice(0, 30).map(x => {
      const k = kindOf(x), t = new Date(x.time * 1000).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
      return `<li class="k-${k}"><svg class="i e" aria-hidden="true"><use href="#i-${MSGS[k].i}"/></svg><span>${esc(x.message)}</span><time>${t}</time></li>`;
    }).join("") : `<li class="empty">Henüz kimse gitmedi. İlk basan sen ol.</li>`;
  } catch (e) {
    $("presSub").textContent = "Durum şu an alınamıyor";
    $("log").innerHTML = `<li class="empty">Geçmiş yüklenemedi. Bağlantı gelince kendiliğinden yenilenir.</li>`;
  }
}

/* ---------- bağlama ---------- */
$("code").addEventListener("input", updSub);
$("dice").addEventListener("click", genCode);
$("segA").addEventListener("click", () => pick("a"));
$("segB").addEventListener("click", () => pick("b"));
$("saveBtn").addEventListener("click", save);
$("inviteBtn").addEventListener("click", invite);
$("copyCfgBtn").addEventListener("click", copyCfg);
$("pasteBtn").addEventListener("click", pasteCfg);
$("pushBtn").addEventListener("click", () => enablePush(false));
$("pushHint").addEventListener("click", () => enablePush(false));
$("testBtn").addEventListener("click", testNotify);
$("gearBtn").addEventListener("click", showSetup);
document.querySelectorAll("[data-kind]").forEach(b => b.addEventListener("click", () => send(b.dataset.kind, b)));

document.addEventListener("visibilitychange", () => { if (!document.hidden && cfg.code && !$("app").classList.contains("hide")) loadLog(); });
setInterval(() => { if (!document.hidden && cfg.code && !$("app").classList.contains("hide")) loadLog(); }, 30000);

window.addEventListener("hashchange", () => { if (/^#join=/.test(location.hash)) readHash(); });
if (!readHash()) cfg.code ? showApp() : showSetup();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
