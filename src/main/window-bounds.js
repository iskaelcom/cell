// Ukuran & posisi jendela: jendela pertama dibuka seperti terakhir ditinggalkan, jendela tambahan mengikuti jendela yang
// sedang aktif. Disimpan di window.json (tidak ikut backup, karena tergantung layar komputernya). Jendela privat tidak dicatat.
const { screen } = require('electron');
const settings = require('./settings');

const FILE = 'window.json';
const SIZE = { width: 1280, height: 820 };
const MIN = { width: 640, height: 400 };
const STEP = 28; // geseran jendela tambahan, seperti di macOS

const ok = (b) => !!b && ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(b[k]));

// Pas di layar yang ada sekarang. Layarnya sudah dicabut (bilah atasnya tidak terlihat): ukurannya saja yang dipakai, di tengah layar utama.
function fit(b, displays = screen.getAllDisplays(), primary = screen.getPrimaryDisplay()) {
  const seen = (a) => Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x) >= 120 && b.y >= a.y - 10 && b.y + 40 <= a.y + a.height;
  const home = displays.map((d) => d.workArea).find(seen);
  const area = home || primary.workArea;
  const width = Math.round(Math.max(MIN.width, Math.min(b.width, area.width)));
  const height = Math.round(Math.max(MIN.height, Math.min(b.height, area.height)));
  return home ? { x: Math.round(b.x), y: Math.round(b.y), width, height } : { width, height };
}

// from: jendela aktif (kalau ada); at: letak yang diminta (tab diseret keluar). Mengembalikan { bounds, maximized }.
function initial(from, at = null) {
  if (from && !from.isDestroyed()) {
    const b = from.getNormalBounds();
    return { bounds: fit({ ...b, x: b.x + STEP, y: b.y + STEP, ...at }), maximized: false };
  }
  const saved = settings.read(FILE);
  return ok(saved) ? { bounds: fit(saved), maximized: saved.maximized === true } : { bounds: { ...SIZE }, maximized: false };
}

function save(win) {
  if (win.isDestroyed() || win.isMinimized()) return;
  settings.write(FILE, { ...win.getNormalBounds(), maximized: win.isMaximized() && !win.isFullScreen() });
}

function track(win) {
  let timer = null;
  const soon = () => { clearTimeout(timer); timer = setTimeout(() => save(win), 800); };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, soon);
  win.on('close', () => { clearTimeout(timer); save(win); });
  win.on('closed', () => clearTimeout(timer));
}

module.exports = { initial, track, fit, SIZE, MIN };
