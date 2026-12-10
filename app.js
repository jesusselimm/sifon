const NTFY = "https://ntfy.sh";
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
function updSub() {
  const c = cleanCode($("code").value);
  $("subTopic").textContent = c ? `${c}-${role}` : "—";
}
function showSetup() {
  $("app").classList.add("hide"); $("setup").classList.remove("hide");
  $("code").value = cfg.code || ""; if (!cfg.code) genCode();
  $("nameA").value = cfg.nameA || ""; $("nameB").value = cfg.nameB || "";
  pick(cfg.role || "a");
}
function readForm() {
  return { code: cleanCode($("code").value), nameA: $("nameA").value.trim(), nameB: $("nameB").value.trim(), role };
}
function save() {
  const f = readForm();
  if (f.code.length < 8) { alert("Çift kodu en az 8 karakter olmalı. Zar tuşuyla yeni bir kod üretebilirsin."); return; }
  cfg = f;
  try { localStorage.setItem("tcfg", JSON.stringify(cfg)); } catch (e) {}
  showApp();
}

// Davet linki: kod ve isimler URL'nin # kısmında gider (sunucuya hiç gönderilmez).
async function invite() {
  const f = readForm();
  if (f.code.length < 8) { alert("Önce geçerli bir çift kodu gir."); return; }
  const payload = encodeURIComponent(JSON.stringify({ k: f.code, a: f.nameA, b: f.nameB, r: other(f.role) }));
  const url = `${APP_URL}#join=${payload}`;
  const text = "Sifon'a katıl 🚽 Linki aç, Kaydet'e bas, sonra ntfy'de konuya abone ol.";
  try {
    if (navigator.share) await navigator.share({ title: "Sifon", text, url });
    else { await navigator.clipboard.writeText(url); alert("Davet linki kopyalandı. Ona gönder."); }
  } catch (e) { /* paylaşım iptal edildi */ }
}
function readJoin() {
  const m = location.hash.match(/^#join=(.+)$/);
  if (!m) return false;
  try {
    const j = JSON.parse(decodeURIComponent(m[1]));
    history.replaceState(null, "", APP_URL);
    showSetup();
    $("code").value = cleanCode(j.k || ""); $("nameA").value = j.a || ""; $("nameB").value = j.b || "";
    pick(j.r === "a" ? "a" : "b");
    $("joinNote").classList.remove("hide");
    return true;
  } catch (e) { return false; }
}
async function copyTopic() {
  const t = $("subTopic").textContent;
  if (t === "—") return;
  try { await navigator.clipboard.writeText(t); const s = $("copyBtn").querySelector("span"); s.textContent = "Kopyalandı"; setTimeout(() => (s.textContent = "Kopyala"), 1500); } catch (e) {}
}
async function testNotify() {
  const f = readForm();
  if (f.code.length < 8) { alert("Önce kodu gir ve kaydet."); return; }
  try {
    const r = await fetch(NTFY, { method: "POST", body: JSON.stringify({
      topic: `${f.code}-${f.role}`, title: "Sifon", message: "Test bildirimi geldi. Her şey yolunda!",
      tags: ["bell"], click: APP_URL,
    }) });
    alert(r.ok ? "Gönderildi. ntfy'den bildirim geldiyse kurulum tamam." : "Gönderilemedi, tekrar dene.");
  } catch (e) { alert("Gönderilemedi. İnternet bağlantını kontrol et."); }
}

/* ---------- ana ekran ---------- */
function showApp() {
  $("setup").classList.add("hide"); $("app").classList.remove("hide");
  $("installHint").classList.toggle("hide", standalone || !/iPhone|iPad|Android/i.test(navigator.userAgent));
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
$("copyBtn").addEventListener("click", copyTopic);
$("testBtn").addEventListener("click", testNotify);
$("gearBtn").addEventListener("click", showSetup);
document.querySelectorAll("[data-kind]").forEach(b => b.addEventListener("click", () => send(b.dataset.kind, b)));

document.addEventListener("visibilitychange", () => { if (!document.hidden && cfg.code && !$("app").classList.contains("hide")) loadLog(); });
setInterval(() => { if (!document.hidden && cfg.code && !$("app").classList.contains("hide")) loadLog(); }, 30000);

window.addEventListener("hashchange", readJoin);
if (!readJoin()) cfg.code ? showApp() : showSetup();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
