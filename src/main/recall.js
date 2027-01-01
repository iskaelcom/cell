// Mesin Ingatan (opsional, Pengaturan → Privasi): isi halaman yang benar-benar dibaca disimpan di perangkat ini, supaya
// halamannya bisa dicari lagi dari isinya. Memakai SQLite bawaan Electron (pencarian teks FTS5), tanpa layanan luar.
// Pencariannya mencocokkan kata, bukan memahami arti.
const { app } = require('electron');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const history = require('./history');
const highlights = require('./highlights');
const { siteOf } = require('./site-data');

const TICK = 2000;
const READ_AT = [4, 30];      // detak: disimpan setelah ±8 detik dilihat, lalu diperbarui setelah ±1 menit
const MAX_TEXT = 50_000;
const MIN_TEXT = 120;
const MAX_PAGES = 15_000;
const KEEP_DAYS = 180;
const DAY = 24 * 3600 * 1000;
const PRELOAD_WORLD = 999;

const events = new EventEmitter(); // 'changed'
const file = () => path.join(app.getPath('userData'), 'recall.db');
const enabled = () => settings.get('recall') === true;
let db = null;
let timer = null;
let wiped = 0;              // naik setiap ingatan dikosongkan: halaman yang sedang terbuka tidak langsung disimpan lagi
const removed = new Set(); // alamat yang dihapus selagi mungkin masih terbuka

// Surat, obrolan, dan perbankan tidak pernah disimpan.
const SKIP_HOST = /(^|\.)(mail\.|webmail\.|outlook\.|(web|chat)\.whatsapp\.com$|web\.telegram\.org$|messenger\.com$|discord\.com$|slack\.com$|teams\.(microsoft|live)\.com$|messages\.google\.com$|chat\.google\.com$|(app|mail)\.proton\.me$)|bank|klikbca|(^|\.)(bca|bri|bni|paypal|wise|dana|ovo|gopay)\.(com|co\.id|id)$/i;
const SKIP_PATH = /\/(login|signin|sign-in|log-in|masuk|checkout|payment|pembayaran)(\/|$)/i;

function skippedSites() { const l = settings.get('recallSkip'); return Array.isArray(l) ? l : []; }
function wanted(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (!/^https?:$/.test(u.protocol) || SKIP_HOST.test(u.hostname) || SKIP_PATH.test(u.pathname)) return false;
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(u.hostname)) return false; // router, NAS, server sendiri
  return !skippedSites().includes(siteOf(url));
}

// ---- Basis data ----
function removeFiles() { for (const end of ['', '-journal', '-wal', '-shm']) fs.rmSync(file() + end, { force: true }); }
function close() { try { db?.close(); } catch { /* sudah tutup */ } db = null; }

function connect() {
  const { DatabaseSync } = require('node:sqlite');
  const d = new DatabaseSync(file());
  try {
    // secure_delete: teks yang dihapus ditimpa nol, tidak tertinggal di file.
    d.exec(`PRAGMA secure_delete = ON; PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS pages (id INTEGER PRIMARY KEY, url TEXT UNIQUE NOT NULL, site TEXT, title TEXT, favicon TEXT, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS pages_at ON pages (at);
      CREATE VIRTUAL TABLE IF NOT EXISTS body USING fts5(title, text, tokenize = 'unicode61 remove_diacritics 2');
      INSERT INTO body (body, rank) VALUES ('secure-delete', 1);`);
  } catch (e) { d.close(); throw e; }
  return d;
}
function open() {
  if (db) return db;
  try { db = connect(); } catch { removeFiles(); db = connect(); } // file rusak: mulai dari kosong
  forget('at < ?', [Date.now() - KEEP_DAYS * DAY]);
  return db;
}

// Hapus halaman yang cocok dengan syarat SQL.
function forget(where, args = []) {
  const ids = db.prepare(`SELECT id FROM pages WHERE ${where}`).all(...args).map((r) => r.id);
  if (!ids.length) return 0;
  const page = db.prepare('DELETE FROM pages WHERE id = ?');
  const body = db.prepare('DELETE FROM body WHERE rowid = ?');
  db.exec('BEGIN');
  for (const id of ids) { page.run(id); body.run(id); }
  db.exec('COMMIT');
  return ids.length;
}
const exists = () => !!db || fs.existsSync(file());
function drop(where, args) { if (exists() && (open(), forget(where, args))) events.emit('changed'); }

function save({ url, title, text, favicon }) {
  const key = highlights.keyOf(url);
  if (!key) return;
  open();
  const icon = favicon && favicon.length < 500 ? favicon : null;
  db.exec('BEGIN');
  try {
    const old = db.prepare('SELECT id FROM pages WHERE url = ?').get(key);
    let id = old?.id;
    if (old) {
      db.prepare('UPDATE pages SET title = ?, favicon = ?, at = ? WHERE id = ?').run(title, icon, Date.now(), id);
      db.prepare('DELETE FROM body WHERE rowid = ?').run(id);
    } else id = Number(db.prepare('INSERT INTO pages (url, site, title, favicon, at) VALUES (?, ?, ?, ?, ?)').run(key, siteOf(key), title, icon, Date.now()).lastInsertRowid);
    db.prepare('INSERT INTO body (rowid, title, text) VALUES (?, ?, ?)').run(id, title, text);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  const extra = count() - MAX_PAGES;
  if (extra > 0) forget('id IN (SELECT id FROM pages ORDER BY at LIMIT ?)', [extra]);
  events.emit('changed');
}

const count = () => db.prepare('SELECT count(*) AS n FROM pages').get().n;
function remove(id) {
  if (!exists()) return;
  const row = open().prepare('SELECT url FROM pages WHERE id = ?').get(Number(id) || 0);
  if (row) { removed.add(row.url); drop('url = ?', [row.url]); }
}
function removeSite(site) { wiped++; drop('site = ?', [site]); }
function clear() {
  wiped++;
  if (!exists()) return;
  close();
  removeFiles();
  events.emit('changed');
}

function skip(site, on) {
  if (!site) return;
  const rest = skippedSites().filter((s) => s !== site);
  settings.set('recallSkip', on ? [...rest, site].sort() : rest);
  if (on) removeSite(site);
  events.emit('changed');
}

history.events.on('cleared', clear);
history.events.on('removed', (urls) => {
  const keys = new Set(urls.map(highlights.keyOf).filter(Boolean));
  for (const key of keys) removed.add(key);
  if (!exists()) return;
  open();
  let n = 0;
  for (const key of keys) n += forget('url = ?', [key]);
  if (n) events.emit('changed');
});

// ---- Pencarian ----
const STOP = new Set(('yang di ke dari dan atau untuk dengan pada itu ini ada adalah saya aku kamu dia kita mereka apa siapa mana kapan kenapa gimana bagaimana cara soal tentang halaman artikel situs web pernah baca dibaca buka dibuka waktu tadi lagi juga sudah udah yg dgn utk '
  + 'the a an of to in on at for and or is are was were i you he she it we they this that what which who when where why how about page article site website read saw with from my').split(' '));

const startOfDay = (ms) => new Date(ms).setHours(0, 0, 0, 0);
// Keterangan waktu di dalam pencarian: { from, to, rest }.
function timeIn(query, now = Date.now()) {
  const today = startOfDay(now);
  const back = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d.getTime(); };
  const month = (n) => { const d = new Date(today); d.setDate(1); d.setMonth(d.getMonth() + n); return d.getTime(); };
  const weekday = (new Date(today).getDay() + 6) % 7; // Senin = 0
  const rules = [
    [/\b(hari ini|today)\b/i, () => [today, Infinity]],
    [/\b(kemarin|kemaren|yesterday)\b/i, () => [back(1), today]],
    [/\b(minggu ini|this week)\b/i, () => [back(weekday), Infinity]],
    [/\b(minggu (lalu|kemarin)|seminggu (lalu|yang lalu)|last week)\b/i, () => [back(weekday + 7), back(weekday)]],
    [/\b(bulan ini|this month)\b/i, () => [month(0), Infinity]],
    [/\b(bulan (lalu|kemarin)|last month)\b/i, () => [month(-1), month(0)]],
    [/\b(\d{1,3}) hari (yang )?lalu\b|\b(\d{1,3}) days? ago\b/i, (m) => { const n = Number(m[1] || m[3]); return [back(n), back(n - 1)]; }],
  ];
  rules.sort((a, b) => (b[0].exec(query)?.[0].length || 0) - (a[0].exec(query)?.[0].length || 0)); // "minggu kemarin" sebelum "kemarin"
  const m = rules[0][0].exec(query);
  if (!m) return { from: 0, to: Infinity, rest: query };
  const [from, to] = rules[0][1](m);
  return { from, to, rest: query.replace(m[0], ' ') };
}

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function wordsOf(text) {
  const all = [...new Set(fold(text).match(/[\p{L}\p{N}]+/gu) || [])];
  const main = all.filter((w) => !STOP.has(w) && w.length > 1);
  return (main.length ? main : all).slice(0, 12).map((w) => (w.length > 6 ? w.replace(/nya$/, '') : w));
}

const ROW = 'p.id, p.url, p.site, p.title, p.favicon, p.at';
function search(query = '', limit = 60) {
  if (!exists()) return [];
  open();
  const { from, to, rest } = timeIn(String(query).slice(0, 300));
  const until = Number.isFinite(to) ? to : Number.MAX_SAFE_INTEGER;
  const words = wordsOf(rest);
  if (!words.length) {
    return db.prepare(`SELECT ${ROW}, substr(b.text, 1, 180) AS snippet FROM pages p JOIN body b ON b.rowid = p.id WHERE p.at >= ? AND p.at < ? ORDER BY p.at DESC LIMIT ?`).all(from, until, limit);
  }
  // Kata dicocokkan dari depannya ("masak" menemukan "masakan"). Judul lebih berbobot daripada isi.
  const find = db.prepare(`SELECT ${ROW}, snippet(body, 1, char(1), char(2), '…', 28) AS snippet FROM body JOIN pages p ON p.id = body.rowid
    WHERE body MATCH ? AND p.at >= ? AND p.at < ? ORDER BY bm25(body, 4.0, 1.0) LIMIT ?`);
  const term = (w) => `"${w}"*`;
  const all = find.all(words.map(term).join(' AND '), from, until, limit);
  if (words.length === 1 || all.length >= limit) return all;
  // Yang memuat sebagian kata menyusul di bawahnya, paling sedikit separuhnya.
  const has = new Map();
  const ids = db.prepare('SELECT rowid AS id FROM body WHERE body MATCH ?');
  for (const w of words) for (const { id } of ids.all(term(w))) has.set(id, (has.get(id) || 0) + 1);
  const seen = new Set(all.map((r) => r.id));
  const some = find.all(words.map(term).join(' OR '), from, until, limit * 4).filter((r) => !seen.has(r.id) && has.get(r.id) >= words.length / 2);
  some.sort((a, b) => has.get(b.id) - has.get(a.id)); // urutan bm25 tetap untuk jumlah kata yang sama
  return [...all, ...some].slice(0, limit);
}

function state(query) {
  const on = enabled();
  const entries = on ? search(query) : [];
  return {
    on, recording: history.enabled(), entries, skipped: skippedSites(),
    total: on && exists() ? count() : 0, bytes: on && exists() ? fs.statSync(file()).size : 0,
  };
}

// ---- Membaca halaman ----
// Halaman dengan kolom kata sandi atau kartu yang terlihat dilewati.
const GRAB = `(() => {
  if (document.contentType !== 'text/html') return null;
  for (const e of document.querySelectorAll('input[type=password], input[autocomplete^="cc-"]')) if (e.checkVisibility() && e.offsetWidth > 1) return null;
  const size = (e) => e.innerText.length;
  const whole = document.body?.innerText || '';
  const main = [...document.querySelectorAll('main, article, [role=main]')].slice(0, 50).sort((a, b) => size(b) - size(a))[0];
  const text = main && size(main) > whole.length * .4 ? main.innerText : whole;
  return { title: document.title, text: text.slice(0, ${MAX_TEXT * 2}) };
})()`;

async function read(tab) {
  const wc = tab.view.webContents;
  const url = tab.url;
  const page = await wc.executeJavaScriptInIsolatedWorld(PRELOAD_WORLD, [{ code: GRAB }]).catch(() => null);
  const text = String(page?.text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  // Selama halaman dibaca, tabnya bisa berganti alamat atau fiturnya dimatikan.
  if (text.length < MIN_TEXT || tab.url !== url || tab.readWiped !== wiped || !enabled() || !history.enabled() || !wanted(url)) return;
  try { save({ url, title: String(page.title || url).slice(0, 300), text, favicon: tab.favicon }); } catch (e) { console.warn('[recall]', e.message); }
}

// Hanya halaman yang sedang dilihat: tab aktif di jendela yang tampil dan tidak terkunci.
function tick(windows) {
  if (!enabled() || !history.enabled()) return;
  for (const tabs of windows) {
    if (tabs.win.isDestroyed() || tabs.privateWindow || tabs.locked || !tabs.win.isVisible() || tabs.win.isMinimized()) continue;
    const strip = tabs.activeStrip;
    for (const tab of [strip, strip?.pane2]) {
      if (!tab || tab.private || tab.internal || tab.reader || tab.loading || tab.slept || tab.view.webContents.isDestroyed()) continue;
      const url = tab.view.webContents.getURL();
      if (tab.readUrl !== url) { tab.readUrl = url; tab.readTicks = 0; tab.readWiped = wiped; removed.delete(highlights.keyOf(url)); }
      tab.readTicks++;
      if (READ_AT.includes(tab.readTicks) && tab.readWiped === wiped && !removed.has(highlights.keyOf(url)) && tab.url === url && wanted(url)) read(tab);
    }
  }
}

// Dinyalakan, dimatikan, atau saat Cell dibuka. Dimatikan: yang sudah tersimpan ikut dihapus.
function sync(windows) {
  if (!enabled()) { clearInterval(timer); timer = null; clear(); return; }
  timer ??= setInterval(() => tick(windows()), TICK);
}

module.exports = { events, enabled, sync, search, state, save, remove, removeSite, clear, skip, close, timeIn, wanted };
