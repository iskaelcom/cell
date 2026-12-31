// Thumbnail hasil screenshot yang melayang di kanan atas (seperti iPhone/macOS):
// klik = buka gambar, seret = kirim file ke aplikasi lain, × = tutup. Hilang sendiri setelah 5 detik
// (ditahan selama kursor di atasnya).
const { WebContentsView, ipcMain, shell, Menu } = require('electron');
const path = require('path');
const imageSearch = require('./image-search');

const WIDTH = 220;
// Ruang transparan di sekitar kartu supaya bayangannya tidak terpotong (atas, samping, bawah).
const PAD = { top: 12, side: 24, bottom: 32 };
const MARGIN = 14; // jarak kartu dari tepi kanan jendela
const SHOW_FOR = 5000;
const thumbs = new Map(); // win → { view, file, timer }

function close(win) {
  const t = thumbs.get(win);
  if (!t) return;
  thumbs.delete(win);
  clearTimeout(t.timer);
  if (!win.isDestroyed()) win.contentView.removeChildView(t.view);
  if (!t.view.webContents.isDestroyed()) t.view.webContents.close();
}

function schedule(win, t) {
  clearTimeout(t.timer);
  t.timer = setTimeout(() => {
    if (t.view.webContents.isDestroyed()) return;
    t.view.webContents.send('thumb:leave'); // animasi keluar, lalu tutup
    setTimeout(() => { if (thumbs.get(win) === t) close(win); }, 350);
  }, SHOW_FOR);
}

// win: jendela; file: path PNG; original: { png, scale } tanpa bingkai (untuk Coret); image: nativeImage hasil screenshot; top: tinggi toolbar.
// onSearch(png, mesin): cari gambar tanpa bingkainya di mesin pencari pilihan.
// pending: gambar masih disimpan (seluruh halaman): tampil dulu, klik/seret aktif setelah ready().
function show(win, { file, original = null, image, top, full, pending = false, onSearch = null }) {
  close(win);
  const size = image.getSize();
  // Thumbnail: lebar tetap, tinggi mengikuti gambar (seluruh halaman dibatasi, bagian atasnya saja).
  const ratio = Math.min(size.height / size.width, 1.4);
  const height = Math.round(WIDTH * ratio) + 36; // + baris tombol
  const small = image.crop({ x: 0, y: 0, width: size.width, height: Math.round(size.width * ratio) }).resize({ width: WIDTH * 2 });
  const view = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, '../preload/thumb.js'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  view.setBackgroundColor('#00000000');
  const t = { view, file, original, onSearch, timer: null, icon: image.resize({ width: 128 }), pending, loaded: false };
  thumbs.set(win, t);
  const { width } = win.getContentBounds();
  view.setBounds({ x: width - WIDTH - PAD.side - MARGIN, y: top, width: WIDTH + PAD.side * 2, height: height + PAD.top + PAD.bottom });
  win.contentView.addChildView(view);
  view.webContents.loadFile(path.join(__dirname, '../renderer/thumb.html'));
  view.webContents.once('did-finish-load', () => {
    t.loaded = true;
    view.webContents.send('thumb:show', { src: small.toDataURL(), name: file ? path.basename(file) : '', full, pending: t.pending, search: imageSearch.button() });
    if (!t.pending) schedule(win, t);
  });
  const onResize = () => {
    if (thumbs.get(win) !== t) return win.removeListener('resize', onResize);
    const b = view.getBounds();
    view.setBounds({ ...b, x: win.getContentBounds().width - WIDTH - PAD.side - MARGIN });
  };
  win.on('resize', onResize);
}

// Gambar seluruh halaman selesai disimpan: thumbnail jadi bisa diklik/diseret, lalu mulai hitung mundur.
function ready(win, file, original) {
  const t = thumbs.get(win);
  if (!t) return;
  t.file = file;
  t.original = original;
  t.pending = false;
  if (t.loaded && !t.view.webContents.isDestroyed()) { t.view.webContents.send('thumb:ready', path.basename(file)); schedule(win, t); }
}

let registered = false;
function registerThumbIpc() {
  if (registered) return;
  registered = true;
  const owner = (sender) => [...thumbs.entries()].find(([, t]) => t.view.webContents === sender);
  const on = (ch, fn) => ipcMain.on(ch, (e) => { const o = owner(e.sender); if (o) fn(o[0], o[1], e); });
  on('thumb:open', (win, t) => { if (t.pending) return; shell.openPath(t.file); close(win); });
  on('thumb:reveal', (win, t) => { if (t.pending) return; shell.showItemInFolder(t.file); close(win); });
  on('thumb:edit', (win, t) => { if (t.pending) return; const { file, original } = t; close(win); require('./shot-editor').open(win, file, original); });
  on('thumb:search', (win, t) => {
    if (t.pending || !t.original) return;
    const go = (engine) => { close(win); t.onSearch?.(t.original.png, engine); };
    if (imageSearch.choice() !== 'both') { go(imageSearch.choice()); return; }
    clearTimeout(t.timer); // jangan hilang selama memilih
    Menu.buildFromTemplate(imageSearch.items((name) => name, go)).popup({ window: win, callback: () => { if (thumbs.get(win) === t) schedule(win, t); } });
  });
  on('thumb:close', (win) => close(win));
  on('thumb:hover', (win, t) => clearTimeout(t.timer));
  on('thumb:unhover', (win, t) => { if (!t.pending) schedule(win, t); });
  // Seret thumbnail ke Finder/aplikasi lain: kirim file PNG-nya.
  on('thumb:drag', (win, t, e) => { if (!t.pending) e.sender.startDrag({ file: t.file, icon: t.icon }); });
}

module.exports = { show, ready, close, registerThumbIpc };
