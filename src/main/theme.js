// Warna tema untuk popup dan halaman Cell: sama dengan warna toolbar pilihan pengguna.
const { ipcMain } = require('electron');
const settings = require('./settings');

// Warna pilihan (palet atau bebas) kalau "terapkan ke popup & halaman" menyala; null = bawaan.
function color() {
  if (settings.get('themeUi') === false) return null;
  const chosen = settings.get('toolbarColor');
  return settings.TOOLBAR_COLORS[chosen]?.color || (/^#[0-9a-f]{6}$/i.test(chosen || '') ? chosen : null);
}

// Preload mengambil warna secara sinkron saat halaman dimuat (tanpa kedip warna bawaan).
ipcMain.on('theme:get', (e) => { e.returnValue = color(); });

// Kirim warna terbaru ke semua popup & halaman Cell yang terbuka.
function broadcast(contents) {
  const c = color();
  for (const wc of contents) if (wc && !wc.isDestroyed()) wc.send('theme', c);
}

module.exports = { color, broadcast };
