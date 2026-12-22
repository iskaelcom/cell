// Riwayat download: mencatat setiap download (progres, selesai, gagal) dan menyimpannya
// ke downloads.json supaya tetap ada setelah Cell ditutup.
const { app, Notification, shell, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const settings = require('./settings');
const { t } = require('./i18n');

const MAX_ITEMS = 300;

// Folder unduhan pilihan pengguna; kalau tidak ada (misalnya disk eksternal dicabut), pakai Downloads.
function downloadDir() {
  const chosen = settings.get('downloadDir');
  if (chosen && fs.existsSync(chosen)) return chosen;
  return app.getPath('downloads');
}
const events = new EventEmitter(); // 'changed'

let items = null;           // riwayat, terbaru di depan
const live = new Map();     // id -> DownloadItem yang masih berjalan
const reserved = new Set(); // path yang sedang dipakai download aktif
const askFor = new Set();   // URL yang download berikutnya lewat dialog "Simpan Sebagai…"
let saveTimer = null;
let emitTimer = null;

function load() {
  if (items) return items;
  items = (settings.read('downloads.json') || []).map((d) =>
    // Download yang masih berjalan saat Cell ditutup dianggap terputus.
    (d.state === 'progressing' ? { ...d, state: 'interrupted' } : d));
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

function askWhereToSave(url) {
  askFor.add(url);
}

// ephemeral: session privat — unduhan tampil selama Cell terbuka, tapi tidak disimpan ke disk.
function track(ses, { ephemeral = false } = {}) {
  ses.on('will-download', (_e, item, webContents) => {
    const dir = downloadDir();
    const { name, ext } = path.parse(item.getFilename());
    // Nama unik, termasuk terhadap download lain yang masih berjalan (belum ada di disk).
    const taken = (f) => fs.existsSync(f) || reserved.has(f);
    let target = path.join(dir, name + ext);
    for (let i = 1; taken(target); i++) target = path.join(dir, `${name} (${i})${ext}`);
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
    live.set(entry.id, item);
    changed({ persist: true, now: true });

    item.on('updated', (_ev, state) => {
      entry.received = item.getReceivedBytes();
      entry.total = item.getTotalBytes();
      entry.paused = state === 'interrupted' ? false : item.isPaused();
      const chosen = item.getSavePath();
      if (chosen && chosen !== entry.path) { entry.path = chosen; entry.filename = path.basename(chosen); }
      changed();
    });

    item.once('done', (_ev, state) => {
      reserved.delete(target);
      live.delete(entry.id);
      const chosen = item.getSavePath();
      if (chosen) { entry.path = chosen; entry.filename = path.basename(chosen); }
      entry.received = item.getReceivedBytes();
      entry.total = item.getTotalBytes() || entry.received;
      entry.state = state; // completed | cancelled | interrupted
      entry.endedAt = Date.now();

      // Dialog "Simpan Sebagai…" dibatalkan: tidak perlu dicatat.
      if (state === 'cancelled' && !chosen) items = load().filter((d) => d.id !== entry.id);
      changed({ persist: true, now: true });

      if (state === 'cancelled') return;
      if (state === 'completed') unseen++;
      changed({ now: true });
      const n = new Notification({ title: t(state === 'completed' ? 'Download selesai' : 'Download gagal'), body: entry.filename });
      if (state === 'completed') n.on('click', () => shell.showItemInFolder(entry.path));
      n.show();
    });
  });
}

// ---- Untuk halaman Download dan toolbar ----
function list() {
  return load().map((d) => ({
    ...d,
    exists: d.state === 'completed' ? fs.existsSync(d.path) : undefined,
  }));
}

// Download yang selesai sejak popup terakhir dibuka (titik biru di ikon).
let unseen = 0;
function markSeen() { unseen = 0; changed({ now: true }); }

function summary() {
  const active = load().filter((d) => d.state === 'progressing');
  const total = active.reduce((n, d) => n + (d.total || 0), 0);
  const received = active.reduce((n, d) => n + (d.received || 0), 0);
  return {
    active: active.length,
    progress: active.length && total ? received / total : null,
    unseen,
  };
}

const find = (id) => load().find((d) => d.id === id);

function open(id) { const d = find(id); if (d && fs.existsSync(d.path)) shell.openPath(d.path); }
function reveal(id) { const d = find(id); if (d && fs.existsSync(d.path)) shell.showItemInFolder(d.path); }
function cancel(id) { live.get(id)?.cancel(); }
function retry(id) { const d = find(id); if (d) session.defaultSession.downloadURL(d.url); }

function remove(id) {
  live.get(id)?.cancel();
  items = load().filter((d) => d.id !== id);
  changed({ persist: true, now: true });
}

function clear() {
  // Download yang masih berjalan tetap di daftar.
  items = load().filter((d) => d.state === 'progressing');
  changed({ persist: true, now: true });
}

function openFolder() { shell.openPath(downloadDir()); }

module.exports = { flush, downloadDir, track, askWhereToSave, events, list, summary, markSeen, open, reveal, cancel, retry, remove, clear, openFolder };
