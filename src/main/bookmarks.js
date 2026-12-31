// Markah (bookmark): halaman yang disimpan pengguna, disimpan di bookmarks.json.
// Folder disimpan di daftar yang sama: { id, type: 'folder', title, folderId }. Markah & folder punya folderId
// (folder induknya; null = paling luar), jadi folder bisa bertingkat. Data lama tanpa folder tetap terbaca.
const { EventEmitter } = require('events');
const settings = require('./settings');

const events = new EventEmitter(); // 'changed', 'undo' (ada/tidaknya yang bisa diurungkan berubah)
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
const isFolder = (x) => x.type === 'folder';
const marks = () => load().filter((x) => !isFolder(x));
const find = (url) => marks().find((b) => b.url === url);
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const has = (url) => !!find(url);

function add(url, title, favicon) {
  if (!bookmarkable(url) || has(url)) return;
  load().unshift({ id: newId(), url, title: title || url, favicon: favicon || null, addedAt: Date.now(), folderId: null });
  changed();
}

// Yang baru dihapus, untuk diurungkan: [[{ item, at }], …]. Hanya di memori.
const undoStack = [];
const UNDO_MAX = 20;
const canUndo = () => undoStack.length > 0;

function drop(test) {
  const gone = load().map((item, at) => ({ item, at })).filter((x) => test(x.item));
  if (!gone.length) return;
  undoStack.push(gone);
  if (undoStack.length > UNDO_MAX) undoStack.shift();
  const ids = new Set(gone.map((x) => x.item));
  items = load().filter((x) => !ids.has(x));
  changed();
  events.emit('undo');
}

// Kembalikan penghapusan terakhir ke tempat semula. Halaman yang sudah dimarkah lagi dilewati.
function undo() {
  const back = undoStack.pop();
  if (!back) return 0;
  const all = load();
  const list = back.filter(({ item }) => isFolder(item) || !has(item.url));
  for (const { item, at } of list) all.splice(Math.min(at, all.length), 0, item);
  // Folder induknya sudah tidak ada: ke paling luar.
  for (const { item } of list) if (item.folderId && !all.some((x) => x.id === item.folderId)) item.folderId = null;
  changed();
  events.emit('undo');
  return list.length;
}

const removeUrl = (url) => drop((b) => b.url === url);

// Hapus markah, atau folder beserta seluruh isinya (termasuk subfolder).
function remove(id) {
  const gone = new Set([id, ...descendants(id)]);
  drop((b) => gone.has(b.id));
}

// Tambah kalau belum ada, hapus kalau sudah. Mengembalikan status baru.
function toggle(url, title, favicon) {
  if (has(url)) { removeUrl(url); return false; }
  add(url, title, favicon);
  return has(url);
}

// Mengembalikan null, atau alasan alamatnya ditolak: 'bad' (bukan http/https) | 'taken' (sudah dimarkah).
function update(id, patch) {
  const b = load().find((x) => x.id === id);
  if (!b) return null;
  if (!isFolder(b) && typeof patch.url === 'string') {
    let url = patch.url.trim();
    if (url && !/^[a-z][a-z\d+.-]*:(?!\d)/i.test(url)) url = `https://${url}`;
    try { if (!bookmarkable(url) || /\s/.test(url) || !new URL(url).hostname) return 'bad'; } catch { return 'bad'; }
    if (url !== b.url) {
      if (has(url)) return 'taken';
      try { if (new URL(url).host !== new URL(b.url).host) b.favicon = null; } catch { /* alamat lama rusak */ }
      b.url = url;
    }
  }
  if (typeof patch.title === 'string' && patch.title.trim()) b.title = patch.title.trim().slice(0, 200);
  changed();
  return null;
}

// ---- Folder ----
const folders = () => load().filter(isFolder);
// Semua id di bawah folder ini (subfolder & markah, bertingkat).
function descendants(id) {
  const out = [];
  for (const x of load()) if (x.folderId === id) out.push(x.id, ...(isFolder(x) ? descendants(x.id) : []));
  return out;
}
// Jalur folder dari paling luar: [{ id, title }, ...]
function path(id) {
  const out = [];
  for (let f = folders().find((x) => x.id === id); f; f = folders().find((x) => x.id === f.folderId)) {
    out.unshift({ id: f.id, title: f.title });
    if (out.length > 50) break; // jaga-jaga data rusak
  }
  return out;
}
function addFolder(title, parentId = null) {
  const parent = parentId && folders().some((f) => f.id === parentId) ? parentId : null;
  const f = { id: newId(), type: 'folder', title: String(title || '').trim().slice(0, 100) || 'Folder', addedAt: Date.now(), folderId: parent };
  load().unshift(f);
  changed();
  return f;
}
// Pindahkan markah atau folder ke folder lain (null = paling luar).
// Folder tidak bisa dimasukkan ke dirinya sendiri atau ke subfoldernya.
function move(id, folderId) {
  const x = load().find((b) => b.id === id);
  if (!x) return;
  const target = folderId && folders().some((f) => f.id === folderId) ? folderId : null;
  if (isFolder(x) && target && (target === id || descendants(id).includes(target))) return;
  x.folderId = target;
  changed();
}
// Isi satu tingkat: subfolder dulu, lalu markah.
function list(folderId = null) {
  const here = (x) => (x.folderId || null) === (folderId || null);
  return [...folders().filter(here), ...marks().filter(here)];
}
// Untuk bilah markah: isi paling luar sesuai urutan simpanan (bisa diatur dengan diseret di bilah).
// Daftar disimpan terbaru-di-depan, bilah menampilkan dari yang paling lama → dibalik.
const barItems = () => load().filter((x) => !x.folderId).slice().reverse();

// Impor pohon markah (dari browser lain / file HTML) ke folder baru `rootTitle` di paling luar.
// tree: [{ title, url } | { title, children }]. Alamat yang sudah dimarkah dilewati. Mengembalikan jumlah markah baru.
function importTree(tree, rootTitle) {
  const all = load();
  const known = new Set(marks().map((b) => b.url));
  let count = 0;
  const now = Date.now();
  // unshift sesuai urutan asli: daftar disimpan terbaru-di-depan, tampilan dibalik → urutan asli terjaga.
  const addFolderRaw = (title, parent) => {
    const f = { id: newId(), type: 'folder', title: String(title || 'Folder').slice(0, 100), addedAt: now, folderId: parent };
    all.unshift(f);
    return f;
  };
  const walk = (nodes, parent) => {
    for (const n of nodes) {
      if (n.children) {
        const f = addFolderRaw(n.title, parent);
        walk(n.children, f.id);
        // folder yang ternyata kosong (semua isinya sudah ada) dibuang
        if (!all.some((x) => x.folderId === f.id)) all.splice(all.indexOf(f), 1);
      } else if (bookmarkable(n.url) && !known.has(n.url)) {
        known.add(n.url);
        all.unshift({ id: newId(), url: n.url, title: String(n.title || n.url).slice(0, 300), favicon: null, addedAt: now, folderId: parent });
        count++;
      }
    }
  };
  const root = addFolderRaw(rootTitle, null);
  walk(tree, root.id);
  if (!count) all.splice(all.indexOf(root), 1);
  changed();
  return count;
}

// Tulis ke disk sekarang (sebelum backup).
function flush() {
  clearTimeout(saveTimer);
  settings.write('bookmarks.json', load());
}

// Isi folder sesuai urutan simpanan (bercampur folder & markah), seperti bilah markah.
const contents = (folderId) => load().filter((x) => (x.folderId || null) === (folderId || null)).slice().reverse();

// Seret di bilah markah: taruh `id` sebelum/sesudah `targetId` (urutan tampilan bilah), di tingkat yang sama.
function place(id, targetId, side) {
  const all = load();
  const item = all.find((x) => x.id === id);
  const target = all.find((x) => x.id === targetId);
  if (!item || !target || item === target) return;
  all.splice(all.indexOf(item), 1);
  // Tampilan = urutan terbalik: "sebelum" di bilah berarti "sesudah" di daftar.
  const i = all.indexOf(target);
  all.splice(side === 'before' ? i + 1 : i, 0, item);
  item.folderId = target.folderId || null;
  changed();
}

// Ikon situs diperbarui saat halaman yang dimarkah dibuka lagi.
function touch(url, favicon) {
  const b = find(url);
  if (b && favicon && b.favicon !== favicon) { b.favicon = favicon; changed(); }
}

// Cari markah di semua folder (folder sendiri tidak ikut). Tanpa kata kunci: semua markah.
function search(query = '') {
  const q = String(query).trim().toLowerCase();
  if (!q) return marks();
  return marks().filter((b) => b.url.toLowerCase().includes(q) || b.title.toLowerCase().includes(q));
}
const folderTitle = (id) => path(id).map((f) => f.title).join(' › ') || null;

module.exports = { events, has, add, remove, undo, canUndo, toggle, update, touch, search, bookmarkable, folders, addFolder, move, list, barItems, folderTitle, path, descendants, place, contents, importTree, flush };
