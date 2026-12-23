// Daftar Baca (opsional, Pengaturan → Umum / panel ⚙︎ tab baru): halaman yang disimpan untuk dibaca nanti,
// terpisah dari markah. Disimpan di reading-list.json, hanya di Mac ini.
const { EventEmitter } = require('events');
const settings = require('./settings');

const events = new EventEmitter(); // 'changed'
let items = null; // terbaru di depan
let saveTimer = null;

const enabled = () => settings.get('readingList') === true;
const load = () => (items ??= settings.read('reading-list.json') || []);
function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => settings.write('reading-list.json', load()), 300);
  events.emit('changed');
}
const savable = (url) => /^https?:\/\//i.test(url || '');

// Tambah (atau naikkan ke atas & tandai belum dibaca kalau sudah ada). Mengembalikan true kalau tersimpan.
function add(url, title, favicon) {
  if (!savable(url)) return false;
  const list = load();
  const i = list.findIndex((x) => x.url === url);
  const old = i >= 0 ? list.splice(i, 1)[0] : null;
  list.unshift({ id: old?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url, title: title || old?.title || url, favicon: favicon || old?.favicon || null, addedAt: Date.now(), read: false });
  changed();
  return true;
}
function setRead(id, read) { const x = load().find((r) => r.id === id); if (x) { x.read = !!read; changed(); } }
function remove(id) { items = load().filter((r) => r.id !== id); changed(); }
const has = (url) => load().some((r) => r.url === url && !r.read);
const list = () => load();
function flush() { clearTimeout(saveTimer); settings.write('reading-list.json', load()); }

module.exports = { events, enabled, add, setRead, remove, has, list, flush, savable };
