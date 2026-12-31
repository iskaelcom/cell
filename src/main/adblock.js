// Pemblokir iklan ala uBlock Origin: daftar filter yang bisa dipilih, filter buatan sendiri,
// situs tepercaya (pemblokir mati), dan statistik per tab.
const { app, net, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const settings = require('./settings');
const { site } = require('./site');
const urlCleaner = require('./url-cleaner');
const httpsOnly = require('./https-only');
const proxy = require('./proxy');
const siteLimits = require('./site-limits');
const { t } = require('./i18n');

const LISTS = [
  { id: 'easylist', name: 'EasyList', group: 'Iklan', default: true,
    desc: 'Daftar utama pemblokir iklan.', url: 'https://easylist.to/easylist/easylist.txt' },
  { id: 'ubo-filters', name: 'uBlock filters', group: 'Iklan', default: true,
    desc: 'Filter bawaan uBlock Origin.', url: 'https://ublockorigin.github.io/uAssets/filters/filters.txt' },
  { id: 'ubo-quick-fixes', name: 'uBlock filters – Quick fixes', group: 'Iklan', default: true,
    desc: 'Perbaikan cepat untuk situs yang sering berubah (misalnya YouTube).', url: 'https://ublockorigin.github.io/uAssets/filters/quick-fixes.txt' },
  { id: 'abpindo', name: 'ABPindo', group: 'Regional', default: true,
    desc: 'Iklan di situs-situs Indonesia.', url: 'https://raw.githubusercontent.com/ABPindo/indonesianadblockrules/master/subscriptions/abpindo.txt' },
  { id: 'easyprivacy', name: 'EasyPrivacy', group: 'Privasi', default: true,
    desc: 'Memblokir tracker dan analytics.', url: 'https://easylist.to/easylist/easyprivacy.txt' },
  { id: 'ubo-privacy', name: 'uBlock filters – Privacy', group: 'Privasi', default: true,
    desc: 'Tracker tambahan versi uBlock.', url: 'https://ublockorigin.github.io/uAssets/filters/privacy.txt' },
  { id: 'peter-lowe', name: "Peter Lowe's Ad and tracking server list", group: 'Privasi', default: true,
    desc: 'Daftar server iklan dan tracker.', url: 'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=adblockplus&showintro=0&mimetype=plaintext' },
  { id: 'ubo-badware', name: 'uBlock filters – Badware risks', group: 'Keamanan', default: true,
    desc: 'Situs penipuan dan berbahaya.', url: 'https://ublockorigin.github.io/uAssets/filters/badware.txt' },
  { id: 'ubo-unbreak', name: 'uBlock filters – Unbreak', group: 'Lainnya', default: true,
    desc: 'Memperbaiki situs yang rusak karena filter lain.', url: 'https://ublockorigin.github.io/uAssets/filters/unbreak.txt' },
  { id: 'cookie-notices', name: 'EasyList Cookie', group: 'Gangguan', default: false,
    desc: 'Menyembunyikan banner persetujuan cookie.', url: 'https://secure.fanboy.co.nz/fanboy-cookiemonster.txt' },
  { id: 'annoyances', name: "Fanboy's Annoyance", group: 'Gangguan', default: false,
    desc: 'Popup, widget chat, dan gangguan lain.', url: 'https://secure.fanboy.co.nz/fanboy-annoyance.txt' },
];
const RESOURCES_URL = 'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/ublock-origin/resources.json';
const MAX_AGE = 4 * 24 * 60 * 60 * 1000; // daftar diperbarui otomatis tiap 4 hari

// Tingkat pemblokiran. "Scriptlet" (skrip yang disuntikkan ke halaman) paling ampuh tapi juga
// paling sering merusak situs: di tes, YouTube jadi kosong dan Enter di beranda Bing mati.
const SOFT_LISTS = ['easylist', 'easyprivacy', 'peter-lowe', 'abpindo', 'ubo-unbreak'];
const MEDIUM_LISTS = [...SOFT_LISTS, 'ubo-filters', 'ubo-quick-fixes', 'ubo-privacy', 'ubo-badware'];
const LEVELS = {
  soft: { name: 'Soft', desc: 'Hanya memblokir server iklan dan tracker. Paling aman, situs hampir tidak pernah rusak.',
    lists: SOFT_LISTS, css: false, scripts: false },
  medium: { name: 'Medium', desc: 'Ditambah daftar uBlock dan menyembunyikan kotak iklan yang tersisa. Disarankan.',
    lists: MEDIUM_LISTS, css: true, scripts: false },
  hard: { name: 'Hard', desc: 'Semua daftar plus scriptlet anti-iklan. Paling bersih, tapi beberapa situs (YouTube, Bing) bisa rusak.',
    lists: LISTS.map((l) => l.id), css: true, scripts: true },
  custom: { name: 'Custom', desc: 'Pilih sendiri daftar filter dan lapisan pemblokiran.' },
};

// Tingkat global (berlaku untuk situs yang tidak punya pengaturan sendiri).
const globalLevel = () => (LEVELS[settings.get('adblockLevel')] ? settings.get('adblockLevel') : 'medium');

// Daftar filter dan lapisan untuk satu tingkat.
function configFor(level) {
  const base = level !== 'custom' ? { level, ...LEVELS[level] } : {
    level,
    lists: settings.get('filterLists') || MEDIUM_LISTS,
    css: settings.get('customCss') !== false,
    scripts: settings.get('customScripts') === true,
  };
  // Tutup banner cookie otomatis (sakelar sendiri): daftar EasyList Cookie ikut di semua tingkat.
  if (settings.get('hideCookieBanners') === true && base.lists && !base.lists.includes('cookie-notices')) {
    return { ...base, lists: [...base.lists, 'cookie-notices'] };
  }
  return base;
}

const mode = () => configFor(globalLevel());
const events = new EventEmitter(); // 'stats' (webContentsId), 'status'

let ElectronBlocker = null;
let Request = null;
let session = null;
let status = { building: false, message: '', filters: 0 };

const dir = () => path.join(app.getPath('userData'), 'filters');
const fileOf = (name) => path.join(dir(), name);
const hash = (text) => crypto.createHash('sha1').update(text).digest('hex');
const enabledIds = () => mode().lists;

function setStatus(patch) {
  status = { ...status, ...patch };
  events.emit('status', status);
}

// ---- Unduh daftar (termasuk !#include) dengan cache lokal ----
async function download(url, depth = 0) {
  // net.fetch memakai stack jaringan Chromium (otomatis pindah ke IPv4 kalau IPv6 gagal);
  // fetch bawaan Node sempat timeout ke pgl.yoyo.org.
  const res = await net.fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) Cell/0.1 filter-updater' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (depth >= 2 || !text.includes('!#include ')) return text;
  const lines = await Promise.all(text.split('\n').map(async (line) => {
    const m = line.match(/^!#include\s+(\S+)/);
    if (!m) return line;
    try { return await download(new URL(m[1], url).href, depth + 1); } catch { return ''; }
  }));
  return lines.join('\n');
}

async function cached(name, url, force) {
  const file = fileOf(name);
  try {
    if (!force && Date.now() - fs.statSync(file).mtimeMs < MAX_AGE) return fs.readFileSync(file, 'utf8');
  } catch { /* belum ada */ }
  try {
    const text = await download(url);
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(file, text);
    return text;
  } catch (e) {
    console.error(`[adblock] gagal mengunduh ${name}:`, e.message);
    try { return fs.readFileSync(file, 'utf8'); } catch { return ''; }
  }
}

// Buang aturan jaringan yang salah dibaca mesin Ghostery dan jadi memblokir terlalu luas:
// - syarat khusus uBlock (ipaddress=, header=) yang tidak dikenalnya;
// - nilai opsi berupa regex yang berakhir "$/": tanda $ itu dikira awal opsi, sehingga seluruh baris jadi satu regex
//   dan potongan seperti "|de|" cocok dengan alamat apa pun (skrip utama Google Meet pernah ikut terblokir).
const MISREAD = /[$,](?:ipaddress|header)=|\$[^$]*=.*\$\/\s*$/;
const COSMETIC = /#[@?$%^]*#|#@?\^/;
const usable = (text) => text.split('\n').filter((l) => !MISREAD.test(l) || l.startsWith('!') || COSMETIC.test(l)).join('\n');

const countFilters = (text) => text.split('\n').filter((l) => l.trim() && !/^\s*[![]/.test(l)).length;

// ---- Pengaturan per situs ----
// siteLevels: { "youtube.com": "soft", "bing.com": "off", ... }. Situs yang tidak ada di sini
// mengikuti tingkat global. "off" = pemblokir mati (situs tepercaya).
const SITE_LEVELS = ['off', 'soft', 'medium', 'hard'];

function siteLevels() {
  return settings.get('siteLevels') || {};
}

function siteOf(url) {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? site(u.hostname) : null;
  } catch { return null; }
}

// Ubah input bebas (URL lengkap, host, atau nama situs) jadi nama situs.
function normalizeSite(input) {
  const host = String(input || '').trim().toLowerCase()
    .replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '');
  return host ? site(host) : null;
}

// Pengaturan per situs sementara untuk sandbox privat: session -> Map(situs -> tingkat | null).
// Tidak pernah disimpan ke pengaturan; hilang saat sandbox ditutup.
const privateOverrides = new Map();
function markPrivate(ses) { if (!privateOverrides.has(ses)) privateOverrides.set(ses, new Map()); }
function forgetPrivate(ses) { privateOverrides.delete(ses); privateHides.delete(ses); }
const privateHides = new WeakMap(); // session privat -> aturan "host##selector" dari pemilih elemen, hanya di memori

// Tingkat yang tersimpan khusus untuk situs ini (null = ikuti global). ses: session tab (untuk sandbox privat).
function ownLevel(s, ses) {
  const o = ses && privateOverrides.get(ses);
  if (o && o.has(s)) return o.get(s); // diubah di sandbox privat (null = ikuti global)
  return siteLevels()[s] || null;
}

function levelFor(pageUrl, ses) {
  const s = siteOf(pageUrl);
  return (s && ownLevel(s, ses)) || globalLevel();
}

const isTrusted = (pageUrl, ses) => levelFor(pageUrl, ses) === 'off';

// Tingkat yang sedang dipakai (global + pengaturan situs + sandbox privat), tanpa "off".
function levelsInUse() {
  const temp = [...privateOverrides.values()].flatMap((m) => [...m.values()]).filter(Boolean);
  return [...new Set([globalLevel(), ...Object.values(siteLevels()), ...temp])].filter((l) => l !== 'off');
}

// ---- Susun engine untuk setiap tingkat yang dipakai ----
const engines = new Map(); // level -> { engine, key, filters }
let building = null;
let rebuildAfter = null;

// Kalau build masih berjalan lalu pengaturan berubah lagi, build diulang sekali setelahnya
// supaya perubahan terakhir yang dipakai.
function build(opts = {}) {
  if (building) {
    rebuildAfter = { forceDownload: !!(opts.forceDownload || rebuildAfter?.forceDownload) };
    return building.then(() => build(rebuildAfter || {}));
  }
  rebuildAfter = null;
  return buildNow(opts);
}

function buildNow({ forceDownload = false } = {}) {
  building = (async () => {
    setStatus({ building: true, message: t(forceDownload ? 'Mengunduh daftar filter…' : 'Menyiapkan pemblokir…') });
    const wanted = levelsInUse();
    const listIds = [...new Set(wanted.flatMap((l) => configFor(l).lists))];
    const texts = new Map(await Promise.all(LISTS.filter((l) => listIds.includes(l.id))
      .map(async (l) => [l.id, await cached(l.id + '.txt', l.url, forceDownload)])));
    const resources = await cached('resources.json', RESOURCES_URL, forceDownload);
    const custom = usable(settings.get('customFilters') || '');

    for (const level of wanted) {
      const parts = configFor(level).lists.map((id) => usable(texts.get(id) || ''));
      const key = hash([...parts, resources, custom].join('\u0000'));
      if (engines.get(level)?.key === key) continue;

      let engine = null;
      const bin = fileOf(`engine-${level}.bin`);
      const keyFile = fileOf(`engine-${level}.key`);
      try {
        if (fs.readFileSync(keyFile, 'utf8') === key) engine = ElectronBlocker.deserialize(fs.readFileSync(bin));
      } catch { /* belum ada cache */ }
      if (!engine) {
        setStatus({ message: t('Menyusun filter {level}…', { level: t(LEVELS[level].name) }) });
        await new Promise((r) => setImmediate(r));
        engine = ElectronBlocker.parse([...parts, custom].join('\n'), { loadCosmeticFilters: true, loadNetworkFilters: true });
        if (resources) engine.updateResources(resources, hash(resources));
        try {
          fs.mkdirSync(dir(), { recursive: true });
          fs.writeFileSync(bin, engine.serialize());
          fs.writeFileSync(keyFile, key);
        } catch (e) { console.error('[adblock] gagal menyimpan cache:', e.message); }
      }
      engine.on('request-blocked', (r) => record(r, true));
      engine.on('request-redirected', (r) => record(r, true));
      engine.on('request-allowed', (r) => record(r, false));
      engine.on('request-whitelisted', (r) => record(r, false));
      engines.set(level, { engine, key, popups: null, popupText: popupRules([...parts, custom].join('\n')), filters: parts.reduce((n, t) => n + countFilters(t), countFilters(custom)) });
    }
    // Buang engine yang tidak dipakai lagi (hemat memori).
    for (const level of [...engines.keys()]) if (!wanted.includes(level)) engines.delete(level);

    setStatus({ building: false, message: '', filters: engines.get(globalLevel())?.filters || 0 });
  })().catch((e) => {
    console.error('[adblock] gagal:', e);
    setStatus({ building: false, message: t('Gagal menyiapkan pemblokir: {error}', { error: e.message }) });
  }).finally(() => { building = null; });
  return building;
}

// ---- Pasang ke session: setiap request diarahkan ke engine sesuai tingkat situsnya ----
function topUrlOf(details) {
  if (details.resourceType === 'mainFrame') return details.url;
  try { return details.webContents?.getURL() || details.frame?.top?.url || null; } catch { return null; }
}

// Aturan khusus popup di daftar filter ("||iklan.com^$popup") dibuang oleh pustaka pemblokir, jadi disusun
// sendiri di sini tanpa opsi jenisnya. Baru dibuat saat ada popup yang perlu diperiksa.
const POPUP_RULE = /^(?!!)(.*)\$([^$]*\bpopup\b[^$]*)$/;
const POPUP_KEEP = /^(?:~?third-party|~?3p|~?first-party|~?1p|domain=.*|from=.*|important|match-case|badfilter)$/;
function popupRules(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = line.includes('popup') && POPUP_RULE.exec(line.trim());
    if (!m) continue;
    const options = m[2].split(',');
    if (!options.includes('popup')) continue;
    const keep = options.filter((o) => POPUP_KEEP.test(o));
    if (!m[1].replace('@@', '') && !keep.some((o) => /^(domain|from)=/.test(o))) continue; // terlalu umum
    out.push((m[1] === '' || m[1] === '@@' ? `${m[1]}*` : m[1]) + (keep.length ? `$${keep.join(',')}` : ''));
  }
  return out.join('\n');
}

// rulesOnly: hanya aturan khusus popup (untuk tautan yang diklik sendiri dan pengalihan), bukan semua aturan iklan.
function isPopupAd(url, pageUrl, ses, rulesOnly = false) {
  const level = levelFor(pageUrl, ses);
  const found = level === 'off' ? null : engines.get(level) || engines.get(globalLevel());
  if (!found || !/^https?:/.test(url)) return false;
  found.popups ||= ElectronBlocker.parse(found.popupText, { loadCosmeticFilters: false });
  const request = Request.fromRawDetails({ url, sourceUrl: pageUrl, type: 'sub_frame' });
  return found.popups.match(request).match || (!rulesOnly && found.engine.match(request).match);
}

function engineFor(pageUrl, ses) {
  const level = levelFor(pageUrl, ses);
  if (level === 'off') return null;
  return (engines.get(level) || engines.get(globalLevel()))?.engine || null;
}

let ipcRegistered = false;
// Pasang pemblokir ke sebuah session (bisa dipanggil untuk session biasa dan session privat).
function attachSession(ses) {
  if (!ElectronBlocker) { attachBasic(ses); return; } // pemblokir dimatikan (CELL_ADBLOCK=0)
  attach(ses);
}

// Selama proxy session ini masih dipasang, permintaan ditahan sebentar supaya tidak ada yang keluar tanpa proxy.
function onRequest(ses, handler) {
  ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    const waiting = proxy.pending(ses);
    if (waiting) waiting.then(() => handler(details, callback)); else handler(details, callback);
  });
}

// Pemblokir mati: tetap pasang pembersih link & mode HTTPS saja (Electron hanya mengizinkan satu onBeforeRequest).
function attachBasic(ses) {
  onRequest(ses, (details, callback) => {
    if (details.resourceType === 'mainFrame' && siteLimits.state(details.url)) return callback({ cancel: true });
    const https = httpsOnly.upgrade(details, ses);
    if (https) return callback({ redirectURL: https });
    if ((details.resourceType === 'mainFrame' || details.resourceType === 'subFrame') && urlCleaner.enabled()) {
      const cleaned = urlCleaner.clean(details.url);
      if (cleaned) return callback({ redirectURL: cleaned });
    }
    callback({});
  });
}

// CSS mesin pemblokir sedang berlaku di halaman ini?
function cssOn(url, ses) {
  const level = levelFor(url, ses);
  return !!engineFor(url, ses) && !!configFor(engines.has(level) ? level : globalLevel()).css;
}

// Elemen yang diblokir pengguna sendiri dan tidak dipasang oleh mesin pemblokir: aturan sandbox privat, dan aturan
// "host##selector" di Filter Saya saat lapisan CSS mati (tingkat Ringan, Mati, atau Kustom tanpa CSS).
function ownCss(url, ses) {
  let host;
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return ''; host = u.hostname; } catch { return ''; }
  const rules = [...((ses && privateHides.get(ses)) || []), ...(cssOn(url, ses) ? [] : (settings.get('customFilters') || '').split('\n'))];
  const css = new Set();
  for (const line of rules) {
    const m = line.trim().match(/^([a-z0-9.,-]+)##(?!\+js\(|\^)([^{}]+)$/i);
    if (m && m[1].toLowerCase().split(',').some((h) => h && (host === h || host.endsWith('.' + h)))) css.add(`${m[2]} { display: none !important; }`);
  }
  return [...css].join('\n');
}

// Aturan "sembunyikan elemen" yang sedang berlaku di halaman ini, sebagai teks CSS (untuk halaman yang disimpan).
async function hiddenCss(url, { classes = [], ids = [], hrefs = [] }, ses) {
  const engine = engineFor(url, ses);
  const own = ownCss(url, ses);
  if (!cssOn(url, ses)) return own;
  const found = own ? [own] : [];
  const event = { frameId: 0, processId: 0, sender: { insertCSS: async (css) => { found.push(css); }, executeJavaScript: async () => {}, getURL: () => url } };
  try {
    await engine.onInjectCosmeticFilters(event, url);
    await engine.onInjectCosmeticFilters(event, url, { classes, ids, hrefs, lifecycle: 'dom-update' });
  } catch { /* tanpa aturan */ }
  return found.join('\n');
}

function attach(ses) {
  onRequest(ses, (details, callback) => {
    // Rem situs: halaman yang waktunya habis tidak dimuat (tabs.js menampilkan "Waktu habis").
    if (details.resourceType === 'mainFrame' && siteLimits.state(details.url)) return callback({ cancel: true });
    // Mode HTTPS saja: halaman http:// dibuka lewat https:// (opsional).
    const https = httpsOnly.upgrade(details, ses);
    if (https) return callback({ redirectURL: https });
    // Bersihkan link pelacak pada navigasi halaman (bukan permintaan data di dalam halaman).
    if ((details.resourceType === 'mainFrame' || details.resourceType === 'subFrame') && urlCleaner.enabled()) {
      const cleaned = urlCleaner.clean(details.url);
      if (cleaned) return callback({ redirectURL: cleaned });
    }
    const engine = engineFor(topUrlOf(details), ses);
    if (!engine) return callback({});
    return engine.onBeforeRequest(details, callback);
  });
  ses.webRequest.onHeadersReceived({ urls: ['<all_urls>'] }, (details, callback) => {
    const top = topUrlOf(details);
    // JavaScript mati di situs ini: tambahkan CSP ke dokumen (halaman & frame di dalamnya).
    const noJs = (details.resourceType === 'mainFrame' || details.resourceType === 'subFrame') && jsOff(siteOf(top), ses);
    const done = (res = {}) => {
      if (noJs) {
        const headers = { ...(res.responseHeaders || details.responseHeaders || {}) };
        const key = Object.keys(headers).find((k) => k.toLowerCase() === 'content-security-policy') || 'Content-Security-Policy';
        headers[key] = [...(headers[key] || []), "script-src 'none'"];
        res = { ...res, responseHeaders: headers };
      }
      callback(res);
    };
    const engine = engineFor(top, ses);
    if (!engine) return done({});
    return engine.onHeadersReceived(details, done);
  });

  // Kosmetik (CSS + scriptlet) lewat preload Ghostery, dengan lapisan sesuai tingkat situs.
  ses.registerPreloadScript({ type: 'frame', filePath: require.resolve('@ghostery/adblocker-electron-preload') });
  if (ipcRegistered) return;
  ipcRegistered = true;
  ipcMain.handle('@ghostery/adblocker/inject-cosmetic-filters', async (event, url, msg) => {
    let top = url;
    try { top = event.sender.getURL() || url; } catch { /* pakai URL frame */ }
    const ses = event.sender.session;
    const level = levelFor(top, ses);
    const engine = engineFor(top, ses);
    if (!engine) return;
    const { css, scripts } = configFor(engines.has(level) ? level : globalLevel());
    if (!css && !scripts) return;
    // Scriptlet yang gagal di halaman tidak boleh jadi "unhandled rejection" di proses utama.
    const sender = event.sender;
    return engine.onInjectCosmeticFilters({
      frameId: event.frameId,
      processId: event.processId,
      sender: {
        insertCSS: (...args) => sender.insertCSS(...args).catch(() => {}),
        executeJavaScript: scripts ? (...args) => sender.executeJavaScript(...args).catch(() => {}) : () => Promise.resolve(),
        getURL: () => sender.getURL(),
      },
    }, url, msg);
  });
  ipcMain.handle('@ghostery/adblocker/is-mutation-observer-enabled', (event) => {
    let top = null;
    try { top = event.sender.getURL(); } catch { /* abaikan */ }
    return engineFor(top, event.sender.session)?.config.enableMutationObserver ?? false;
  });
}

// ---- Statistik per tab (webContents) ----
const stats = new Map();

function record(request, blocked) {
  const id = request.tabId;
  if (id === undefined || id === null || request.type === 'mainFrame') return;
  let s = stats.get(id);
  if (!s) stats.set(id, (s = { blocked: 0, domains: new Map() }));
  const domain = request.hostname || request.domain || '?';
  const d = s.domains.get(domain) || { blocked: 0, allowed: 0 };
  if (blocked) { d.blocked++; s.blocked++; } else d.allowed++;
  s.domains.set(domain, d);
  events.emit('stats', id);
}

function resetStats(id) {
  stats.delete(id);
  events.emit('stats', id);
}

function statsFor(id) {
  const s = stats.get(id);
  if (!s) return { blocked: 0, domains: [] };
  const domains = [...s.domains].map(([domain, d]) => ({ domain, ...d }))
    .sort((a, b) => b.blocked - a.blocked || b.allowed - a.allowed);
  return { blocked: s.blocked, domains };
}

// ---- Ubah pengaturan per situs ----
// level: off | soft | medium | hard, atau null = ikuti tingkat global.
function setSiteLevel(siteOrUrl, level, ses) {
  const s = siteOf(siteOrUrl) || normalizeSite(siteOrUrl);
  if (!s) return Promise.resolve();
  // Dari sandbox privat: hanya sementara, tidak disimpan ke pengaturan.
  const temp = ses && privateOverrides.get(ses);
  keepBefore(s, null, temp && ses); // dipilih sendiri: tingkat lama tidak berlaku lagi
  if (temp) {
    temp.set(s, level && SITE_LEVELS.includes(level) ? level : null);
    return build();
  }
  const map = { ...siteLevels() };
  if (level && SITE_LEVELS.includes(level)) map[s] = level;
  else delete map[s];
  settings.set('siteLevels', map);
  return build(); // muat engine untuk tingkat yang baru dipakai, buang yang tidak dipakai
}

// Sakelar perisai. Tingkat khusus situs itu diingat, supaya kembali setelah dinyalakan lagi.
const levelsBefore = new WeakMap(); // session privat -> { situs: tingkat }
const beforeOf = (ses) => (ses ? levelsBefore.get(ses) : settings.get('siteLevelsBefore')) || {};
function keepBefore(s, level, ses) {
  const map = { ...beforeOf(ses) };
  if (!level && !map[s]) return;
  if (level) map[s] = level; else delete map[s];
  if (ses) levelsBefore.set(ses, map); else settings.set('siteLevelsBefore', map);
}
function toggleSite(pageUrl, ses) {
  const s = siteOf(pageUrl);
  if (!s) return Promise.resolve();
  const temp = ses && privateOverrides.has(ses) ? ses : null;
  if (isTrusted(pageUrl, ses)) return setSiteLevel(pageUrl, beforeOf(temp)[s] || null, ses);
  const own = ownLevel(s, ses);
  const done = setSiteLevel(pageUrl, 'off', ses);
  keepBefore(s, own, temp);
  return done;
}

function siteRules() {
  return Object.entries(siteLevels()).map(([s, level]) => ({ site: s, level })).sort((a, b) => a.site.localeCompare(b.site));
}

// ---- JavaScript mati per situs ----
// Situs di daftar ini mendapat CSP "script-src 'none'" pada dokumennya, jadi semua skrip (termasuk
// skrip di dalam halaman) tidak dijalankan. Sandbox privat: hanya sementara (di memori).
const jsOffPrivate = new WeakMap(); // session privat → Map(situs → mati?), mengalahkan pengaturan tersimpan
function jsOff(siteKey, ses) {
  if (!siteKey) return false;
  const temp = ses && jsOffPrivate.get(ses);
  if (temp?.has(siteKey)) return temp.get(siteKey);
  return (settings.get('jsOffSites') || []).includes(siteKey);
}
function setJsOff(pageUrl, off, ses) {
  const s = siteOf(pageUrl);
  if (!s) return;
  if (ses && privateOverrides.has(ses)) {
    if (!jsOffPrivate.has(ses)) jsOffPrivate.set(ses, new Map());
    jsOffPrivate.get(ses).set(s, !!off);
    return;
  }
  const list = new Set(settings.get('jsOffSites') || []);
  if (off) list.add(s); else list.delete(s);
  settings.set('jsOffSites', [...list].sort());
}
const jsOffSites = () => settings.get('jsOffSites') || [];

function shieldState(pageUrl, webContentsId, ses) {
  const s = siteOf(pageUrl);
  const own = s ? ownLevel(s, ses) : null;
  const effective = own || globalLevel();
  return {
    available: engines.size > 0 && !!s,
    site: s,
    on: effective !== 'off',
    siteLevel: own,                 // null = ikuti global
    levelId: effective,             // tingkat yang berlaku di situs ini
    level: effective === 'off' ? t('Mati') : t(LEVELS[effective].name),
    globalLevel: globalLevel(),
    globalName: t(LEVELS[globalLevel()].name),
    blocked: statsFor(webContentsId).blocked,
    temporary: !!(ses && privateOverrides.has(ses)), // sandbox privat: pengaturan situs hanya sementara
    jsOff: jsOff(s, ses),
  };
}

// ---- Pengaturan dari halaman Settings ----
function catalog() {
  const enabled = enabledIds();
  return LISTS.map((l) => {
    let updatedAt = null;
    try { updatedAt = fs.statSync(fileOf(l.id + '.txt')).mtimeMs; } catch { /* belum diunduh */ }
    return { id: l.id, name: l.name, group: t(l.group), desc: t(l.desc), url: l.url, enabled: enabled.includes(l.id), updatedAt };
  });
}

function levels() {
  const current = mode();
  return {
    current: current.level,
    css: current.css,
    scripts: current.scripts,
    options: Object.entries(LEVELS).map(([id, l]) => ({ id, name: t(l.name), desc: t(l.desc), lists: l.lists || null, css: l.css, scripts: l.scripts })),
  };
}

// level: soft | medium | hard | custom. custom: { lists, css, scripts } untuk mode Custom.
function setLevel(level, custom) {
  if (!LEVELS[level]) return build();
  settings.set('adblockLevel', level);
  if (level === 'custom' && custom) {
    settings.set('filterLists', LISTS.map((l) => l.id).filter((id) => (custom.lists || []).includes(id)));
    settings.set('customCss', !!custom.css);
    settings.set('customScripts', !!custom.scripts);
  }
  return build();
}

function setCustomFilters(text) {
  settings.set('customFilters', String(text));
  return build();
}

// Dari pemilih elemen: sembunyikan elemen ini di host tersebut. Di sandbox privat hanya sampai sandbox-nya ditutup.
function addElementFilter(host, selector, ses) {
  if (ses && privateOverrides.has(ses)) {
    privateHides.set(ses, [...(privateHides.get(ses) || []), `${host}##${selector}`]);
    return Promise.resolve();
  }
  const current = (settings.get('customFilters') || '').replace(/\s+$/, '');
  settings.set('customFilters', (current ? current + '\n' : '') + `${host}##${selector}`);
  return build();
}

async function init(ses) {
  session = ses;
  // Pindahkan "situs tepercaya" versi lama ke pengaturan per situs.
  const legacy = settings.get('adblockOff') || [];
  if (legacy.length) {
    const map = { ...siteLevels() };
    for (const s of legacy) map[s] ??= 'off';
    settings.set('siteLevels', map);
    settings.set('adblockOff', []);
  }
  if (process.env.CELL_ADBLOCK === '0') { attachBasic(ses); return; } // saklar pengembangan untuk debugging
  ({ ElectronBlocker, Request } = await import('@ghostery/adblocker-electron'));
  attach(ses);
  setInterval(refreshIfOld, 6 * 60 * 60 * 1000).unref(); // Cell yang dibiarkan terbuka berhari-hari
  await build();
}

// Ada daftar yang sudah lewat umurnya: susun ulang, yang lama diunduh lagi (cached()).
function refreshIfOld() {
  const ids = new Set(levelsInUse().flatMap((l) => configFor(l).lists));
  const old = [...ids].some((id) => { try { return Date.now() - fs.statSync(fileOf(id + '.txt')).mtimeMs >= MAX_AGE; } catch { return true; } });
  return old ? build() : null;
}

module.exports = {
  usable, hiddenCss, ownCss, isPopupAd, refreshIfOld,
  init, attachSession, build, events, statusOf: () => status,
  catalog, levels, setLevel, setCustomFilters, addElementFilter,
  customFilters: () => settings.get('customFilters') || '',
  siteRules, setSiteLevel, toggleSite, isTrusted, levelFor, markPrivate, forgetPrivate, setJsOff, jsOffSites,
  shieldState, statsFor, resetStats,
};
