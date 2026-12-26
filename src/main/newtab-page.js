// Halaman tab baru (cell://newtab): jam dan situs yang paling sering dibuka.
const { ipcMain } = require('electron');
const settings = require('./settings');
const history = require('./history');
const prayerCities = require('./prayer-cities');
const readingList = require('./reading-list');
const newtabBg = require('./newtab-bg');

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
  const reading = d?.reading || {};
  return {
    notes,
    reading: { x: reading.x === undefined ? 0.97 : clamp01(reading.x), y: reading.y === undefined ? 0.14 : clamp01(reading.y) }, // bawaan: kanan atas, di bawah tombol + Catatan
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
  showReading: readingList.enabled(),
  readingItems: readingList.enabled() ? readingList.list().slice(0, 100) : [],
});

function registerNewTabIpc({ isNewTab, openUrl, newTabContents, onChanged, typeToAddress }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isNewTab(e.sender)) throw new Error('ditolak');
    return fn(e.sender, ...args);
  });
  const sites = () => history.topSites(8, settings.get('newTabHidden') || []);
  handle('nt:sites', () => sites());
  handle('nt:widgets', () => widgets());
  // Daftar Baca di tab baru: tandai dibaca / belum, hapus, buka (ditandai sudah dibaca).
  handle('nt:reading', (wc, id, action) => {
    if (action === 'read') readingList.setRead(String(id), true);
    else if (action === 'unread') readingList.setRead(String(id), false);
    else if (action === 'remove') readingList.remove(String(id));
  });
  readingList.events.on('changed', () => { for (const w of newTabContents?.() || []) if (!w.isDestroyed()) w.send('nt:refresh'); });
  // Pengaturan tab baru yang bisa diubah langsung dari halaman tab baru (ikon ⚙︎ di kanan bawah).
  const config = () => ({
    clock: settings.get('newtabClock') !== false,
    clockFormat: settings.get('clockFormat') === '12' ? '12' : '24',
    seconds: !!settings.get('clockSeconds'),
    sites: settings.get('newtabSites') !== false,
    prayer: !!settings.get('prayerTimes'),
    notes: !!settings.get('newtabNotes'),
    todo: !!settings.get('newtabTodo'),
    reading: readingList.enabled(),
    bg: newtabBg.get(),
    city: prayerCities.CITIES.some((c) => c.name === settings.get('prayerCity')) ? settings.get('prayerCity') : null,
    autoCity: prayerCities.resolve(null).name,
    cities: prayerCities.CITIES.map((c) => c.name),
  });
  handle('nt:config', () => config());
  handle('nt:set', (_wc, key, value) => {
    const bools = { clock: 'newtabClock', seconds: 'clockSeconds', sites: 'newtabSites', prayer: 'prayerTimes', notes: 'newtabNotes', todo: 'newtabTodo', reading: 'readingList' };
    if (bools[key]) settings.set(bools[key], !!value);
    else if (key === 'clockFormat') settings.set('clockFormat', value === '12' ? '12' : '24');
    else if (key === 'city') settings.set('prayerCity', prayerCities.CITIES.some((c) => c.name === value) ? value : null);
    else return;
    onChanged?.(); // tab baru lain, halaman Pengaturan, dll. ikut diperbarui
  });
  // Latar: pilih file → halaman mengecilkannya (nt-bg.js) → simpan.
  handle('nt:bgSet', (_wc, patch) => { newtabBg.set(patch); onChanged?.(); });
  handle('nt:bgPick', () => newtabBg.pick());
  handle('nt:bgSave', (_wc, result) => { newtabBg.save(result); onChanged?.(); });
  handle('nt:bgRemove', () => { newtabBg.remove(); onChanged?.(); });
  // Simpan, lalu kirim ke tab baru lain yang terbuka (bukan pengirimnya, supaya ketikan tidak terganggu).
  handle('nt:saveWidgets', (wc, data) => {
    settings.write('newtab-widgets.json', cleanWidgets(data));
    for (const other of newTabContents?.() || []) if (other !== wc && !other.isDestroyed()) other.send('nt:refresh');
  });
  // guessed: kota belum dipilih, hanya tebakan dari zona waktu (semua WIB → Jakarta, padahal Surabaya beda ±24 menit).
  const prayer = () => {
    if (!settings.get('prayerTimes')) return null;
    const chosen = settings.get('prayerCity');
    const city = prayerCities.resolve(chosen);
    return { ...city, guessed: city.name !== chosen };
  };
  handle('nt:prayer', () => prayer());
  // Semua data awal sekaligus dan sinkron (dipanggil preload sebelum halaman digambar),
  // supaya jam, jadwal sholat & widget langsung tampil benar tanpa berkedip.
  ipcMain.on('nt:initial', (e) => {
    e.returnValue = isNewTab(e.sender) ? { config: config(), prayer: prayer(), widgets: widgets(), sites: sites() } : null;
  });
  // Ketikan di halaman tab baru (di luar kolom isian) diteruskan ke kolom alamat.
  ipcMain.on('nt:type', (e, text) => {
    if (isNewTab(e.sender) && typeof text === 'string' && text.length <= 50) typeToAddress?.(e.sender, text);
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
