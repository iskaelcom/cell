// Riwayat penjelajahan: setiap halaman yang dibuka dicatat (alamat, judul, ikon, waktu)
// dan disimpan di history.json. Hanya di komputer ini, tidak dikirim ke mana pun.
const { EventEmitter } = require('events');
const settings = require('./settings');

const MAX_ENTRIES = 10000;
const events = new EventEmitter(); // 'changed', 'cleared' (riwayat biasa dikosongkan), 'removed' (alamat yang dihapus)
let entries = null; // terbaru di depan
let saveTimer = null;
let emitTimer = null;

function load() {
  entries ??= settings.read('history.json') || [];
  return entries;
}

// Riwayat privat: hanya di memori, tidak pernah ditulis ke disk, dihapus saat jendela/tab privat terakhir ditutup.
let privateEntries = [];
const list = (priv) => (priv ? privateEntries : load());

// Yang disimpan: MAX_ENTRIES terbaru, ditambah halaman lama milik jejak yang disematkan.
function kept(l = load()) {
  if (l.length <= MAX_ENTRIES) return l;
  const at = new Map(l.map((e) => [e.id, e]));
  const pinned = (e) => { for (let n = 0; e && n < MAX_ENTRIES; n++) { if (e.pin) return true; e = at.get(e.back || e.from); } return false; };
  return l.filter((e, i) => i < MAX_ENTRIES || pinned(e));
}

function changed(priv = false) {
  if (!priv) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => settings.write('history.json', kept()), 1000);
  }
  if (!emitTimer) emitTimer = setTimeout(() => { emitTimer = null; events.emit('changed'); }, 300);
}

// Tulis ke disk sekarang juga (misalnya sebelum Cell keluar), tanpa menunggu jeda.
function flush() {
  clearTimeout(saveTimer);
  settings.write('history.json', kept());
}

const enabled = () => settings.get('saveHistory') !== false;
const recordable = (url) => /^https?:\/\//i.test(url || '');

// Halaman baru dibuka di sebuah tab. private: dari tab privat (dicatat di memori saja).
// sandbox: id sandbox privat (riwayat privat ditampilkan & dihapus per sandbox).
// from / back: untuk Jejak (trails.js). Mengembalikan id halaman ini (kunjungan ulang: id kunjungan pertamanya).
function visit(url, title, { private: priv = false, sandbox = null, from = null, back = null, favicon = null } = {}) {
  if ((!priv && !enabled()) || !recordable(url)) return;
  const l = list(priv);
  const known = (id) => (id && l.some((e) => e.id === id && (!priv || e.sandbox === sandbox)) ? id : null);
  from = known(from);
  back = known(back);
  const nodeId = (e) => e.back || e.id;
  // Alamat yang sama dibuka dari halaman lain adalah cabang baru di Jejak, jadi tidak digabung.
  const other = l[0] && ((from && from !== nodeId(l[0]) && from !== l[0].from) || (back && back !== nodeId(l[0])));
  // Reload atau navigasi ulang ke alamat yang sama dalam 30 menit: perbarui saja, jangan dobel.
  if (l[0] && !other && l[0].url === url && l[0].sandbox === (priv ? sandbox : undefined) && Date.now() - l[0].visitedAt < 30 * 60 * 1000) {
    l[0].visitedAt = Date.now();
    if (title) l[0].title = title;
  } else {
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url, title: title || '', favicon, visitedAt: Date.now() };
    if (priv) entry.sandbox = sandbox;
    if (back) entry.back = back;
    else if (from) entry.from = from;
    l.unshift(entry);
  }
  changed(priv);
  return nodeId(l[0]);
}

// Id halaman terakhir dengan alamat ini (untuk melanjutkan jejak tab yang dibuka lagi).
function nodeFor(url, { private: priv = false, sandbox = null } = {}) {
  const e = list(priv).find((x) => x.url === url && (!priv || x.sandbox === sandbox));
  return e ? e.back || e.id : null;
}

const byId = (id, { private: priv = false } = {}) => list(priv).find((e) => e.id === id) || null;

// Nama dan sematan sebuah jejak, disimpan di halaman pertamanya. name kosong = kembali ke judul halaman.
function mark(id, { name, pinned }, { private: priv = false } = {}) {
  const e = byId(id, { private: priv });
  if (!e) return;
  if (name !== undefined) { const s = String(name).replace(/\s+/g, ' ').trim().slice(0, 80); if (s) e.name = s; else delete e.name; }
  if (pinned !== undefined) { if (pinned) e.pin = true; else delete e.pin; }
  changed(priv);
}

// Impor riwayat dari browser lain: [{ url, title, visitedAt }]. Kunjungan yang sama persis dilewati,
// lalu semuanya diurutkan dari yang terbaru (maksimal MAX_ENTRIES). Mengembalikan jumlah yang ditambahkan.
function importEntries(list) {
  const l = load();
  const seen = new Set(l.map((e) => `${e.url} ${e.visitedAt}`));
  let added = 0;
  for (const v of list) {
    if (!recordable(v.url) || !Number.isFinite(v.visitedAt)) continue;
    const key = `${v.url} ${v.visitedAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    l.push({ id: `${v.visitedAt}-${Math.random().toString(36).slice(2, 7)}`, url: v.url, title: v.title || '', favicon: null, visitedAt: v.visitedAt });
    added++;
  }
  l.sort((a, b) => b.visitedAt - a.visitedAt);
  entries = kept(l);
  changed();
  return added;
}

// Judul/ikon biasanya baru diketahui setelah halaman dimuat.
function update(url, patch, { private: priv = false, sandbox = null } = {}) {
  if ((!priv && !enabled()) || !recordable(url)) return;
  const entry = list(priv).find((e) => e.url === url && (!priv || e.sandbox === sandbox));
  if (!entry) return;
  if (patch.title !== undefined && patch.title) entry.title = patch.title;
  if (patch.favicon !== undefined) entry.favicon = patch.favicon;
  changed(priv);
}

// sandboxes: untuk riwayat privat, hanya entri dari sandbox-sandbox ini (null = semua).
function search(query = '', { limit = 300, before = Infinity, private: priv = false, sandboxes = null } = {}) {
  const q = String(query).trim().toLowerCase();
  const out = [];
  for (const e of list(priv)) {
    if (priv && sandboxes && !sandboxes.includes(e.sandbox)) continue;
    if (e.visitedAt >= before) continue;
    if (q && !e.url.toLowerCase().includes(q) && !e.title.toLowerCase().includes(q)) continue;
    out.push(e);
    if (out.length >= limit) break;
  }
  return out;
}

// Halaman yang dihapus ada di tengah jejak: lanjutannya disambung ke kunjungan ulangnya, atau ke halaman sebelumnya.
function relink(l, gone) {
  const heir = new Map(); // id yang dihapus → kunjungan ulang tertua yang tersisa
  for (const e of l) if (e.back && gone.has(e.back) && !gone.has(e.id)) heir.set(e.back, e);
  const from = new Map(l.filter((e) => gone.has(e.id)).map((e) => [e.id, e.from]));
  const next = (id) => { while (id && gone.has(id) && !heir.has(id)) id = from.get(id); return heir.get(id)?.id || id; };
  // Halaman pertama jejak yang bernama atau disematkan: tandanya pindah ke penggantinya (yang paling lama).
  for (const root of l) {
    if (!gone.has(root.id) || !(root.name || root.pin)) continue;
    const under = (id) => { while (id && gone.has(id)) { if (id === root.id) return true; id = from.get(id); } return false; };
    const next = heir.get(root.id) || l.findLast((e) => !gone.has(e.id) && under(e.back || e.from));
    if (next) { if (root.name) next.name ||= root.name; if (root.pin) next.pin = true; }
  }
  for (const e of l) {
    if (gone.has(e.id)) continue;
    if (e.back && gone.has(e.back)) {
      const first = heir.get(e.back);
      if (first === e) { const up = next(from.get(e.back)); delete e.back; if (up) e.from = up; } else e.back = first.id;
    } else if (e.from && gone.has(e.from)) {
      const up = next(e.from);
      if (up) e.from = up; else delete e.from;
    }
  }
}

function remove(ids, { private: priv = false } = {}) {
  const set = new Set(ids);
  const urls = priv ? [] : load().filter((e) => set.has(e.id)).map((e) => e.url);
  relink(list(priv), set);
  if (priv) privateEntries = privateEntries.filter((e) => !set.has(e.id));
  else entries = load().filter((e) => !set.has(e.id));
  if (urls.length) events.emit('removed', urls);
  changed(priv);
}

// sandbox / sandboxes: untuk riwayat privat, hapus hanya entri sandbox tersebut.
function clear({ private: priv = false, sandbox = null, sandboxes = null } = {}) {
  const only = sandboxes || (sandbox ? [sandbox] : null);
  if (priv) privateEntries = only ? privateEntries.filter((e) => !only.includes(e.sandbox)) : [];
  else { entries = []; events.emit('cleared'); }
  changed(priv);
}

// Alamat tanpa skema dan "www.", misalnya "https://www.bing.com/x" -> "bing.com/x".
// Sumber saran: riwayat biasa, atau (tab privat) riwayat privat di memori milik sandbox itu saja.
const sourceFor = ({ private: priv = false, sandbox = null } = {}) =>
  (priv ? privateEntries.filter((e) => !sandbox || e.sandbox === sandbox) : load());

const bare = (url) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');

// Saran untuk address bar: dikelompokkan per alamat, diurutkan menurut kecocokan,
// seberapa sering, dan seberapa baru dibuka.
function suggest(text, limit = 6, ctx = {}) {
  const q = String(text).trim().toLowerCase();
  if (!q) return [];
  const byUrl = new Map();
  for (const e of sourceFor(ctx)) {
    const b = bare(e.url).toLowerCase();
    const title = (e.title || '').toLowerCase();
    // Cocok di awal alamat, atau di awal salah satu bagian nama host (misalnya "wik" → en.wikipedia.org).
    const host = b.split('/')[0];
    const prefix = b.startsWith(q) || (!q.includes('/') && host.split('.').some((part) => part.startsWith(q)));
    if (!prefix && !b.includes(q) && !title.includes(q)) continue;
    const item = byUrl.get(e.url) || { url: e.url, title: e.title, favicon: e.favicon, visits: 0, last: 0, prefix, inUrl: b.includes(q) };
    item.visits++;
    if (e.visitedAt > item.last) { item.last = e.visitedAt; item.title = e.title || item.title; item.favicon = e.favicon || item.favicon; }
    byUrl.set(e.url, item);
  }
  const now = Date.now();
  const score = (i) => (i.prefix ? 100 : i.inUrl ? 40 : 20)
    + Math.min(i.visits, 20) * 3
    + (now - i.last < 86400000 ? 20 : now - i.last < 7 * 86400000 ? 10 : 0)
    - bare(i.url).length / 50; // alamat pendek (beranda) sedikit didahulukan
  return [...byUrl.values()].sort((a, b) => score(b) - score(a)).slice(0, limit);
}

// Pelengkap otomatis: kalau ketikan adalah awal dari situs yang pernah dibuka,
// lengkapi ke nama situsnya (atau ke alamat lengkap kalau ketikan sudah memuat "/").
function complete(text, ctx = {}) {
  const q = String(text).trim().toLowerCase();
  if (!q || /\s/.test(q)) return null;
  const counts = new Map();
  for (const e of sourceFor(ctx)) {
    const b = bare(e.url);
    if (!b.toLowerCase().startsWith(q)) continue;
    const target = q.includes('/') ? b : b.split('/')[0];
    counts.set(target, (counts.get(target) || 0) + 1);
  }
  let best = null;
  for (const [target, n] of counts) if (!best || n > best.n || (n === best.n && target.length < best.target.length)) best = { target, n };
  return best && best.target.toLowerCase() !== q ? best.target : null;
}

// Situs yang paling sering dibuka (untuk halaman tab baru), dikelompokkan per host.
function topSites(limit = 8, hidden = []) {
  const byHost = new Map();
  for (const e of load()) {
    let host;
    try { host = new URL(e.url).hostname.replace(/^www\./, ''); } catch { continue; }
    if (hidden.includes(host)) continue;
    const s = byHost.get(host) || { host, url: new URL(e.url).origin + '/', title: '', favicon: null, visits: 0, last: 0 };
    s.visits++;
    if (e.visitedAt > s.last) { s.last = e.visitedAt; s.favicon = e.favicon || s.favicon; }
    // Judul hanya dari halaman depan situs; judul artikel (misalnya "Cat - Wikipedia") tidak cocok jadi nama situs.
    if (e.title && new URL(e.url).pathname === '/') s.title = e.title;
    byHost.set(host, s);
  }
  return [...byHost.values()].sort((a, b) => b.visits - a.visits || b.last - a.last).slice(0, limit);
}

module.exports = { flush, importEntries, events, visit, nodeFor, byId, mark, update, search, remove, clear, enabled, suggest, complete, topSites, count: ({ private: priv = false, sandboxes = null } = {}) => list(priv).filter((e) => !priv || !sandboxes || sandboxes.includes(e.sandbox)).length };
