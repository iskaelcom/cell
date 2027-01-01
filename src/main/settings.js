// Pengaturan dan penyimpanan JSON sederhana di folder userData.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const file = (name) => path.join(app.getPath('userData'), name);

// null = belum ada. File rusak disisihkan sebagai .rusak supaya tidak langsung tertimpa data kosong.
function read(name) {
  let text;
  try { text = fs.readFileSync(file(name), 'utf8'); } catch { return null; }
  try { return JSON.parse(text); } catch (e) {
    console.error(`[settings] ${name} rusak, disisihkan sebagai ${name}.rusak:`, e.message);
    try { fs.renameSync(file(name), file(name) + '.rusak'); } catch { /* abaikan */ }
    return null;
  }
}

// Ditulis ke file sementara dulu, baru menggantikan yang lama dalam satu langkah: kalau Cell atau komputer
// mati di tengah penulisan, file lama tetap utuh.
function write(name, data) {
  const tmp = file(name) + '.tmp';
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { flush: true });
    fs.renameSync(tmp, file(name));
  } catch (e) {
    console.error('[settings]', e.message);
    try { fs.unlinkSync(tmp); } catch { /* abaikan */ }
  }
}

// DuckDuckGo diblokir ISP di Indonesia, jadi default-nya Brave Search.
const DEFAULTS = {
  language: null,         // null = ikuti bahasa macOS; 'id' atau 'en'
  searchEngine: 'brave',
  customEngines: [],       // mesin pencari sendiri: [{ id, name, url }], url berisi %s
  imageSearch: 'google',   // cari dengan gambar: 'google' | 'yandex' | 'both'
  restoreSession: true,
  saveHistory: true,
  newtabClock: true,       // jam & tanggal di tab baru
  clockFormat: '24',       // '24' atau '12'
  clockSeconds: false,
  readingList: false,      // Daftar Baca (Baca Nanti)
  newtabSites: true,       // situs favorit di tab baru
  newtabNotes: false,      // sticky note di tab baru
  newtabTodo: false,       // daftar tugas di tab baru
  searchKeywords: false,   // kata kunci pencarian ("yt kucing")
  searchKeywordList: null, // [{ key, name, url berisi %s }]; null = daftar bawaan (search-keywords.js)
  addressCalc: true,       // hitung di kolom alamat
  defaultsVersion: 1,      // lihat upgrade()
  readAloud: false,        // bacakan halaman
  readAloudRate: 1,
  highlights: false,       // stabilo
  blockPopups: true,       // popup diblokir kecuali di situs terkenal (popups.js)
  drafts: false,           // pulihkan tulisan yang belum terkirim (drafts.js)
  jsonView: true,          // JSON ditampilkan rapi (json-view.js)
  linkStatus: true,        // alamat tautan yang disorot di kiri bawah (link-status.js)
  tabMru: false,           // ⌃Tab ke tab yang terakhir dipakai (tab-order.js)
  trails: false,           // Jejak: pohon asal halaman di Riwayat (trails.js)
  historyView: 'list',     // tampilan halaman Riwayat: 'list' | 'trails' | 'recall'
  recall: false,           // Mesin Ingatan: cari halaman dari isinya (recall.js)
  recallSkip: [],          // situs yang tidak diingat
  resumeReading: false,    // lanjut dari posisi terakhir (reading-spots.js)
  proxyMode: 'off',        // 'off' (ikuti sistem) | 'http' | 'socks5' (proxy.js)
  proxyServer: '',         // 'host:port'
  siteLimits: false,       // rem situs
  siteLimitList: [],       // [{ site, minutes, days, from, to }] (site-limits.js)
  newtabBg: null,          // latar tab baru: { type, color, gradient, image, base } (newtab-bg.js); null = polos
  prayerTimes: false,      // jadwal sholat di halaman tab baru
  prayerCity: null,        // null = tebak dari zona waktu
  privateLock: 'off',      // kunci jendela privat: 'off' | 'blur' | menit ('1','5','10','15','30')
  privateLockHash: null,   // { salt, hash } scrypt dari password Cell
  poles: false,            // Poles: gaya tampilan per situs (opsional)
  shortcuts: null,         // shortcut yang diubah { id: kombinasi | null } (shortcuts.js)
  blockAutoplay: false,    // blokir video & audio bersuara sebelum halaman diklik
  autoplaySites: [],       // situs yang tetap boleh memutar otomatis
  tabSleep: 0,             // tidurkan tab setelah N menit tidak dibuka (0 = mati)
  shotFrame: null,         // bingkai screenshot: id dari FRAMES (shot-frame.js) atau '#rrggbb'; null = tanpa bingkai
  shotFrameSize: 'medium', // 'small' | 'medium' | 'large'
  shotFrameBar: true,      // bilah jendela dengan tiga titik
  phoneView: false,        // tampilan HP per tab
  phoneSizes: [],          // ukuran yang disimpan pengguna [[lebar, tinggi], …]
  phoneSize: null,         // ukuran terakhirnya { width, height } (phone-view.js)
  splitView: false,        // belah layar (dua halaman dalam satu tab)
  workspaces: false,       // workspace (opsional)
  workspaceList: null,     // [{ id, name, color }]
  defaultZoom: 100,        // zoom bawaan (persen)
  siteZoom: {},            // zoom per situs { host: persen }
  cookieSites: [],         // situs yang boleh memakai cookie pihak ketiga
  tabRecord: false,        // rekam tab jadi video
  floatPiece: false,       // potongan melayang: bagian halaman di jendela kecil (float-piece.js)
  recordTabSound: true,    // opsi rekam: suara tab ikut
  recordMic: false,        // opsi rekam: mikrofon ikut
  stripTracking: true,     // bersihkan parameter pelacak (utm_*, fbclid, …) dari link
  // Gestur trackpad (opsional, bawaan mati)
  swipeNavigation: false,  // geser dua jari kiri/kanan untuk mundur/maju
  pullRefresh: false,      // tarik ke bawah di paling atas halaman untuk muat ulang
  pipButton: true,         // tombol Picture-in-Picture mengambang di atas video
  clearOnExit: null,       // { cookies, cache, history, downloads }: dihapus saat Cell ditutup
  clearOnExitKeep: [],     // situs yang cookie & datanya tidak dihapus (tetap login)
  privateIsolation: 'shared', // pemisahan data privat: 'shared' | 'window' | 'tab'
  privateMode: 'window',   // ⇧⌘N: 'window' (jendela privat terpisah) | 'tab' (tab privat di jendela yang sama)
  newTabPage: 'blank',      // 'blank' (kosong) | 'speed' (jam & situs favorit)
  newTabHidden: [],        // host yang disembunyikan dari halaman tab baru
  dohMode: 'auto',         // DNS over HTTPS: 'off' | 'auto' | 'secure'
  dohProvider: 'cloudflare',
  dohCustom: '',           // alamat DoH sendiri (https://…)
  tintToolbar: true,       // warna toolbar mengikuti warna situs
  themeUi: true,           // warna toolbar juga untuk popup & halaman Cell
  toolbarColor: null,      // id dari TOOLBAR_COLORS, warna bebas '#rrggbb', atau null = abu-abu bawaan
  bookmarksBar: null,      // 'always' | 'newtab' | 'never' (null = ikuti setelan lama showBookmarksBar)
  showBookmarksBar: false, // setelan lama (true/false)
  downloadDir: null,       // null = folder Downloads macOS
  downloadSplit: false,    // unduhan besar dipecah supaya lebih cepat
  downloadMax: 0,          // unduhan yang jalan bersamaan, 0 = tanpa batas
  downloadLimit: 0,        // batas kecepatan unduhan (KB per detik), 0 = tanpa batas
  videoGrab: false,        // tombol unduh video dari halaman
  downloadByType: false,   // folder berbeda per jenis berkas
  downloadFolders: {},     // { images, documents, video, audio, archives }: folder pilihan
  askWhereToSave: false,   // tanya lokasi setiap mengunduh
  adblockLevel: 'medium', // soft | medium | hard | custom (lihat adblock.js)
  siteLevels: {},         // tingkat per situs: { 'youtube.com': 'soft', 'bing.com': 'off' }
  siteLevelsBefore: {},   // tingkat khusus situs sebelum pemblokirnya dimatikan dari perisai
  adblockOff: [],         // versi lama, dipindah ke siteLevels saat start
  filterLists: null,      // khusus mode Custom; null = daftar Medium
  customCss: true,        // khusus mode Custom
  customScripts: false,   // khusus mode Custom
  customFilters: '',
};
let cache = null;

// Bawaan yang berganti. File setelan memuat semua nilai, termasuk yang tidak pernah diubah pengguna,
// jadi nilai lamanya dilepas sekali supaya bawaan baru berlaku. Setelah itu pilihan pengguna dihormati.
function upgrade(saved) {
  if (saved && !saved.defaultsVersion) delete saved.addressCalc; // versi 1: hitung di kolom alamat menyala dari awal
  return saved;
}

function get(key) {
  cache ??= { ...DEFAULTS, ...upgrade(read('settings.json')) };
  return cache[key];
}

function set(key, value) {
  get(key);
  cache[key] = value;
  write('settings.json', cache);
}

// Tombol toolbar yang bisa diatur (urutan & tampil/sembunyi). Menu ☰ selalu ada di ujung kanan.
const TOOLBAR_ITEMS = {
  left: ['back', 'forward', 'reload'],
  right: ['downloads', 'shotBtn', 'polesBtn', 'shield', 'new'],
};

// Susunan toolbar tersimpan, dibersihkan: id tak dikenal dibuang, tombol yang belum tercatat ditambahkan.
function toolbarLayout() {
  const saved = get('toolbarLayout') || {};
  const known = [...TOOLBAR_ITEMS.left, ...TOOLBAR_ITEMS.right];
  const seen = new Set();
  const clean = (list) => (Array.isArray(list) ? list : []).filter((id) => known.includes(id) && !seen.has(id) && seen.add(id));
  const left = clean(saved.left || TOOLBAR_ITEMS.left);
  const right = clean(saved.right || TOOLBAR_ITEMS.right);
  // Tombol baru: di sebelah tombol yang mendahuluinya di susunan bawaan, atau di ujung.
  const add = (list, items) => items.forEach((id, i) => {
    if (seen.has(id)) return;
    seen.add(id);
    const at = list.indexOf(items[i - 1]);
    list.splice(at < 0 ? list.length : at + 1, 0, id);
  });
  add(left, TOOLBAR_ITEMS.left);
  add(right, TOOLBAR_ITEMS.right);
  const hidden = (Array.isArray(saved.hidden) ? saved.hidden : []).filter((id) => known.includes(id));
  return { left, right, hidden };
}

const SEARCH_ENGINES = {
  duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  brave: { label: 'Brave Search', url: 'https://search.brave.com/search?q=' },
  startpage: { label: 'Startpage', url: 'https://www.startpage.com/do/search?q=' },
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
};

// Mesin pencari tambahan pengguna. Kata yang dicari menggantikan %s, yang bisa berada di mana saja di alamatnya.
const customEngines = () => (get('customEngines') || []).filter((e) => e && /^own-/.test(e.id) && /^https?:\/\/\S*%s/i.test(e.url));
const engines = () => ({ ...SEARCH_ENGINES, ...Object.fromEntries(customEngines().map((e) => [e.id, { label: e.name, url: e.url }])) });
const engine = () => engines()[get('searchEngine')] || SEARCH_ENGINES.brave;

function searchUrl(query) {
  const { url } = engine();
  const q = encodeURIComponent(query);
  return url.includes('%s') ? url.replaceAll('%s', () => q) : url + q;
}
// Teks ini akan dicari, bukan dibuka sebagai alamat?
const isSearch = (text) => toUrl(text) === searchUrl(String(text).trim());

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

// Penyedia DNS over HTTPS (sudah dicek bisa diakses dari jaringan Indonesia; Mullvad tidak).
const DOH_PROVIDERS = {
  cloudflare: { label: 'Cloudflare (1.1.1.1)', url: 'https://cloudflare-dns.com/dns-query' },
  quad9: { label: 'Quad9', url: 'https://dns.quad9.net/dns-query' },
  google: { label: 'Google', url: 'https://dns.google/dns-query' },
  adguard: { label: 'AdGuard', url: 'https://dns.adguard-dns.com/dns-query' },
  opendns: { label: 'OpenDNS', url: 'https://doh.opendns.com/dns-query' },
};

// Pilihan warna toolbar (Pengaturan → Umum → Tampilan).
const TOOLBAR_COLORS = {
  red: { name: 'Merah', color: '#e5484d' },
  orange: { name: 'Oranye', color: '#f76b15' },
  yellow: { name: 'Kuning', color: '#f5c344' },
  green: { name: 'Hijau', color: '#46a758' },
  mint: { name: 'Mint', color: '#86ead4' },
  teal: { name: 'Teal', color: '#12a594' },
  cyan: { name: 'Cyan', color: '#00a2c7' },
  blue: { name: 'Biru', color: '#3e63dd' },
  indigo: { name: 'Indigo', color: '#5b5bd6' },
  purple: { name: 'Ungu', color: '#8e4ec6' },
  pink: { name: 'Pink', color: '#d6409f' },
  brown: { name: 'Cokelat', color: '#a18072' },
};

module.exports = {
  TOOLBAR_ITEMS,
  toolbarLayout,
  TOOLBAR_COLORS,
  DOH_PROVIDERS, get, set, read, write, searchUrl, isSearch, toUrl, engine, engines, customEngines, SEARCH_ENGINES };
