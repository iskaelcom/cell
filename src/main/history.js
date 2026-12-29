// Riwayat penjelajahan: setiap halaman yang dibuka dicatat (alamat, judul, ikon, waktu)
// dan disimpan di history.json. Hanya di komputer ini, tidak dikirim ke mana pun.
const { EventEmitter } = require('events');
const settings = require('./settings');

const MAX_ENTRIES = 10000;
const events = new EventEmitter(); // 'changed', 'cleared' (riwayat biasa dikosongkan)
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

function changed(priv = false) {
  if (!priv) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => settings.write('history.json', load().slice(0, MAX_ENTRIES)), 1000);
  }
  if (!emitTimer) emitTimer = setTimeout(() => { emitTimer = null; events.emit('changed'); }, 300);
}

// Tulis ke disk sekarang juga (misalnya sebelum Cell keluar), tanpa menunggu jeda.
function flush() {
  clearTimeout(saveTimer);
  settings.write('history.json', load().slice(0, MAX_ENTRIES));
}

const enabled = () => settings.get('saveHistory') !== false;
const recordable = (url) => /^https?:\/\//i.test(url || '');

// Halaman baru dibuka di sebuah tab. private: dari tab privat (dicatat di memori saja).
// sandbox: id sandbox privat (riwayat privat ditampilkan & dihapus per sandbox).
function visit(url, title, { private: priv = false, sandbox = null } = {}) {
  if ((!priv && !enabled()) || !recordable(url)) return;
  const l = list(priv);
  // Reload atau navigasi ulang ke alamat yang sama dalam 30 menit: perbarui saja, jangan dobel.
  if (l[0] && l[0].url === url && l[0].sandbox === (priv ? sandbox : undefined) && Date.now() - l[0].visitedAt < 30 * 60 * 1000) {
    l[0].visitedAt = Date.now();
    if (title) l[0].title = title;
  } else {
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url, title: title || '', favicon: null, visitedAt: Date.now() };
    if (priv) entry.sandbox = sandbox;
    l.unshift(entry);
  }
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
  if (l.length > MAX_ENTRIES) l.length = MAX_ENTRIES;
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

function remove(ids, { private: priv = false } = {}) {
  const set = new Set(ids);
  if (priv) privateEntries = privateEntries.filter((e) => !set.has(e.id));
  else entries = load().filter((e) => !set.has(e.id));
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

module.exports = { flush, importEntries, events, visit, update, search, remove, clear, enabled, suggest, complete, topSites, count: ({ private: priv = false, sandboxes = null } = {}) => list(priv).filter((e) => !priv || !sandboxes || sandboxes.includes(e.sandbox)).length };
