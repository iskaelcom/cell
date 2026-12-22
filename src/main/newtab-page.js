// Halaman tab baru (cell://newtab): jam dan situs yang paling sering dibuka.
const { ipcMain } = require('electron');
const settings = require('./settings');
const history = require('./history');
const prayerCities = require('./prayer-cities');

function registerNewTabIpc({ isNewTab, openUrl }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isNewTab(e.sender)) throw new Error('ditolak');
    return fn(e.sender, ...args);
  });
  const sites = () => history.topSites(8, settings.get('newTabHidden') || []);
  handle('nt:sites', () => sites());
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
