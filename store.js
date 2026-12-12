// Arşiv: ntfy.sh mesajları 12 saat tutar, o yüzden her hareket telefonun kendi hafızasına (IndexedDB) yazılır.
// Bu dosyayı hem sayfa (app.js) hem arka plan betiği (sw.js) kullanır: bildirim gelince uygulama kapalıyken de kaydedilir.
const ARCHIVE_KINDS = ["toilet", "poop", "in", "out", "long", "paper"];
const KIND_TAGS = {
  droplet: "toilet", poop: "poop", toilet: "in", door: "out", hourglass_flowing_sand: "long", roll_of_paper: "paper",
  white_check_mark: "out", iphone: "long", rotating_light: "paper", // eski sürümün etiketleri
};

// Mesajın türü: önce eski "k_" etiketi, sonra emoji etiketi.
function kindOfMsg(x) {
  const tags = x.tags || [], k = tags.find(t => t.startsWith("k_"));
  if (k) return k.slice(2);
  for (const t of tags) if (KIND_TAGS[t]) return KIND_TAGS[t];
  return "";
}

function archiveDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("sifon", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("events", { keyPath: "id" }).createIndex("time", "time");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

// Aynı mesaj iki kez gelirse (bildirim + liste) kimliği aynı olduğu için tek kayıt kalır.
async function archivePut(msgs) {
  const rows = msgs
    .map(m => ({ id: m.id, time: m.time, topic: m.topic, title: m.title || "", message: m.message || "", kind: kindOfMsg(m) }))
    .filter(r => r.id && r.time && r.topic && ARCHIVE_KINDS.includes(r.kind));
  if (!rows.length) return 0;
  const db = await archiveDB();
  await new Promise((res, rej) => {
    const tx = db.transaction("events", "readwrite");
    rows.forEach(r => tx.objectStore("events").put(r));
    tx.oncomplete = res; tx.onerror = () => rej(tx.error);
  });
  db.close();
  return rows.length;
}

async function archiveAll() {
  const db = await archiveDB();
  const rows = await new Promise((res, rej) => {
    const r = db.transaction("events").objectStore("events").getAll();
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  db.close();
  return rows;
}
