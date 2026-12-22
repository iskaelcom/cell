// Bahasa antarmuka: Indonesia atau English. Teks Indonesia di kode dipakai sebagai kunci;
// en.json menerjemahkannya ke English, id.json mengganti istilah Inggris (Download → Unduhan, dst.).
const { app, ipcMain } = require('electron');
const { EventEmitter } = require('events');
const settings = require('./settings');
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

// t('Pemblokir {level} aktif', { level: 'Medium' })
function t(text, vars) {
  let s = dict()[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
}

function setLanguage(code) {
  if (!LANGUAGES[code] || code === lang()) return;
  settings.set('language', code);
  events.emit('changed', code);
}

// Preload (sandbox) mengambil kamus secara sinkron saat halaman dimuat.
ipcMain.on('i18n:get', (e) => { e.returnValue = { lang: lang(), dict: dict() }; });

module.exports = { t, lang, setLanguage, LANGUAGES, events };
