// Sifon sunucusu. ntfy.sh tarayıcıdan yazmayı engelledi ve ortak adreslerde kotası doluyor;
// bu yüzden ntfy'nin Sifon'un kullandığı küçük parçasını burada aynı biçimde sunuyoruz:
//   POST /                         mesaj yayınla (ntfy JSON biçimi), abonelere Web Push gönder
//   GET  /<konu,konu>/json?poll=1  mesajları satır satır JSON olarak ver (since=all | 12h | unix)
//   POST/DELETE /v1/webpush        bildirim aboneliği ekle / sil
// Mesajlar 30 gün tutulur (kodla geri yükleme eski adları arar), liste istemcide 12 saate süzülür.
const ORIGIN = /^(https:\/\/jesusselimm\.github\.io|http:\/\/127\.0\.0\.1:\d+)$/; // site + yerel deneme
const TOPIC = /^sifon-[a-z0-9]{6}-[abk]$/;
const PUSH_HOSTS = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const MAX = 4096, KEEP = 30 * 86400;
const SUB = "https://jesusselimm.github.io/sifon/";

const cors = o => ({ "Access-Control-Allow-Origin": o, "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" });
const json = (h, data, status = 200) => new Response(JSON.stringify(data) + "\n", { status, headers: { ...h, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const fail = (h, status, error) => json(h, { error }, status);
const now = () => Math.floor(Date.now() / 1000);
const rid = () => { const a = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(12)); return Array.from(b, x => a[x % a.length]).join(""); };
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : undefined);

async function body(req) {
  const t = await req.text();
  if (t.length > MAX) throw [413, "size"];
  try { return JSON.parse(t); } catch { throw [400, "json"]; }
}

export default {
  async fetch(req, env, ctx) {
    const o = req.headers.get("Origin") || "";
    if (!ORIGIN.test(o)) return fail({}, 403, "origin");
    const h = cors(o);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    try {
      if (req.method === "POST" && url.pathname === "/") return await publish(env, ctx, h, await body(req));
      if (url.pathname === "/v1/webpush" && req.method === "POST") return await subscribe(env, h, await body(req));
      if (url.pathname === "/v1/webpush" && req.method === "DELETE") return await unsubscribe(env, h, await body(req));
      const m = url.pathname.match(/^\/([a-z0-9,-]+)\/json$/);
      if (req.method === "GET" && m) return await poll(env, h, m[1].split(","), url.searchParams.get("since") || "all");
      return fail(h, 404, "path");
    } catch (e) {
      if (Array.isArray(e)) return fail(h, e[0], e[1]);
      console.error(e);
      return fail(h, 500, "server");
    }
  },
};

async function publish(env, ctx, h, j) {
  if (!TOPIC.test(j.topic || "")) return fail(h, 400, "topic");
  const time = now();
  const msg = {
    id: rid(), time, expires: time + 43200, event: "message", topic: j.topic,
    title: str(j.title, 80), message: str(j.message, 300) || "", priority: Number.isInteger(j.priority) ? j.priority : undefined,
    tags: Array.isArray(j.tags) ? j.tags.filter(t => typeof t === "string").slice(0, 5).map(t => t.slice(0, 40)) : undefined,
    click: typeof j.click === "string" && j.click.startsWith(SUB) ? j.click : undefined,
  };
  const text = JSON.stringify(msg);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO messages (id, time, topic, json) VALUES (?, ?, ?, ?)").bind(msg.id, time, msg.topic, text),
    env.DB.prepare("DELETE FROM messages WHERE time < ?").bind(time - KEEP),
  ]);
  ctx.waitUntil(fanout(env, msg));
  return json(h, msg);
}

async function poll(env, h, topics, since) {
  if (!topics.length || topics.length > 3 || !topics.every(t => TOPIC.test(t))) return fail(h, 400, "topic");
  let from = 0;
  const d = since.match(/^(\d+)([smh])$/);
  if (d) from = now() - +d[1] * { s: 1, m: 60, h: 3600 }[d[2]];
  else if (/^\d+$/.test(since)) from = +since;
  const q = `SELECT json FROM messages WHERE topic IN (${topics.map(() => "?").join(",")}) AND time >= ? ORDER BY time, id LIMIT 500`;
  const { results } = await env.DB.prepare(q).bind(...topics, from).all();
  return new Response(results.map(r => r.json + "\n").join(""), { headers: { ...h, "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}

function checkSub(j) {
  let u; try { u = new URL(j.endpoint); } catch { throw [400, "endpoint"]; }
  if (u.protocol !== "https:" || !PUSH_HOSTS.test(u.hostname)) throw [400, "endpoint"];
  if (typeof j.auth !== "string" || j.auth.length > 64) throw [400, "auth"];
}

async function subscribe(env, h, j) {
  checkSub(j);
  if (typeof j.p256dh !== "string" || j.p256dh.length > 128) return fail(h, 400, "p256dh");
  if (!Array.isArray(j.topics) || !j.topics.length || j.topics.length > 2 || !j.topics.every(t => TOPIC.test(t))) return fail(h, 400, "topic");
  const t = now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM subs WHERE endpoint = ?").bind(j.endpoint),
    ...j.topics.map(tp => env.DB.prepare("INSERT INTO subs (endpoint, topic, auth, p256dh, updated) VALUES (?, ?, ?, ?, ?)").bind(j.endpoint, tp, j.auth, j.p256dh, t)),
  ]);
  return json(h, { success: true });
}

async function unsubscribe(env, h, j) {
  checkSub(j);
  await env.DB.prepare("DELETE FROM subs WHERE endpoint = ? AND auth = ?").bind(j.endpoint, j.auth).run();
  return json(h, { success: true });
}

async function fanout(env, msg) {
  const { results } = await env.DB.prepare("SELECT endpoint, auth, p256dh FROM subs WHERE topic = ?").bind(msg.topic).all();
  const payload = new TextEncoder().encode(JSON.stringify({ event: "message", message: msg }));
  await Promise.all(results.map(async s => {
    try {
      const r = await sendPush(env, s, payload);
      if (r.status === 404 || r.status === 410) await env.DB.prepare("DELETE FROM subs WHERE endpoint = ?").bind(s.endpoint).run();
      else if (!r.ok) console.error("push", r.status, await r.text());
    } catch (e) { console.error("push", e); }
  }));
}

/* ---------- Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) ---------- */
const b64u = {
  enc: b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0)),
};
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const te = s => new TextEncoder().encode(s);
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

let signKey;
async function vapidHeader(env, endpoint) {
  signKey ||= await crypto.subtle.importKey("jwk", JSON.parse(env.VAPID_JWK), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u.enc(te(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u.enc(te(JSON.stringify({ aud: new URL(endpoint).origin, exp: now() + 12 * 3600, sub: SUB })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signKey, te(`${head}.${claims}`));
  return `vapid t=${head}.${claims}.${b64u.enc(sig)}, k=${env.VAPID_PUB}`;
}

async function encrypt(sub, plain) {
  const uaPub = b64u.dec(sub.p256dh), auth = b64u.dec(sub.auth);
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, shared, cat(te("WebPush: info\0"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(plain, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

async function sendPush(env, sub, payload) {
  return fetch(sub.endpoint, {
    method: "POST",
    headers: { Authorization: await vapidHeader(env, sub.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
    body: await encrypt(sub, payload),
  });
}
export { encrypt as _encrypt, vapidHeader as _vapidHeader }; // yalnız testler için
