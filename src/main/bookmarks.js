// Markah (bookmark): halaman yang disimpan pengguna, disimpan di bookmarks.json.
const { EventEmitter } = require('events');
const settings = require('./settings');

const events = new EventEmitter(); // 'changed'
let items = null; // terbaru di depan
let saveTimer = null;

function load() {
  items ??= settings.read('bookmarks.json') || [];
  return items;
}

function changed() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => settings.write('bookmarks.json', load()), 300);
  events.emit('changed');
}

const bookmarkable = (url) => /^https?:\/\//i.test(url || '');
const find = (url) => load().find((b) => b.url === url);
const has = (url) => !!find(url);

function add(url, title, favicon) {
  if (!bookmarkable(url) || has(url)) return;
  load().unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url, title: title || url, favicon: favicon || null, addedAt: Date.now() });
  changed();
}

function removeUrl(url) {
  items = load().filter((b) => b.url !== url);
  changed();
}

function remove(id) {
  items = load().filter((b) => b.id !== id);
  changed();
}

// Tambah kalau belum ada, hapus kalau sudah. Mengembalikan status baru.
function toggle(url, title, favicon) {
  if (has(url)) { removeUrl(url); return false; }
  add(url, title, favicon);
  return has(url);
}

function update(id, patch) {
  const b = load().find((x) => x.id === id);
  if (!b) return;
  if (typeof patch.title === 'string' && patch.title.trim()) b.title = patch.title.trim();
  if (typeof patch.url === 'string' && bookmarkable(patch.url.trim())) b.url = patch.url.trim();
  changed();
}

// Ikon situs diperbarui saat halaman yang dimarkah dibuka lagi.
function touch(url, favicon) {
  const b = find(url);
  if (b && favicon && b.favicon !== favicon) { b.favicon = favicon; changed(); }
}

function search(query = '') {
  const q = String(query).trim().toLowerCase();
  if (!q) return load();
  return load().filter((b) => b.url.toLowerCase().includes(q) || b.title.toLowerCase().includes(q));
}

module.exports = { events, has, add, remove, toggle, update, touch, search, bookmarkable };
