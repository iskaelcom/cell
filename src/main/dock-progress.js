// Kemajuan unduhan di ikon Dock (Windows: di taskbar). Tampil hanya selama ada unduhan yang berjalan.
// Di macOS bilahnya digambar sendiri di atas ikon Cell: bilah bawaan Electron (setProgressBar) tidak muncul di sana.
const { app, nativeImage } = require('electron');
const path = require('path');
const downloads = require('./downloads');

const ICON = path.join(__dirname, '../../assets/icon.png');
const SIZE = 256;
const BAR = { x: 44, y: 176, width: 168, height: 26 }; // di dalam bentuk ikon
const EDGE = 5; // tebal bingkai putih

let last = -1;
let base = null; // piksel ikon asli, dibaca saat pertama kali dibutuhkan

// Nilai: 0–1, -1 = tidak ada, 2 = ukurannya tidak diketahui (hanya Windows yang bisa menampilkannya).
function value() {
  const { active, progress } = downloads.summary();
  if (!active) return -1;
  if (progress === null) return process.platform === 'win32' ? 2 : -1;
  return Math.min(1, Math.round(progress * 100) / 100);
}

// Seberapa banyak piksel (px, py) tertutup kapsul ini, 0–1 (tepinya halus).
function cover(px, py, { x, y, width, height }) {
  const r = height / 2;
  const cx = Math.min(Math.max(px, x + r), x + width - r);
  return Math.min(1, Math.max(0, r - Math.hypot(px - cx, py - (y + r)) + 0.5));
}

function draw(fraction) {
  base ||= nativeImage.createFromPath(ICON).resize({ width: SIZE, height: SIZE, quality: 'best' }).toBitmap();
  const pixels = Buffer.from(base); // BGRA
  const inner = { x: BAR.x + EDGE, y: BAR.y + EDGE, width: BAR.width - EDGE * 2, height: BAR.height - EDGE * 2 };
  const fill = { ...inner, width: Math.max(inner.height, inner.width * fraction) };
  const layers = [[BAR, [255, 255, 255]], [inner, [70, 58, 52]], ...(fraction > 0 ? [[fill, [255, 132, 10]]] : [])];
  for (let y = BAR.y - 1; y <= BAR.y + BAR.height; y++) {
    for (let x = BAR.x - 1; x <= BAR.x + BAR.width; x++) {
      const i = (y * SIZE + x) * 4;
      for (const [shape, color] of layers) {
        const a = cover(x + 0.5, y + 0.5, shape);
        if (!a) continue;
        for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(color[c] * a + pixels[i + c] * (1 - a));
        pixels[i + 3] = Math.round(255 * a + pixels[i + 3] * (1 - a));
      }
    }
  }
  return nativeImage.createFromBitmap(pixels, { width: SIZE, height: SIZE });
}

// getWindows: semua jendela Cell.
function start(getWindows) {
  downloads.events.on('changed', () => {
    const now = value();
    if (now === last) return;
    last = now;
    if (process.platform === 'darwin') {
      app.dock?.setIcon(now < 0 ? ICON : draw(now));
      if (now < 0) base = null;
      return;
    }
    for (const win of getWindows()) if (!win.isDestroyed()) win.setProgressBar(now);
  });
}

module.exports = { start, value, draw };
