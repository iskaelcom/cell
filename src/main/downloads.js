// Riwayat download: mencatat setiap download (progres, selesai, gagal) dan menyimpannya
// ke downloads.json supaya tetap ada setelah Cell ditutup.
const { app, Notification, shell, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const settings = require('./settings');
const fileRisk = require('./file-risk');
const { t } = require('./i18n');

const MAX_ITEMS = 300;

// Folder unduhan pilihan pengguna; kalau tidak ada (misalnya disk eksternal dicabut), pakai Downloads.
function downloadDir() {
  const chosen = settings.get('downloadDir');
  if (chosen && fs.existsSync(chosen)) return chosen;
  return app.getPath('downloads');
}
// Folder per jenis berkas (opsional). null = ikut folder unduhan biasa.
const KINDS = {
  images: { name: 'Gambar', dir: 'pictures', mime: /^image\//, ext: /\.(jpe?g|png|gif|webp|avif|heic|svg|bmp|tiff?|ico)$/i },
  documents: { name: 'Dokumen', dir: 'documents', mime: /^(application\/(pdf|msword|rtf|epub|vnd\.(openxmlformats|oasis|ms-(excel|powerpoint|word)))|text\/(plain|csv|markdown))/, ext: /\.(pdf|docx?|xlsx?|pptx?|od[tsp]|rtf|txt|csv|md|epub|pages|numbers|key)$/i },
  video: { name: 'Video', dir: 'videos', mime: /^video\//, ext: /\.(mp4|mkv|mov|webm|avi|m4v)$/i },
  audio: { name: 'Audio', dir: 'music', mime: /^audio\//, ext: /\.(mp3|m4a|wav|flac|ogg|aac|opus)$/i },
  archives: { name: 'Arsip', dir: null, mime: /^application\/(zip|x-(7z|rar|tar|gzip)|gzip|vnd\.rar)/, ext: /\.(zip|rar|7z|tar|gz|tgz|xz|bz2)$/i },
};
// Nama berkas lebih bisa dipercaya daripada jenis yang disebut server.
const kindOf = (filename, mime) => { const all = Object.entries(KINDS); return (all.find(([, k]) => k.ext.test(filename)) || (path.extname(filename) ? null : all.find(([, k]) => k.mime.test(mime || ''))) || [])[0] || null; };
function kindDir(kind) {
  const own = (settings.get('downloadFolders') || {})[kind];
  const dir = own || (KINDS[kind].dir && app.getPath(KINDS[kind].dir));
  return dir || downloadDir();
}
function dirFor(filename, mime) {
  const kind = settings.get('downloadByType') === true ? kindOf(filename, mime) : null;
  if (!kind) return downloadDir();
  const dir = kindDir(kind);
  try { fs.accessSync(dir, fs.constants.W_OK); return dir; } catch { return downloadDir(); } // disknya dicabut, atau tidak diizinkan
}
const folders = () => Object.entries(KINDS).map(([id, k]) => ({ id, name: t(k.name), dir: kindDir(id), custom: !!(settings.get('downloadFolders') || {})[id] }));
function setFolder(kind, dir) {
  if (!Object.hasOwn(KINDS, kind)) return;
  const next = { ...(settings.get('downloadFolders') || {}) };
  if (dir) next[kind] = dir; else delete next[kind];
  settings.set('downloadFolders', next);
}
const events = new EventEmitter(); // 'changed'

let items = null;           // riwayat, terbaru di depan
const live = new Map();     // id -> DownloadItem yang masih berjalan
const reserved = new Set(); // path yang sedang dipakai download aktif
const sessions = new Map(); // id -> session asalnya (unduhan privat diulang di session privat)
const resuming = new Map(); // path -> catatan yang sedang dilanjutkan setelah Cell dibuka lagi
const askFor = new Set();   // URL yang download berikutnya lewat dialog "Simpan Sebagai…"
let saveTimer = null;
let emitTimer = null;

function load() {
  if (items) return items;
  items = (settings.read('downloads.json') || []).map((d) =>
    // Download yang masih berjalan saat Cell ditutup dianggap terputus.
    (d.state === 'progressing' ? { ...d, state: 'interrupted', paused: false, broken: false } : d));
  return items;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => settings.write('downloads.json', load().filter((d) => !d.ephemeral).slice(0, MAX_ITEMS)), 500);
}

// Tulis ke disk sekarang juga (misalnya sebelum Cell keluar), tanpa menunggu jeda.
function flush() {
  clearTimeout(saveTimer);
  settings.write('downloads.json', load().filter((d) => !d.ephemeral).slice(0, MAX_ITEMS));
}

function changed({ persist = false, now = false } = {}) {
  if (persist) save();
  if (now) { clearTimeout(emitTimer); emitTimer = null; events.emit('changed'); return; }
  if (emitTimer) return;
  emitTimer = setTimeout(() => { emitTimer = null; events.emit('changed'); }, 250);
}

// Nama unik, termasuk terhadap download lain yang masih berjalan (belum ada di disk).
function freeName(dir, filename) {
  const { name, ext } = path.parse(filename);
  const taken = (f) => fs.existsSync(f) || reserved.has(f);
  let target = path.join(dir, name + ext);
  for (let i = 1; taken(target); i++) target = path.join(dir, `${name} (${i})${ext}`);
  return target;
}

function askWhereToSave(url) {
  askFor.add(url);
}

// ephemeral: session privat — unduhan tampil selama Cell terbuka, tapi tidak disimpan ke disk.
function track(ses, { ephemeral = false } = {}) {
  ses.on('will-download', (_e, item, webContents) => {
    // Lanjutan dari unduhan yang terputus saat Cell ditutup: pakai catatan & file yang sama.
    const again = resuming.get(item.getSavePath());
    if (again) {
      resuming.delete(again.path);
      Object.assign(again, { state: 'progressing', paused: false, broken: false, endedAt: null });
      delete again.part;
      reserved.add(again.path);
      follow(ses, item, again);
      item.resume();
      return;
    }
    const dir = dirFor(item.getFilename(), item.getMimeType());
    const target = freeName(dir, item.getFilename());
    reserved.add(target);

    if (askFor.delete(item.getURL()) || settings.get('askWhereToSave')) item.setSaveDialogOptions({ title: t('Simpan'), defaultPath: target });
    else item.setSavePath(target);

    let page = null;
    try { page = webContents?.getURL() || null; } catch { /* tab sudah ditutup */ }
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      url: item.getURL(),
      page,
      filename: path.basename(target),
      path: target,
      mime: item.getMimeType(),
      total: item.getTotalBytes(),
      received: 0,
      state: 'progressing',
      startedAt: Date.now(),
      endedAt: null,
    };
    if (ephemeral) entry.ephemeral = true;
    load().unshift(entry);
    follow(ses, item, entry);
  });
}

// Ikuti jalannya satu unduhan sampai selesai.
function follow(ses, item, entry) {
  const target = entry.path;
  live.set(entry.id, item);
  sessions.set(entry.id, ses);
  changed({ persist: true, now: true });

  item.on('updated', (_ev, state) => {
    entry.received = item.getReceivedBytes();
    entry.total = item.getTotalBytes();
    entry.broken = state === 'interrupted'; // koneksi putus, masih bisa dilanjutkan
    entry.paused = !entry.broken && item.isPaused();
    const chosen = item.getSavePath();
    if (chosen && chosen !== entry.path) { entry.path = chosen; entry.filename = path.basename(chosen); }
    changed();
  });

  item.once('done', (_ev, state) => {
    if (!live.has(entry.id)) return; // Cell sedang ditutup
    reserved.delete(target);
    live.delete(entry.id);
    const chosen = item.getSavePath();
    if (chosen) { entry.path = chosen; entry.filename = path.basename(chosen); }
    entry.received = item.getReceivedBytes();
    entry.total = item.getTotalBytes() || entry.received;
    entry.paused = entry.broken = false;
    entry.state = state; // completed | cancelled | interrupted
    entry.endedAt = Date.now();
    if (state === 'completed' && fileRisk.inspectFile(entry.path, entry.filename)?.kind === 'disguise') entry.disguise = true;

    // Dialog "Simpan Sebagai…" dibatalkan: tidak perlu dicatat.
    if (state === 'cancelled' && !chosen) items = load().filter((d) => d.id !== entry.id);
    changed({ persist: true, now: true });

    if (state === 'cancelled') return;
    if (state === 'completed') unseen++;
    changed({ now: true });
    const n = new Notification({ title: t(entry.disguise ? 'Hati-hati, file ini menyamar' : state === 'completed' ? 'Download selesai' : 'Download gagal'), body: fileRisk.shown(entry.filename) });
    if (state === 'completed') { n.on('click', () => shell.showItemInFolder(entry.path)); app.dock?.downloadFinished(entry.path); }
    n.show();
  });
}

// File yang dibuat Cell sendiri (halaman untuk offline): masuk daftar unduhan sebagai selesai.
// size: untuk folder (unduh semua gambar), jumlah ukuran isinya.
function addSaved({ path: file, url, mime, ephemeral, title, size = fs.statSync(file).size }) {
  const now = Date.now();
  load().unshift({
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`, url, page: url, filename: path.basename(file), path: file, mime,
    total: size, received: size, state: 'completed', startedAt: now, endedAt: now, ...(ephemeral ? { ephemeral: true } : {}),
  });
  unseen++;
  changed({ persist: true, now: true });
  const n = new Notification({ title, body: path.basename(file) });
  n.on('click', () => shell.showItemInFolder(file));
  n.show();
  app.dock?.downloadFinished(file);
}

// ---- Jeda & lanjutkan ----
function pause(id) {
  const item = live.get(id);
  if (!item || item.isPaused()) return;
  item.pause();
  Object.assign(find(id), { paused: true, broken: false });
  changed({ now: true });
}

function resume(id) {
  const d = find(id);
  const item = live.get(id);
  if (item) {
    if (!item.isPaused() && !item.canResume()) return;
    item.resume();
    Object.assign(d, { paused: false, broken: false });
    changed({ now: true });
    return;
  }
  if (!d?.part) return;
  const { file, offset, urlChain, eTag, lastModified, startTime } = d.part;
  if (!fs.existsSync(file) || fs.statSync(file).size < offset) { dropPart(d); retry(id); return; } // filenya hilang: ulang dari awal
  try {
    if (fs.existsSync(d.path) || reserved.has(d.path)) d.path = freeName(path.dirname(d.path), d.filename);
    d.filename = path.basename(d.path);
    fs.truncateSync(file, offset);
    fs.renameSync(file, d.path);
  } catch { dropPart(d); retry(id); return; }
  resuming.set(d.path, d);
  // Server memeriksa eTag/lastModified: kalau filenya sudah berganti, unduhan mulai lagi dari nol.
  session.defaultSession.createInterruptedDownload({ path: d.path, urlChain, mimeType: d.mime || undefined, offset, length: d.total, eTag, lastModified, startTime });
}

// File setengah jadi milik unduhan yang terputus.
function dropPart(d) {
  if (!d?.part) return;
  try { fs.rmSync(d.part.file, { force: true }); } catch { /* disknya dicabut */ }
  delete d.part;
}

// Cell ditutup: Electron menghapus file yang belum selesai, jadi simpan dulu dengan nama lain supaya bisa dilanjutkan.
app.on('will-quit', () => {
  const forget = settings.get('clearOnExit')?.downloads === true; // "Hapus daftar unduhan saat ditutup"
  for (const [id, item] of live) {
    const d = find(id);
    const received = item.getReceivedBytes();
    if (forget) { items = load().filter((x) => x.id !== id); continue; }
    if (!d || d.ephemeral || !received || !item.getTotalBytes() || !/^https?:/.test(item.getURL())) continue;
    try {
      item.pause();
      const file = `${d.path}.cellpart`;
      fs.rmSync(file, { force: true });
      try { fs.linkSync(d.path, file); } catch { fs.renameSync(d.path, file); } // disk tanpa hard link (exFAT)
      d.part = { file, offset: Math.min(received, fs.statSync(file).size), urlChain: item.getURLChain(), eTag: item.getETag(), lastModified: item.getLastModifiedTime(), startTime: item.getStartTime() };
      Object.assign(d, { received: d.part.offset, total: item.getTotalBytes() });
    } catch { /* tidak bisa disimpan: nanti diulang dari awal */ }
    Object.assign(d, { state: 'interrupted', paused: false, broken: false });
  }
  if (live.size) flush();
  live.clear(); // pembatalan oleh Electron sesudah ini tidak dicatat
});

// ---- Untuk halaman Download dan toolbar ----
function list() {
  return load().map(({ part, ...d }) => ({
    ...d,
    resumable: !!part || !!d.paused || !!d.broken,
    filename: fileRisk.shown(d.filename),
    disguise: d.disguise || fileRisk.inspect(d.filename)?.kind === 'disguise',
    exists: d.state === 'completed' ? fs.existsSync(d.path) : undefined,
  }));
}

// Download yang selesai sejak popup terakhir dibuka (titik biru di ikon).
let unseen = 0;
function markSeen() { unseen = 0; changed({ now: true }); }

function summary() {
  const active = load().filter((d) => d.state === 'progressing' && !d.paused && !d.broken); // yang dijeda tidak dihitung berjalan
  const sized = active.filter((d) => d.total > 0); // yang ukurannya tidak diketahui tidak ikut dihitung
  const total = sized.reduce((n, d) => n + d.total, 0);
  const received = sized.reduce((n, d) => n + (d.received || 0), 0);
  return {
    active: active.length,
    progress: active.length && total ? received / total : null,
    unseen,
  };
}

const find = (id) => load().find((d) => d.id === id);

function open(id, win = null) { const d = find(id); if (d && fs.existsSync(d.path)) fileRisk.open(win, d); } // yang berisiko ditanya dulu
function reveal(id) { const d = find(id); if (d && fs.existsSync(d.path)) shell.showItemInFolder(d.path); }
function cancel(id) { live.get(id)?.cancel(); }
function retry(id) { const d = find(id); if (d) (sessions.get(id) || session.defaultSession).downloadURL(d.url); }

function remove(id) {
  live.get(id)?.cancel();
  dropPart(find(id));
  items = load().filter((d) => d.id !== id);
  changed({ persist: true, now: true });
}

function clear() {
  // Download yang masih berjalan tetap di daftar.
  for (const d of load()) if (d.state !== 'progressing') dropPart(d);
  items = load().filter((d) => d.state === 'progressing');
  changed({ persist: true, now: true });
}

function openFolder() { shell.openPath(downloadDir()); }

module.exports = { flush, downloadDir, dirFor, kindDir, folders, setFolder, freeName, addSaved, track, askWhereToSave, events, list, summary, markSeen, open, reveal, pause, resume, cancel, retry, remove, clear, openFolder };
