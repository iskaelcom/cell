// Pengaturan dan penyimpanan JSON sederhana di folder userData.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const file = (name) => path.join(app.getPath('userData'), name);

function read(name) {
  try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return null; }
}

function write(name, data) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(file(name), JSON.stringify(data, null, 2));
  } catch (e) { console.error('[settings]', e.message); }
}

// DuckDuckGo diblokir ISP di Indonesia, jadi default-nya Brave Search.
const DEFAULTS = {
  language: null,         // null = ikuti bahasa macOS; 'id' atau 'en'
  searchEngine: 'brave',
  restoreSession: true,
  saveHistory: true,
  tintToolbar: true,       // warna toolbar mengikuti warna situs
  bookmarksBar: null,      // 'always' | 'newtab' | 'never' (null = ikuti setelan lama showBookmarksBar)
  showBookmarksBar: false, // setelan lama (true/false)
  downloadDir: null,       // null = folder Downloads macOS
  askWhereToSave: false,   // tanya lokasi setiap mengunduh
  adblockLevel: 'medium', // soft | medium | hard | custom (lihat adblock.js)
  siteLevels: {},         // tingkat per situs: { 'youtube.com': 'soft', 'bing.com': 'off' }
  adblockOff: [],         // versi lama, dipindah ke siteLevels saat start
  filterLists: null,      // khusus mode Custom; null = daftar Medium
  customCss: true,        // khusus mode Custom
  customScripts: false,   // khusus mode Custom
  customFilters: '',
};
let cache = null;

function get(key) {
  cache ??= { ...DEFAULTS, ...read('settings.json') };
  return cache[key];
}

function set(key, value) {
  get(key);
  cache[key] = value;
  write('settings.json', cache);
}

const SEARCH_ENGINES = {
  duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  brave: { label: 'Brave Search', url: 'https://search.brave.com/search?q=' },
  startpage: { label: 'Startpage', url: 'https://www.startpage.com/do/search?q=' },
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
};

function searchUrl(query) {
  const engine = SEARCH_ENGINES[get('searchEngine')] || SEARCH_ENGINES.brave;
  return engine.url + encodeURIComponent(query);
}

// Ubah teks dari address bar menjadi URL: alamat dibuka langsung, selain itu dicari.
function toUrl(input) {
  const s = String(input).trim();
  if (!s) return null;
  if (/^(https?|file|about|data|view-source|cell):/i.test(s)) return s;
  if (!/\s/.test(s)) {
    const isLocal = /^(localhost|127\.\d+\.\d+\.\d+|192\.168\.|10\.)/i.test(s);
    const isIp = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/.test(s);
    const isDomain = /^([\w-]+\.)+[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(s);
    if (isLocal || /^localhost(:\d+)?([/?#].*)?$/i.test(s)) return 'http://' + s;
    if (isIp || isDomain) return 'https://' + s;
  }
  return searchUrl(s);
}

module.exports = { get, set, read, write, searchUrl, toUrl, SEARCH_ENGINES };
