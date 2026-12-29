// Shortcut yang bisa diubah sendiri (Pengaturan → Shortcut). Menu, command palette, dan semua teks yang menyebut
// shortcut mengambil kombinasinya dari sini.
const { EventEmitter } = require('events');
const settings = require('./settings');

const MAC = process.platform === 'darwin';
const events = new EventEmitter(); // 'changed'

// [id, nama, kombinasi bawaan (null = belum ada)]
const GROUPS = [
  { name: 'Tab & Jendela', items: [
    ['newTab', 'Tab Baru', 'CmdOrCtrl+T'],
    ['newWindow', 'Jendela Baru', 'CmdOrCtrl+N'],
    ['private', 'Jendela Privat Baru', 'Shift+CmdOrCtrl+N'],
    ['lockNow', 'Kunci Jendela Privat Sekarang', 'CmdOrCtrl+;'],
    ['reopen', 'Buka Kembali Tab', 'Shift+CmdOrCtrl+T'],
    ['duplicate', 'Gandakan Tab', null],
    ['close', 'Tutup Tab', 'CmdOrCtrl+W'],
    ['focus', 'Mode Fokus', 'Shift+CmdOrCtrl+F'],
  ] },
  { name: 'Halaman', items: [
    ['address', 'Fokus ke Address Bar', 'CmdOrCtrl+L'],
    ['pasteGo', 'Tempel & Buka', null],
    ['palette', 'Command Palette…', 'CmdOrCtrl+K'],
    ['back', 'Kembali', 'CmdOrCtrl+['],
    ['forward', 'Maju', 'CmdOrCtrl+]'],
    ['reload', 'Muat Ulang', 'CmdOrCtrl+R'],
    ['hardReload', 'Muat Ulang Tanpa Cache', 'Shift+CmdOrCtrl+R'],
    ['find', 'Cari di Halaman…', 'CmdOrCtrl+F'],
    ['findAll', 'Cari di Semua Tab…', 'Alt+CmdOrCtrl+F'],
    ['findNext', 'Cari Berikutnya', 'CmdOrCtrl+G'],
    ['findPrev', 'Cari Sebelumnya', 'Shift+CmdOrCtrl+G'],
    ['copyLink', 'Salin Tautan Bersih', 'Shift+CmdOrCtrl+C'],
    ['reader', 'Mode Baca', 'Alt+CmdOrCtrl+R'],
    ['poles', 'Poles Situs Ini…', 'Alt+CmdOrCtrl+L'],
    ['pip', 'Picture-in-Picture', 'Alt+CmdOrCtrl+P'],
    ['savePage', 'Simpan Halaman untuk Offline', null],
    ['print', 'Cetak…', 'CmdOrCtrl+P'],
    ['devtools', 'Developer Tools', 'Alt+CmdOrCtrl+I'],
  ] },
  { name: 'Screenshot & alat', items: [
    ['shot', 'Screenshot Bagian Terlihat', 'Shift+CmdOrCtrl+S'],
    ['shotArea', 'Screenshot Area…', 'Alt+CmdOrCtrl+S'],
    ['shotFull', 'Screenshot Seluruh Halaman', 'Alt+Shift+CmdOrCtrl+S'],
    ...(MAC ? [['ocr', 'Salin Teks dari Area…', null]] : []),
    ['color', 'Ambil Warna…', null],
  ] },
  { name: 'Markah & riwayat', items: [
    ['bookmark', 'Simpan ke Markah', 'CmdOrCtrl+D'],
    ['readLater', 'Simpan ke Daftar Baca', 'Shift+CmdOrCtrl+D'],
    ['bookmarks', 'Markah', 'Alt+CmdOrCtrl+B'],
    ['bar', 'Bilah Markah', 'Shift+CmdOrCtrl+B'],
    ['history', 'Riwayat', 'CmdOrCtrl+Y'],
    ['downloads', 'Download', 'Shift+CmdOrCtrl+J'],
    ['settings', 'Pengaturan…', 'CmdOrCtrl+,'],
  ] },
];
const DEFAULTS = Object.fromEntries(GROUPS.flatMap((g) => g.items.map(([id, , keys]) => [id, keys])));
const NAMES = Object.fromEntries(GROUPS.flatMap((g) => g.items.map(([id, name]) => [id, name])));

// Dipakai sistem atau tidak bisa diubah: tidak boleh diambil fungsi lain.
const FIXED = new Set([
  ...['Z', 'X', 'C', 'V', 'A', 'Q', '=', '-', 'Plus', ...'0123456789'].map((k) => `CmdOrCtrl+${k}`),
  'Shift+CmdOrCtrl+Z', 'Shift+CmdOrCtrl+V', 'Alt+Shift+CmdOrCtrl+V', 'Shift+CmdOrCtrl+=',
  ...(MAC
    ? ['CmdOrCtrl+H', 'Alt+CmdOrCtrl+H', 'CmdOrCtrl+M', 'CmdOrCtrl+`', 'Shift+CmdOrCtrl+3', 'Shift+CmdOrCtrl+4', 'Shift+CmdOrCtrl+5', 'Shift+CmdOrCtrl+Q', 'Alt+CmdOrCtrl+D', 'Ctrl+CmdOrCtrl+F', 'Ctrl+CmdOrCtrl+Q']
    : ['F11', 'Alt+F4']),
]);

const MODS = ['Ctrl', 'Alt', 'Shift', 'CmdOrCtrl'];
const KEY = /^([A-Z0-9]|F([1-9]|1[0-2])|[,./;'[\]\\=`-])$/;

// Bentuk baku ("Alt+Shift+CmdOrCtrl+S"), atau null kalau bukan shortcut yang boleh dipakai.
// Harus memakai ⌘ (Ctrl di Windows), kecuali tombol F1–F12: huruf biasa dan ⌥+huruf dipakai untuk mengetik.
function normalize(value) {
  const parts = String(value || '').split('+');
  const key = parts.pop();
  const mods = MODS.filter((m) => parts.includes(m));
  if (!KEY.test(key) || mods.length !== parts.length) return null;
  if (!mods.includes('CmdOrCtrl') && !/^F\d/.test(key)) return null;
  if (!MAC && mods.includes('Ctrl')) return null; // sama dengan CmdOrCtrl
  return [...mods, key].join('+');
}

// { id: kombinasi | null }: hanya yang diubah.
const saved = () => {
  const own = settings.get('shortcuts');
  return own && typeof own === 'object' ? own : {};
};
function get(id) {
  const own = saved();
  if (Object.hasOwn(own, id)) return own[id] === null ? null : normalize(own[id]) || DEFAULTS[id];
  return DEFAULTS[id] ?? null;
}

const SYMBOL = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', CmdOrCtrl: '⌘' };
const symbols = (keys) => (keys ? keys.split('+').map((p) => SYMBOL[p] || p).join('') : '');

// Mengembalikan nama fungsi yang sudah memakai kombinasi ini, true kalau dipakai sistem, atau null.
function takenBy(keys, exceptId) {
  if (FIXED.has(keys)) return true;
  const id = Object.keys(DEFAULTS).find((x) => x !== exceptId && get(x) === keys);
  return id ? NAMES[id] : null;
}

function store(next) {
  settings.set('shortcuts', next);
  events.emit('changed');
}

// keys: kombinasi baru, null = tanpa shortcut, undefined = kembali ke bawaan. Bentrok → { error, name }.
function set(id, keys) {
  if (!Object.hasOwn(DEFAULTS, id)) return { error: 'invalid' };
  const next = { ...saved() };
  const value = keys === undefined ? DEFAULTS[id] : keys === null ? null : normalize(keys);
  if (keys && !value) return { error: 'invalid' };
  const taken = value && takenBy(value, id);
  if (taken) return taken === true ? { error: 'system' } : { error: 'taken', name: taken };
  if (value === DEFAULTS[id]) delete next[id]; else next[id] = value;
  store(next);
  return {};
}
const reset = () => store({});

// Teks Cell yang menyebut shortcut bawaan ("Muat ulang (⌘R)") mengikuti kombinasi yang sekarang.
// none: pengganti untuk shortcut yang dikosongkan.
function rewrite(text, none) {
  if (typeof text !== 'string' || !/[⌃⌥⇧⌘]/.test(text) || !Object.keys(saved()).length) return text;
  const now = new Map(Object.keys(DEFAULTS).filter((id) => DEFAULTS[id]).map((id) => [symbols(DEFAULTS[id]), get(id)]));
  return text.replace(/[⌃⌥⇧⌘]+[^⌃⌥⇧⌘\s]/g, (m) => (now.has(m) ? symbols(now.get(m)) || none : m));
}
const defaultSymbols = () => Object.values(DEFAULTS).filter(Boolean).map(symbols);

const snapshot = (t) => GROUPS.map((g) => ({
  name: t(g.name),
  items: g.items.map(([id, name]) => ({ id, name: t(name).replace(/…$/, ''), keys: symbols(get(id)), changed: get(id) !== DEFAULTS[id], hasDefault: !!DEFAULTS[id] })),
}));

module.exports = { events, get, set, reset, normalize, symbols, rewrite, defaultSymbols, snapshot, has: (id) => Object.hasOwn(DEFAULTS, id) };
