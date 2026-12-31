// Kata sandi tersimpan (opsional, Pengaturan → Kata Sandi). Nama akun & kata sandi dienkripsi dengan safeStorage:
// kuncinya di Keychain macOS (Windows: DPAPI), file passwords.json hanya berisi nama situs dan data terenkripsi.
// Tidak ikut backup. Tanpa enkripsi, tidak ada yang disimpan.
const { app, safeStorage, systemPreferences, clipboard } = require('electron');
const { EventEmitter } = require('events');
const crypto = require('crypto');
const settings = require('./settings');
const httpsOnly = require('./https-only');
const { siteOf } = require('./site-data');
const { t } = require('./i18n');

const events = new EventEmitter(); // 'changed'
const enabled = () => settings.get('passwords') === true;

let db = null; // { items: [{ id, host, data, created, updated, used }], never: [host] }
function load() {
  if (db) return db;
  const saved = settings.read('passwords.json') || {};
  db = {
    items: (Array.isArray(saved.items) ? saved.items : []).filter((i) => i && typeof i.id === 'string' && typeof i.host === 'string' && typeof i.data === 'string'),
    never: (Array.isArray(saved.never) ? saved.never : []).filter((h) => typeof h === 'string'),
  };
  return db;
}
function changed() {
  settings.write('passwords.json', { v: 1, ...load() });
  events.emit('changed');
}

// ---- Situs ----
// Hanya https, atau http di jaringan lokal (router, NAS, localhost). null = halaman ini tidak dilayani.
function placeOf(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!u.hostname || !/^https?:$/.test(u.protocol)) return null;
  const local = httpsOnly.isLocal(u.hostname);
  if (u.protocol === 'http:' && !local) return null;
  return local ? { host: u.host, site: null } : { host: u.hostname, site: siteOf(url) };
}
const sites = new Map(); // host → domain (dihitung sekali)
function siteOfHost(host) {
  if (!sites.has(host)) sites.set(host, httpsOnly.isLocal(host.replace(/:\d+$/, '')) ? null : siteOf(`https://${host}/`));
  return sites.get(host);
}
function sameSite(a, b) {
  const [x, y] = [placeOf(a), placeOf(b)];
  return !!x && !!y && (x.host === y.host || (!!x.site && x.site === y.site));
}

// Akun untuk alamat ini: situs yang sama persis dulu, lalu subdomain lain dari domain yang sama.
// Alamat lokal harus sama persis (termasuk port).
function itemsFor(url) {
  const p = placeOf(url);
  if (!p) return [];
  return load().items.filter((i) => i.host === p.host || (p.site && siteOfHost(i.host) === p.site))
    .sort((a, b) => (b.host === p.host) - (a.host === p.host) || (b.used || 0) - (a.used || 0));
}

const isNever = (host) => load().never.includes(host);
function setNever(host, on) {
  const rest = load().never.filter((h) => h !== host);
  load().never = on ? [...rest, host] : rest;
  changed();
}

// ---- Enkripsi ----
const names = new Map(); // id → nama akun (hanya di memori)
const LOCKED = 'Enkripsi tidak tersedia. Kata sandi tidak disimpan. Izinkan Cell memakai Keychain, lalu coba lagi.';

async function seal(user, password) {
  if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text') throw new Error(LOCKED); // tanpa brankas kunci
  if (!(await safeStorage.isAsyncEncryptionAvailable())) throw new Error(LOCKED);
  return (await safeStorage.encryptStringAsync(JSON.stringify({ u: user, p: password }))).toString('base64');
}
async function open(item) {
  const { result } = await safeStorage.decryptStringAsync(Buffer.from(item.data, 'base64'));
  const { u, p } = JSON.parse(result);
  names.set(item.id, u);
  return { user: u, password: p };
}
async function secret(id) {
  const item = load().items.find((i) => i.id === id);
  if (!item) return null;
  try { return { host: item.host, ...(await open(item)) }; } catch { throw new Error('Kata sandi ini tidak bisa dibuka. Izinkan Cell memakai Keychain, lalu coba lagi.'); }
}

// Tanpa kata sandinya. user null = tidak bisa dibuka.
async function describe(items) {
  return Promise.all(items.map(async (i) => {
    if (!names.has(i.id)) await open(i).catch(() => {});
    return { id: i.id, host: i.host, user: names.has(i.id) ? names.get(i.id) : null };
  }));
}
const accountsFor = (url) => describe(itemsFor(url));
const list = async () => (await describe(load().items)).sort((a, b) => a.host.localeCompare(b.host) || String(a.user).localeCompare(String(b.user)));

// Isian login dibandingkan dengan yang tersimpan: { same, id } sudah ada, { id, user } perlu diperbarui, {} akun baru.
async function match({ url, user, password, old }) {
  const all = [];
  for (const i of itemsFor(url)) { const s = await open(i).catch(() => null); if (s) all.push({ id: i.id, ...s }); }
  const name = cleanUser(user);
  const mine = name ? all.find((a) => a.user === name) : all.find((a) => a.password === password) || (old && all.find((a) => a.password === old));
  if (!mine) return {};
  return mine.password === password ? { same: true, id: mine.id } : { id: mine.id, user: mine.user };
}

// ---- Mengubah ----
const cleanUser = (s) => String(s ?? '').trim().slice(0, 300);
function hostFrom(input) {
  const s = String(input || '').trim();
  const p = placeOf(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  return p && (p.site === null || p.host.includes('.')) ? p.host : null;
}

// Simpan akun baru, atau ganti kata sandi akun yang sama (situs + nama akun).
async function put({ id = null, host, user, password }) {
  password = String(password ?? '');
  if (!host) throw new Error('Alamat situs tidak dikenali');
  if (!password || password.length > 2000) throw new Error('Kata sandi kosong');
  user = cleanUser(user);
  await describe(load().items.filter((i) => i.host === host));
  const data = await seal(user, password);
  const now = Date.now();
  const twin = load().items.find((i) => i.host === host && names.get(i.id) === user);
  const item = (id && load().items.find((i) => i.id === id)) || twin;
  if (item) {
    if (twin && twin !== item) load().items.splice(load().items.indexOf(twin), 1);
    Object.assign(item, { host, data, updated: now });
    names.set(item.id, user);
  } else {
    const created = { id: crypto.randomUUID(), host, data, created: now, updated: now, used: 0 };
    load().items.push(created);
    names.set(created.id, user);
  }
  changed();
}

function remove(id) {
  load().items = load().items.filter((i) => i.id !== id);
  names.delete(id);
  changed();
}
function removeAll() {
  load().items = [];
  names.clear();
  changed();
}
function touch(id) {
  const item = load().items.find((i) => i.id === id);
  if (item) { item.used = Date.now(); settings.write('passwords.json', { v: 1, ...load() }); }
}

// ---- Kata sandi acak: 20 huruf/angka/simbol tanpa yang mirip (0/O, 1/l/I) ----
function generate() {
  const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '-_!@#*'];
  const pick = (s) => s[crypto.randomInt(s.length)];
  const chars = [...sets.map(pick), ...Array.from({ length: 16 }, () => pick(sets[0] + sets[1] + sets[2]))];
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}

// ---- Touch ID / kata sandi Mac sebelum melihat, menyalin, mengekspor (berlaku 1 menit) ----
let trustedUntil = 0;
async function authorize(reason) {
  if (process.platform !== 'darwin' || Date.now() < trustedUntil) return true;
  try { await systemPreferences.promptTouchID(reason); } catch { return false; }
  trustedUntil = Date.now() + 60_000;
  return true;
}

// Disalin, lalu dihapus dari papan klip setelah 1 menit (atau saat Cell ditutup) kalau isinya belum berganti.
let copied = null;
let copyTimer = null;
async function forgetClipboard() {
  clearTimeout(copyTimer);
  const mine = copied;
  copied = null;
  if (mine === null) return;
  try { if (await clipboard.readText() === mine) await clipboard.clear(); } catch { /* papan klip sedang dipakai aplikasi lain */ }
}
function copy(text) {
  clipboard.writeText(text);
  copied = text;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(forgetClipboard, 60_000);
}
// Papan klip dibaca secara asinkron: Cell menunggu sebentar sebelum benar-benar keluar.
app.on('will-quit', (e) => {
  if (copied === null) return;
  e.preventDefault();
  Promise.race([forgetClipboard(), new Promise((r) => setTimeout(r, 1000))]).then(() => app.quit());
});

// ---- CSV (Chrome, Safari, Firefox, Edge) ----
async function importCsv(text) {
  const { headers, rows } = require('./macros').parseCsv(text);
  const col = (re) => headers.find((h) => re.test(h));
  const [url, user, pass] = [col(/^(url|website|web site|login_uri)$/i), col(/^(username|user|login|login_username)$/i), col(/^(password|login_password)$/i)];
  if (!url || !pass) throw new Error('File ini bukan ekspor kata sandi (kolom URL dan Password tidak ada)');
  await describe(load().items);
  const seen = new Set(load().items.map((i) => `${i.host}\n${names.get(i.id)}`));
  const result = { added: 0, skipped: 0 };
  const now = Date.now();
  const fresh = [];
  for (const r of rows.slice(0, 10000)) {
    const place = placeOf(String(r[url]).trim());
    const name = cleanUser(user ? r[user] : '');
    const key = `${place?.host}\n${name}`;
    // Akun yang sudah ada tidak ditimpa: kata sandi di Cell bisa jadi lebih baru.
    if (!place || !r[pass] || seen.has(key)) { result.skipped++; continue; }
    seen.add(key);
    const item = { id: crypto.randomUUID(), host: place.host, data: await seal(name, r[pass]), created: now, updated: now, used: 0 };
    names.set(item.id, name);
    fresh.push(item);
    result.added++;
  }
  if (fresh.length) { load().items.push(...fresh); changed(); }
  return result;
}
// skipped: diisi situs yang akunnya tidak bisa dibuka (misalnya kunci di Keychain berganti); yang lain tetap diekspor.
async function exportCsv(skipped = []) {
  const rows = [];
  let last = null;
  for (const i of load().items) {
    let s;
    try { s = await secret(i.id); } catch (e) { last = e; skipped.push(i.host); continue; }
    const local = siteOfHost(i.host) === null;
    rows.push({ name: i.host, url: `${local ? 'http' : 'https'}://${i.host}/`, username: s.user, password: s.password });
  }
  if (last && !rows.length) throw last;
  return require('./macros').toCsv(['name', 'url', 'username', 'password'], rows);
}

const count = () => load().items.length;
const hostOf = (id) => load().items.find((i) => i.id === id)?.host || null;
const available = () => seal('', 'tes'); // gagal = Keychain tidak bisa dipakai
const never = () => [...load().never].sort();

module.exports = {
  events, enabled, available, placeOf, sameSite, match, hostOf, itemsFor, accountsFor, isNever, setNever, never, secret, list, count, hostFrom, put, remove, removeAll, touch,
  generate, authorize, copy, importCsv, exportCsv,
  reason: () => t('melihat kata sandi yang tersimpan'),
};
