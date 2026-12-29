// Bahasa antarmuka: Indonesia atau English. Teks Indonesia di kode dipakai sebagai kunci;
// en.json menerjemahkannya ke English, id.json mengganti istilah Inggris (Download → Unduhan, dst.).
const { app, ipcMain } = require('electron');
const { EventEmitter } = require('events');
const settings = require('./settings');
const shortcuts = require('./shortcuts');
const en = require('../locales/en.json');
const id = require('../locales/id.json'); // istilah yang di kode masih berbahasa Inggris

const LANGUAGES = { id: 'Indonesia', en: 'English' };
const events = new EventEmitter(); // 'changed'

function lang() {
  const chosen = settings.get('language');
  if (LANGUAGES[chosen]) return chosen;
  return String(app.getLocale() || '').toLowerCase().startsWith('id') ? 'id' : 'en';
}

const dict = () => (lang() === 'en' ? en : id);
const rewrite = (text) => shortcuts.rewrite(text, dict()['tanpa shortcut'] ?? 'tanpa shortcut'); // shortcut yang diubah pengguna

// Kamus untuk halaman Cell: teks yang menyebut shortcut disesuaikan dengan kombinasi yang berlaku.
function pageDict() {
  const d = dict();
  const own = settings.get('shortcuts');
  if (!own || !Object.keys(own).length) return d;
  const out = { ...d };
  for (const text of [...Object.keys(en).filter((k) => /[⌃⌥⇧⌘]/.test(k)), ...shortcuts.defaultSymbols()]) out[text] = rewrite(d[text] ?? text);
  return out;
}

// t('Pemblokir {level} aktif', { level: 'Medium' })
function t(text, vars) {
  let s = dict()[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return keys(rewrite(s));
}

// Simbol shortcut macOS → teks Windows/Linux: ⌘K → Ctrl+K, ⌥⇧⌘S → Ctrl+Alt+Shift+S.
// ⌃ + angka (workspace) → Alt+angka, karena Ctrl+angka di Windows dipakai untuk pindah tab.
const MOD = { '⌘': 'Ctrl', '⌃': 'Ctrl', '⌥': 'Alt', '⇧': 'Shift' };
const ORDER = ['Ctrl', 'Alt', 'Shift'];
function keysForPlatform(text, mac) {
  if (mac || typeof text !== 'string' || !/[⌃⌥⇧⌘]/.test(text)) return text;
  return text.replace(/[⌃⌥⇧⌘]+/g, (m, at, s) => {
    const next = s[at + m.length] || '';
    const mods = m === '⌃' && /\d/.test(next) ? ['Alt'] : [...new Set([...m].map((c) => MOD[c]))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    return mods.join('+') + (next && !/[\s+]/.test(next) ? '+' : '');
  });
}

function setLanguage(code) {
  if (!LANGUAGES[code] || code === lang()) return;
  settings.set('language', code);
  events.emit('changed', code);
}

// Preload (sandbox) mengambil kamus secara sinkron saat halaman dimuat.
ipcMain.on('i18n:get', (e) => { e.returnValue = { lang: lang(), dict: pageDict() }; });

const keys = (text) => keysForPlatform(text, process.platform === 'darwin');

module.exports = { t, keys, lang, setLanguage, LANGUAGES, events };
