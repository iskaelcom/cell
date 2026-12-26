// Impor markah & riwayat dari browser lain, ekspor markah ke HTML, dan backup/pulihkan data Cell.
// Semua dibaca langsung dari file di Mac ini; tidak ada yang dikirim ke mana pun.
const { app } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const settings = require('./settings');
const bookmarks = require('./bookmarks');
const history = require('./history');

const HOME = os.homedir();
const HISTORY_LIMIT = 5000; // kunjungan terbaru yang diimpor

// Browser berbasis Chromium (format file sama dengan Chrome): folder profil per sistem operasi.
function chromiumDirs() {
  if (process.platform === 'win32') {
    const LOCAL = process.env.LOCALAPPDATA || path.join(HOME, 'AppData', 'Local');
    // Arc di Windows terpasang lewat Microsoft Store: folder paketnya diakhiri kode acak.
    let arc = null;
    try {
      const pkg = fs.readdirSync(path.join(LOCAL, 'Packages')).find((d) => d.startsWith('TheBrowserCompany.Arc'));
      if (pkg) arc = path.join(LOCAL, 'Packages', pkg, 'LocalCache', 'Local', 'Arc', 'User Data');
    } catch { /* tidak ada */ }
    return [
      { id: 'chrome', name: 'Chrome', dir: path.join(LOCAL, 'Google', 'Chrome', 'User Data') },
      { id: 'brave', name: 'Brave', dir: path.join(LOCAL, 'BraveSoftware', 'Brave-Browser', 'User Data') },
      { id: 'edge', name: 'Edge', dir: path.join(LOCAL, 'Microsoft', 'Edge', 'User Data') },
      ...(arc ? [{ id: 'arc', name: 'Arc', dir: arc }] : []),
    ];
  }
  if (process.platform === 'linux') {
    const CONFIG = process.env.XDG_CONFIG_HOME || path.join(HOME, '.config');
    return [
      { id: 'chrome', name: 'Chrome', dir: path.join(CONFIG, 'google-chrome') },
      { id: 'brave', name: 'Brave', dir: path.join(CONFIG, 'BraveSoftware', 'Brave-Browser') },
      { id: 'edge', name: 'Edge', dir: path.join(CONFIG, 'microsoft-edge') },
    ];
  }
  const APP_SUPPORT = path.join(HOME, 'Library', 'Application Support');
  return [
    { id: 'chrome', name: 'Chrome', dir: path.join(APP_SUPPORT, 'Google', 'Chrome') },
    { id: 'brave', name: 'Brave', dir: path.join(APP_SUPPORT, 'BraveSoftware', 'Brave-Browser') },
    { id: 'edge', name: 'Edge', dir: path.join(APP_SUPPORT, 'Microsoft Edge') },
    { id: 'arc', name: 'Arc', dir: path.join(APP_SUPPORT, 'Arc', 'User Data') },
  ];
}
// Safari hanya ada di Mac.
const SAFARI_DIR = process.platform === 'darwin' ? path.join(HOME, 'Library', 'Safari') : null;

// ---- Daftar sumber yang ditemukan ----
function chromiumProfiles(b) {
  if (!fs.existsSync(b.dir)) return [];
  let names = {};
  try { names = JSON.parse(fs.readFileSync(path.join(b.dir, 'Local State'), 'utf8')).profile?.info_cache || {}; } catch { /* tanpa nama profil */ }
  return fs.readdirSync(b.dir)
    .filter((d) => d === 'Default' || /^Profile \d+$/.test(d))
    .filter((d) => ['Bookmarks', 'History'].some((f) => fs.existsSync(path.join(b.dir, d, f))))
    .map((d) => ({ id: `${b.id}:${d}`, label: `${b.name} — ${names[d]?.name || d}`, browser: b.name }))
    .sort((x, y) => x.label.localeCompare(y.label));
}

function sources() {
  const list = chromiumDirs().flatMap(chromiumProfiles);
  if (SAFARI_DIR && fs.existsSync(SAFARI_DIR)) list.push({ id: 'safari', label: 'Safari', browser: 'Safari' });
  return list;
}

// ---- Chromium ----
function chromiumPaths(id) {
  const [bid, profile] = id.split(':');
  const b = chromiumDirs().find((x) => x.id === bid);
  if (!b || !/^(Default|Profile \d+)$/.test(profile || '')) throw new Error('sumber tidak dikenal');
  return { browser: b.name, dir: path.join(b.dir, profile) };
}

// Pohon markah: { title, url } atau { title, children: [...] }
function chromiumBookmarks(dir) {
  const file = path.join(dir, 'Bookmarks');
  if (!fs.existsSync(file)) return [];
  const roots = JSON.parse(fs.readFileSync(file, 'utf8')).roots || {};
  const node = (n) => (n.type === 'folder'
    ? { title: n.name || 'Folder', children: (n.children || []).map(node) }
    : { title: n.name || n.url, url: n.url });
  const labels = { bookmark_bar: 'Bilah Markah', other: 'Markah Lain', synced: 'Markah Seluler' };
  return Object.entries(labels)
    .filter(([k]) => roots[k]?.children?.length)
    .map(([k, title]) => ({ title, children: roots[k].children.map(node) }));
}

// Database riwayat dikunci selama browsernya terbuka: salin dulu ke folder sementara.
function withDbCopy(file, fn) {
  if (!fs.existsSync(file)) return [];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cell-import-'));
  const copy = path.join(tmp, 'db');
  try {
    try {
      fs.copyFileSync(file, copy);
      for (const ext of ['-wal', '-shm']) if (fs.existsSync(file + ext)) fs.copyFileSync(file + ext, copy + ext);
    } catch (e) {
      // Windows mengunci file riwayat selama browsernya terbuka (macOS tidak).
      if (/EBUSY|EPERM|EACCES/.test(e.code || '')) throw new Error('Riwayat sedang dipakai browser itu. Tutup browsernya dulu, lalu coba lagi.');
      throw e;
    }
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(copy, { readOnly: true });
    try { return fn(db); } finally { db.close(); }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function chromiumHistory(dir) {
  return withDbCopy(path.join(dir, 'History'), (db) => db.prepare(
    // visit_time = mikrodetik sejak 1601 (terlalu besar untuk angka JavaScript) → dikonversi ke milidetik Unix di SQLite.
    'SELECT u.url AS url, u.title AS title, (v.visit_time / 1000 - 11644473600000) AS t FROM visits v JOIN urls u ON u.id = v.url ORDER BY v.visit_time DESC LIMIT ?',
  ).all(HISTORY_LIMIT).map((r) => ({ url: r.url, title: r.title || '', visitedAt: Number(r.t) })));
}

// ---- Safari ----
// Bookmarks.plist (biner) → XML lewat plutil bawaan macOS, lalu diurai sederhana.
function parsePlistXml(xml) {
  // Mulai dari isi <plist ...> (tag pembuka punya atribut, <?xml?> & <!DOCTYPE> dilewati).
  const start = xml.indexOf('<plist');
  if (start !== -1) xml = xml.slice(xml.indexOf('>', start) + 1);
  const tokens = xml.match(/<\/?[a-z]+\s*\/?>|[^<]+/gi) || [];
  let i = 0;
  const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const text = (tag) => { let s = ''; while (i < tokens.length && tokens[i] !== `</${tag}>`) s += tokens[i++]; i++; return unescape(s); };
  function value() {
    while (i < tokens.length && !tokens[i].startsWith('<')) i++; // spasi
    const tok = tokens[i++];
    if (!tok) return null;
    if (tok === '<dict>') {
      const o = {};
      for (;;) {
        while (i < tokens.length && !tokens[i].startsWith('<')) i++;
        if (tokens[i] === '</dict>') { i++; return o; }
        i++; // <key>
        const k = text('key');
        o[k] = value();
      }
    }
    if (tok === '<array>') {
      const a = [];
      for (;;) {
        while (i < tokens.length && !tokens[i].startsWith('<')) i++;
        if (tokens[i] === '</array>') { i++; return a; }
        a.push(value());
      }
    }
    if (tok === '<dict/>') return {};
    if (tok === '<array/>') return [];
    if (/^<(string|key|data|date)\/>$/.test(tok)) return '';
    if (tok === '<true/>') return true;
    if (tok === '<false/>') return false;
    const m = tok.match(/^<([a-z]+)>$/i);
    return m ? text(m[1]) : null; // string, integer, real, date, data → teks
  }
  return value();
}

const safariDenied = (e) => /EPERM|EACCES|Operation not permitted|not permitted/i.test(String(e?.message || e));
const FULL_DISK = 'Safari mengunci datanya. Izinkan Cell di Pengaturan Sistem → Privasi & Keamanan → Akses Disk Penuh, lalu coba lagi. Atau ekspor markah dari Safari (Berkas → Ekspor → Markah) dan impor file HTML-nya.';

function safariBookmarks() {
  // Baca sendiri dulu: tanpa Akses Disk Penuh macOS menolak dengan EPERM (pesan yang jelas untuk pengguna).
  let raw;
  try { raw = fs.readFileSync(path.join(SAFARI_DIR, 'Bookmarks.plist')); }
  catch (e) { throw new Error(safariDenied(e) ? FULL_DISK : `Gagal membaca markah Safari: ${e.message}`); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cell-import-'));
  let xml;
  try {
    const copy = path.join(tmp, 'Bookmarks.plist');
    fs.writeFileSync(copy, raw);
    xml = execFileSync('/usr/bin/plutil', ['-convert', 'xml1', '-o', '-', copy], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error(`Gagal membaca markah Safari: ${e.message}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const root = parsePlistXml(xml) || {};
  const node = (n) => {
    if (n.WebBookmarkType === 'WebBookmarkTypeLeaf') return n.URLString ? { title: n.URIDictionary?.title || n.URLString, url: n.URLString } : null;
    if (n.WebBookmarkType === 'WebBookmarkTypeList') return { title: n.Title || 'Folder', children: (n.Children || []).map(node).filter(Boolean) };
    return null;
  };
  const labels = { BookmarksBar: 'Bilah Favorit', BookmarksMenu: 'Menu Markah', 'com.apple.ReadingList': 'Daftar Bacaan' };
  return (root.Children || []).map(node).filter((f) => f?.children?.length).map((f) => ({ ...f, title: labels[f.title] || f.title }));
}

function safariHistory() {
  try {
    return withDbCopy(path.join(SAFARI_DIR, 'History.db'), (db) => db.prepare(
      'SELECT i.url AS url, v.title AS title, v.visit_time AS t FROM history_visits v JOIN history_items i ON i.id = v.history_item ORDER BY v.visit_time DESC LIMIT ?',
    ).all(HISTORY_LIMIT).map((r) => ({ url: r.url, title: r.title || '', visitedAt: Math.round((Number(r.t) + 978307200) * 1000) }))); // detik sejak 2001
  } catch (e) {
    throw new Error(safariDenied(e) ? FULL_DISK : `Gagal membaca riwayat Safari: ${e.message}`);
  }
}

// ---- File HTML markah (format Netscape, diekspor semua browser) ----
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
function parseBookmarksHtml(html) {
  const root = { children: [] };
  const stack = [root];
  let pending = null; // folder dari <H3> yang menunggu <DL> isinya
  const re = /<DT><H3[^>]*>([\s\S]*?)<\/H3>|<DT><A\s+([^>]*)>([\s\S]*?)<\/A>|<DL>|<\/DL>/gi;
  for (let m; (m = re.exec(html));) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) { pending = { title: decode(m[1].trim()) || 'Folder', children: [] }; top.children.push(pending); }
    else if (m[2] !== undefined) {
      const href = /HREF="([^"]*)"/i.exec(m[2])?.[1];
      if (href) top.children.push({ title: decode(m[3].trim()) || decode(href), url: decode(href) });
    } else if (/^<DL>$/i.test(m[0])) { if (pending) { stack.push(pending); pending = null; } }
    else if (stack.length > 1) stack.pop();
  }
  return root.children;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function bookmarksHtml() {
  const secs = (ms) => Math.round((ms || Date.now()) / 1000);
  const walk = (folderId, indent) => bookmarks.contents(folderId).map((x) => (x.type === 'folder'
    ? `${indent}<DT><H3 ADD_DATE="${secs(x.addedAt)}">${esc(x.title)}</H3>\n${indent}<DL><p>\n${walk(x.id, indent + '    ')}${indent}</DL><p>\n`
    : `${indent}<DT><A HREF="${esc(x.url)}" ADD_DATE="${secs(x.addedAt)}">${esc(x.title)}</A>\n`)).join('');
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>Bookmarks</TITLE>\n<H1>Markah Cell</H1>\n<DL><p>\n${walk(null, '    ')}</DL><p>\n`;
}

// ---- Impor ----
// what: { bookmarks, history }. Markah masuk ke folder baru "Dari <browser>", alamat yang sudah ada dilewati.
function importFrom(sourceId, what) {
  let browser, tree = [], visits = [];
  if (sourceId === 'safari') {
    browser = 'Safari';
    if (what.bookmarks) tree = safariBookmarks();
    if (what.history) visits = safariHistory();
  } else {
    const p = chromiumPaths(sourceId);
    browser = p.browser;
    if (what.bookmarks) tree = chromiumBookmarks(p.dir);
    if (what.history) visits = chromiumHistory(p.dir);
  }
  return {
    bookmarks: tree.length ? bookmarks.importTree(tree, `Dari ${browser}`) : 0,
    history: visits.length ? history.importEntries(visits) : 0,
  };
}

function importHtmlFile(file) {
  const tree = parseBookmarksHtml(fs.readFileSync(file, 'utf8'));
  return { bookmarks: tree.length ? bookmarks.importTree(tree, `Impor ${path.basename(file).replace(/\.html?$/i, '')}`) : 0, history: 0 };
}

// ---- Backup & pulihkan ----
const SECRET_KEYS = ['privateLockHash']; // tidak pernah ikut backup
function backupData({ includeHistory }) {
  bookmarks.flush?.();
  require('./reading-list').flush();
  history.flush();
  require('./site-notes').flush();
  require('./highlights').flush();
  const s = { ...(settings.read('settings.json') || {}) };
  for (const k of SECRET_KEYS) delete s[k];
  return {
    app: 'Cell', format: 1, version: app.getVersion(), createdAt: new Date().toISOString(),
    settings: s,
    bookmarks: settings.read('bookmarks.json') || [],
    newtabWidgets: settings.read('newtab-widgets.json') || null,
    newtabBgImage: require('./newtab-bg').backup(),
    readingList: settings.read('reading-list.json') || [],
    poles: settings.read('poles.json') || {},
    siteNotes: settings.read('site-notes.json') || {},
    highlights: settings.read('highlights.json') || {},
    macros: require('./macros').backup(), // tanpa isi kolom kata sandi
    ...(includeHistory ? { history: settings.read('history.json') || [] } : {}),
  };
}

function checkBackup(data) {
  if (!data || data.app !== 'Cell' || typeof data.format !== 'number' || data.format > 1) throw new Error('File ini bukan backup Cell yang dikenali.');
  return {
    createdAt: data.createdAt, version: data.version,
    bookmarks: (data.bookmarks || []).filter((x) => x.type !== 'folder').length,
    history: Array.isArray(data.history) ? data.history.length : null,
  };
}

// Menimpa data Cell dengan isi backup (password kunci privat yang ada tetap dipakai). Perlu buka ulang Cell.
function restoreData(data) {
  checkBackup(data);
  const current = settings.read('settings.json') || {};
  const next = { ...(data.settings || {}) };
  for (const k of SECRET_KEYS) { delete next[k]; if (current[k] !== undefined) next[k] = current[k]; }
  const bgImage = require('./newtab-bg').fromBackup(data.newtabBgImage);
  if (next.newtabBg) next.newtabBg = { ...next.newtabBg, image: bgImage };
  settings.write('settings.json', next);
  settings.write('bookmarks.json', Array.isArray(data.bookmarks) ? data.bookmarks : []);
  if (data.newtabWidgets) settings.write('newtab-widgets.json', data.newtabWidgets);
  if (Array.isArray(data.readingList)) settings.write('reading-list.json', data.readingList);
  if (data.poles && typeof data.poles === 'object') settings.write('poles.json', data.poles);
  // Backup lama belum berisi catatan situs & macro: yang ada sekarang dibiarkan.
  if (data.siteNotes && typeof data.siteNotes === 'object') settings.write('site-notes.json', require('./site-notes').fromBackup(data.siteNotes));
  if (data.highlights && typeof data.highlights === 'object') settings.write('highlights.json', require('./highlights').fromBackup(data.highlights));
  if (Array.isArray(data.macros)) settings.write('macros.json', require('./macros').fromBackup(data.macros));
  if (Array.isArray(data.history)) settings.write('history.json', data.history);
}

module.exports = { sources, importFrom, importHtmlFile, bookmarksHtml, backupData, checkBackup, restoreData, parseBookmarksHtml, parsePlistXml };
