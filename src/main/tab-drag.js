// Seret tab keluar dari toolbar: dilepas di jendela Cell lain = pindah ke sana, di tempat lain = jadi jendela baru.
// Toolbar memberi tahu kapan seretan mulai dan selesai; letaknya dibaca dari kursor layar, karena di luar toolbar kejadian
// mouse bisa sampai ke halaman web, bukan ke toolbar. Selama di luar, label kecil mengikuti kursor dan menyebut hasilnya.
const { BrowserWindow, screen } = require('electron');
const path = require('path');
const { t } = require('./i18n');

const STRIP = 40; // tinggi toolbar
const SLACK = 16; // melenceng sedikit ke bawah belum dianggap keluar
const GHOST = { width: 260, height: 64 };
let now = null; // { tabs, strips, title, timer, out, target, ghost }

const active = () => !!now;
const inside = (p, b) => p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height;

function start(tabs, id) {
  stop();
  const strip = tabs.tabs.find((s) => s.id === id);
  if (!strip) return;
  const picked = tabs.pickedStrips();
  const strips = picked.includes(strip) ? picked : [strip]; // tab yang dipilih ikut semua
  if (!tabs.canMoveStrips(strips)) return;
  now = { tabs, strips, title: strip.customName || strip.title || strip.url, timer: setInterval(follow, 30), out: false, target: null, ghost: null, hint: null };
}

// Jendela tujuan di bawah kursor. Jendela asal ada di depan, jadi di atasnya berarti jendela baru.
function targetAt(point) {
  const { tabs, strips } = now;
  if (inside(point, tabs.win.getBounds())) return null;
  return tabs.moveTargets(strips).filter((w) => inside(point, w.win.getBounds())).sort((a, b) => (b.focusedAt || 0) - (a.focusedAt || 0))[0] || null;
}

function follow() {
  const d = now;
  if (!d) return;
  if (d.tabs.win.isDestroyed() || !d.strips.every((s) => d.tabs.tabs.includes(s))) { stop(); return; }
  const point = screen.getCursorScreenPoint();
  const b = d.tabs.win.getContentBounds();
  const out = !inside(point, { x: b.x - SLACK, y: b.y - SLACK, width: b.width + SLACK * 2, height: STRIP + SLACK * 2 });
  if (out !== d.out) { d.out = out; d.tabs.win.webContents.send('tab-drag', out ? 'out' : 'in'); }
  if (!out) { d.ghost?.hide(); return; }
  d.target = targetAt(point);
  const hint = d.target ? t('Pindah ke jendela ini') : d.strips.length < d.tabs.tabs.length ? t('Jadi jendela baru') : t('Seret ke jendela lain');
  if (!d.ghost) d.ghost = ghost(d);
  d.ghost.setPosition(Math.round(point.x + 10), Math.round(point.y + 12));
  if (hint !== d.hint) { d.hint = hint; label(d); }
  if (d.ready && !d.ghost.isVisible()) d.ghost.showInactive();
}

function ghost(d) {
  const win = new BrowserWindow({
    ...GHOST, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, focusable: false, skipTaskbar: true,
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'pop-up-menu');
  win.loadFile(path.join(__dirname, '../renderer/tab-ghost.html')).then(() => { if (now === d) { d.ready = true; label(d); } }).catch(() => {});
  return win;
}
function label(d) {
  if (!d.ready || d.ghost.isDestroyed()) return;
  const title = d.strips.length > 1 ? t('{n} tab', { n: d.strips.length }) : d.title;
  d.ghost.webContents.executeJavaScript(`show(${JSON.stringify(String(title).slice(0, 120))}, ${JSON.stringify(d.hint || '')})`).catch(() => {});
}

function stop() {
  const d = now;
  now = null;
  if (!d) return;
  clearInterval(d.timer);
  if (d.ghost && !d.ghost.isDestroyed()) d.ghost.destroy();
}

// Dilepas. keep: false = dibatalkan (Esc). Mengembalikan true kalau tabnya pindah jendela.
async function drop(keep = true) {
  if (!now) return false;
  if (keep) follow();
  const d = now;
  if (!d) return false;
  stop();
  const { tabs, strips, target, out } = d;
  if (!out || !keep) return false;
  if (!tabs.win.isDestroyed()) tabs.win.webContents.send('tab-drag', 'end');
  const point = screen.getCursorScreenPoint();
  if (!target) {
    if (strips.length < tabs.tabs.length) tabs.moveToWindow(strips, null, { at: { x: point.x - 140, y: point.y - STRIP / 2 } });
    return true;
  }
  // Dilepas di deretan tab: di tempat kursornya. Di tempat lain: paling kanan.
  const b = target.win.getContentBounds();
  const before = point.y < b.y + STRIP ? await target.win.webContents.executeJavaScript(`tabAt(${Math.round(point.x - b.x)})`).catch(() => null) : null;
  tabs.moveToWindow(strips, target, { before });
  return true;
}

// Kejadian mouse yang sampai ke halaman web selama seretan. true = sudah ditangani.
// Chromium juga mengirim gerakan buatan tanpa tombol setelah tata letak berubah (letaknya sama), jadi "tombol sudah
// dilepas" baru disimpulkan setelah kursornya benar-benar berpindah beberapa kali.
function pageMouse(m) {
  if (!now) return false;
  if (m.type === 'mouseUp') { drop(); return true; }
  if (m.type !== 'mouseMove' || !Array.isArray(m.modifiers)) return true;
  const spot = `${m.x},${m.y}`;
  if (m.modifiers.some((x) => /^leftbuttondown$/i.test(x))) now.free = 0;
  else if (now.spot && now.spot !== spot) now.free = (now.free || 0) + 1;
  now.spot = spot;
  if (now.free >= 4) drop();
  return true;
}

module.exports = { active, start, drop, stop, pageMouse };
