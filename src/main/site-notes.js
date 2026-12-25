// Catatan per situs (opsional, Pengaturan → Tab & Jendela → Tab): satu catatan untuk setiap situs,
// muncul lagi lewat ikon di kolom alamat. Disimpan di site-notes.json, hanya di perangkat ini.
const { EventEmitter } = require('events');
const settings = require('./settings');

const events = new EventEmitter(); // 'changed'
let notes = null; // { host: { text, updatedAt } }
let saveTimer = null;

const enabled = () => settings.get('siteNotes') === true;
const load = () => (notes ??= settings.read('site-notes.json') || {});

// Kunci situs: nama host tanpa "www.", hanya untuk http/https.
function siteOf(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    return u.hostname.replace(/^www\./, '').toLowerCase() || null;
  } catch { return null; }
}

function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => settings.write('site-notes.json', load()), 300);
  events.emit('changed');
}

const get = (site) => (site && load()[site]?.text) || '';
const has = (site) => !!get(site);

// Simpan (teks kosong = hapus catatan situs itu).
function set(site, text) {
  if (!site) return;
  text = String(text ?? '').slice(0, 20000);
  const all = load();
  if (!text.trim()) { if (!all[site]) return; delete all[site]; }
  else if (all[site]?.text === text) return;
  else all[site] = { text, updatedAt: Date.now() };
  changed();
}

const list = () => Object.entries(load()).map(([site, n]) => ({ site, text: n.text, updatedAt: n.updatedAt })).sort((a, b) => b.updatedAt - a.updatedAt);
function flush() { if (notes) { clearTimeout(saveTimer); settings.write('site-notes.json', notes); } }

// Isi catatan dari file backup: hanya bentuk yang dikenal.
function fromBackup(data) {
  return Object.fromEntries(Object.entries(data)
    .filter(([site, n]) => site && typeof n?.text === 'string' && n.text.trim())
    .map(([site, n]) => [site, { text: n.text.slice(0, 20000), updatedAt: Number(n.updatedAt) || Date.now() }]));
}

module.exports = { fromBackup, events, enabled, siteOf, get, has, set, list, flush };
