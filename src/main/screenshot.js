// Screenshot halaman: bagian yang terlihat (⇧⌘S), area pilihan (⌥⌘S, area-shot.js),
// atau seluruh halaman sampai bawah (⌥⇧⌘S).
// Disimpan sebagai PNG di folder download, disalin ke clipboard, lalu notifikasi (klik → tampilkan di Finder).
const { clipboard, ClipboardItem, Notification, shell, nativeImage, screen } = require('electron');
const thumb = require('./screenshot-thumb');
const fs = require('fs');
const path = require('path');
const downloads = require('./downloads');
const shotFrame = require('./shot-frame');
const linkStatus = require('./link-status');
const { t } = require('./i18n');

const MAX_HEIGHT = 16000; // px CSS; halaman yang lebih panjang dipotong (batas tekstur Chromium)

// Perpanjang halaman selama fn berjalan. Seluruh halaman lewat DevTools Protocol, cara yang sama dengan Puppeteer: tinggi layar halaman diperbesar
// sementara seukuran seluruh halaman (gambar lazy-load ikut termuat), difoto, lalu dikembalikan.
// (captureBeyondViewport saja kadang menghasilkan potongan yang tertukar di bagian atas.)
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function withFullPage(wc, fn) {
  const dbg = wc.debugger;
  const own = !dbg.isAttached();
  if (own) dbg.attach('1.3');
  const send = (cmd, params) => dbg.sendCommand(cmd, params);
  let overridden = false;
  try {
    const m = await send('Page.getLayoutMetrics');
    const size = m.cssContentSize || m.contentSize;
    const width = Math.ceil((m.cssLayoutViewport || m.layoutViewport).clientWidth);
    const fullHeight = Math.ceil(size.height);
    const height = Math.min(fullHeight, MAX_HEIGHT);
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
    overridden = true;
    await send('Runtime.evaluate', { expression: 'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))', awaitPromise: true });
    await wait(700); // gambar lazy-load yang kini "terlihat" sempat dimuat
    return await fn(send, fullHeight > height);
  } finally {
    if (overridden) { try { await send('Emulation.clearDeviceMetricsOverride'); } catch { /* abaikan */ } }
    if (own) { try { dbg.detach(); } catch { /* sudah lepas */ } }
  }
}

const captureFull = (wc) => withFullPage(wc, async (send, cut) => {
  const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  return { buffer: Buffer.from(r.data, 'base64'), cut };
});

const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
};
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'halaman'; } };

// Kilatan putih singkat di atas halaman (seperti screenshot macOS), tanda gambar sudah diambil.
// Dijalankan di isolated world, jadi tidak tercampur dengan skrip halaman.
const FLASH = `(() => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;opacity:.85;pointer-events:none;transition:opacity .45s ease-out';
  document.documentElement.appendChild(d);
  requestAnimationFrame(() => requestAnimationFrame(() => { d.style.opacity = '0'; }));
  setTimeout(() => d.remove(), 600);
})()`;
const flash = (wc) => wc.executeJavaScriptInIsolatedWorld(999, [{ code: FLASH }]).catch(() => {});

// win/top: jendela & tinggi toolbar, untuk thumbnail melayang di kanan atas.
// rect: hanya bagian ini (koordinat view).
async function take(tab, { full = false, rect = null, win = null, top = 40, onCut = null, onSearch = null } = {}) {
  const wc = tab?.view.webContents;
  if (!wc || wc.isDestroyed()) return;
  // Alamat tautan yang sedang disorot jangan ikut terfoto (tunggu satu gambar layar, paling lama 150 ms).
  await Promise.race([wc.executeJavaScriptInIsolatedWorld(999, [{ code: `new Promise((r) => { if (!window.__cellLink) return r(); ${linkStatus.HIDE}; requestAnimationFrame(() => requestAnimationFrame(r)); })` }]).catch(() => {}), wait(150)]);
  let buffer;
  let cut = false;
  const showThumb = win && !win.isDestroyed();
  try {
    if (full) {
      // Seluruh halaman butuh beberapa detik: thumbnail langsung tampil (dari bagian terlihat) dengan "Menyimpan…".
      if (showThumb) thumb.show(win, { file: null, image: await wc.capturePage(), top, full: true, pending: true, onSearch });
      ({ buffer, cut } = await captureFull(wc));
    }
    else buffer = (await wc.capturePage(rect || undefined)).toPNG();
  } catch (e) {
    if (showThumb) thumb.close(win);
    new Notification({ title: t('Screenshot gagal'), body: e.message }).show();
    return;
  }
  flash(wc); // setelah gambar diambil, jadi kilatannya tidak ikut terfoto
  // Gambar tanpa bingkai ikut disimpan di thumbnail: jendela coret bisa mengganti bingkainya.
  const display = showThumb && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
  const original = { png: buffer, scale: display.scaleFactor };
  if (shotFrame.current()) buffer = await shotFrame.apply(buffer, display.scaleFactor);
  const dir = downloads.downloadDir();
  fs.mkdirSync(dir, { recursive: true });
  const name = `Cell ${hostOf(tab.url)} ${stamp()}${full ? ' (penuh)' : rect ? ' (area)' : ''}.png`.replace(/[/\\:]/g, '-');
  const file = path.join(dir, name);
  fs.writeFileSync(file, buffer);
  if (cut && showThumb && !win.isDestroyed()) onCut?.(MAX_HEIGHT); // thumbnail tidak memuat pesan
  if (showThumb) {
    // Thumbnail melayang (seperti iPhone): klik buka, seret kirim, × tutup.
    if (win.isDestroyed()) { /* jendela ditutup selagi menyimpan */ } else if (full) thumb.ready(win, file, original);
    else thumb.show(win, { file, original, image: nativeImage.createFromBuffer(buffer), top, full, onSearch });
  } else {
    const n = new Notification({
      title: t(full ? 'Screenshot seluruh halaman disimpan' : 'Screenshot disimpan'),
      body: t(cut ? '{name} — halaman terlalu panjang, dipotong.' : '{name}', { name }) + ' ' + t('Sudah disalin ke clipboard.'),
    });
    n.on('click', () => shell.showItemInFolder(file));
    n.show();
  }
  // Clipboard terakhir: gambar besar (seluruh halaman) butuh waktu, thumbnail jangan menunggu.
  // API clipboard Electron versi ini: asinkron, pakai ClipboardItem (seperti navigator.clipboard di web).
  try {
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([buffer], { type: 'image/png' }) })]);
  } catch { /* gagal menyalin: file tetap tersimpan */ }
  return file;
}

module.exports = { take, withFullPage };
