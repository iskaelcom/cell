// Halaman tab baru (cell://newtab): jam dan situs yang paling sering dibuka.
const { ipcMain } = require('electron');
const settings = require('./settings');
const history = require('./history');
const prayerCities = require('./prayer-cities');

// Widget tab baru (sticky note & daftar tugas), disimpan lokal di newtab-widgets.json.
// Posisi disimpan sebagai pecahan (0–1) dari area halaman, jadi tetap pas walau jendela diubah ukurannya.
const clamp01 = (n) => Math.min(1, Math.max(0, Number(n) || 0));
const NOTE_COLORS = ['yellow', 'pink', 'blue', 'green', 'purple'];
function cleanWidgets(d) {
  const notes = (Array.isArray(d?.notes) ? d.notes : []).slice(0, 30).map((n) => ({
    id: String(n.id || '').slice(0, 20) || Math.random().toString(36).slice(2, 10),
    text: String(n.text || '').slice(0, 5000),
    color: NOTE_COLORS.includes(n.color) ? n.color : 'yellow',
    x: clamp01(n.x), y: clamp01(n.y),
  }));
  const todo = d?.todo || {};
  return {
    notes,
    todo: {
      x: todo.x === undefined ? 0.03 : clamp01(todo.x), y: todo.y === undefined ? 0.06 : clamp01(todo.y),
      items: (Array.isArray(todo.items) ? todo.items : []).slice(0, 200).map((i) => ({
        id: String(i.id || '').slice(0, 20) || Math.random().toString(36).slice(2, 10),
        text: String(i.text || '').slice(0, 300), done: !!i.done,
      })).filter((i) => i.text.trim()),
    },
  };
}
const widgets = () => ({
  ...cleanWidgets(settings.read('newtab-widgets.json')),
  showNotes: !!settings.get('newtabNotes'),
  showTodo: !!settings.get('newtabTodo'),
});

function registerNewTabIpc({ isNewTab, openUrl, newTabContents }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isNewTab(e.sender)) throw new Error('ditolak');
    return fn(e.sender, ...args);
  });
  const sites = () => history.topSites(8, settings.get('newTabHidden') || []);
  handle('nt:sites', () => sites());
  handle('nt:widgets', () => widgets());
  // Simpan, lalu kirim ke tab baru lain yang terbuka (bukan pengirimnya, supaya ketikan tidak terganggu).
  handle('nt:saveWidgets', (wc, data) => {
    settings.write('newtab-widgets.json', cleanWidgets(data));
    for (const other of newTabContents?.() || []) if (other !== wc && !other.isDestroyed()) other.send('nt:refresh');
  });
  // guessed: kota belum dipilih, hanya tebakan dari zona waktu (semua WIB → Jakarta, padahal Surabaya beda ±24 menit).
  handle('nt:prayer', () => {
    if (!settings.get('prayerTimes')) return null;
    const chosen = settings.get('prayerCity');
    const city = prayerCities.resolve(chosen);
    return { ...city, guessed: city.name !== chosen };
  });
  handle('nt:open', (wc, url, background) => openUrl(wc, String(url), !!background));
  handle('nt:hide', (_wc, host) => {
    const hidden = new Set(settings.get('newTabHidden') || []);
    hidden.add(String(host));
    settings.set('newTabHidden', [...hidden].slice(-200));
    return sites();
  });
}

module.exports = { registerNewTabIpc };
