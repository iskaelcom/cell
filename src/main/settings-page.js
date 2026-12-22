// Halaman Settings (cell://settings): dibuka sebagai tab, berisi pengaturan umum,
// pemblokir iklan, privasi, dan info aplikasi. Hanya tab Settings yang boleh memanggil IPC ini.
const { app, ipcMain, shell, session, dialog, BrowserWindow } = require('electron');
const downloads = require('./downloads');
const settings = require('./settings');
const adblock = require('./adblock');
const history = require('./history');
const i18n = require('./i18n');

const SECTIONS = ['general', 'adblock', 'filters', 'sites', 'privacy', 'about'];

let getBookmarksBarMode = () => 'never';

function snapshot() {
  return {
    general: {
      language: i18n.lang(),
      languages: Object.entries(i18n.LANGUAGES).map(([id, label]) => ({ id, label })),
      searchEngine: settings.get('searchEngine'),
      engines: Object.entries(settings.SEARCH_ENGINES).map(([id, e]) => ({ id, label: e.label })),
      restoreSession: settings.get('restoreSession'),
      saveHistory: settings.get('saveHistory') !== false,
      bookmarksBar: getBookmarksBarMode(),
      tintToolbar: settings.get('tintToolbar') !== false,
      historyCount: history.count(),
      downloads: downloads.downloadDir(),
      downloadsCustom: !!settings.get('downloadDir'),
      askWhereToSave: !!settings.get('askWhereToSave'),
    },
    adblock: {
      lists: adblock.catalog(),
      levels: adblock.levels(),
      custom: adblock.customFilters(),
      sites: adblock.siteRules(),
      status: adblock.statusOf(),
    },
    about: {
      version: app.getVersion(),
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
    },
  };
}

// isSettings(webContents): apakah pengirim adalah tab Settings.
// settingsContents(): semua webContents tab Settings yang terbuka (untuk kirim status).
function registerSettingsIpc({ isSettings, settingsContents, onChanged, setBookmarksBarMode, getBookmarksBarMode: getBarMode }) {
  getBookmarksBarMode = getBarMode;
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!isSettings(e.sender)) throw new Error('ditolak');
    await fn(...args);
    onChanged();
    return snapshot();
  });

  handle('cs:get', () => {});
  handle('cs:setGeneral', (key, value) => {
    if (key === 'searchEngine' && settings.SEARCH_ENGINES[value]) settings.set('searchEngine', value);
    if (key === 'restoreSession') settings.set('restoreSession', !!value);
    if (key === 'saveHistory') settings.set('saveHistory', !!value);
    if (key === 'askWhereToSave') settings.set('askWhereToSave', !!value);
    if (key === 'bookmarksBar') setBookmarksBarMode(String(value));
    if (key === 'tintToolbar') settings.set('tintToolbar', !!value);
    if (key === 'language') i18n.setLanguage(String(value));
  });
  handle('cs:openDownloads', () => shell.openPath(downloads.downloadDir()));
  handle('cs:chooseDownloadDir', async () => {
    const win = BrowserWindow.getAllWindows()[0];
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: i18n.t('Pilih folder unduhan'),
      buttonLabel: i18n.t('Pilih'),
      defaultPath: downloads.downloadDir(),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (!canceled && filePaths[0]) settings.set('downloadDir', filePaths[0]);
  });
  handle('cs:resetDownloadDir', () => settings.set('downloadDir', null));
  handle('cs:clearData', async (kind) => {
    const ses = session.defaultSession;
    if (kind === 'cache') await ses.clearCache();
    if (kind === 'cookies') await ses.clearStorageData();
    if (kind === 'history') history.clear();
  });
  handle('cs:setLevel', (level, custom) => adblock.setLevel(String(level), custom));
  handle('cs:updateLists', () => adblock.build({ forceDownload: true }));
  handle('cs:setCustom', (text) => adblock.setCustomFilters(String(text)));
  handle('cs:setSiteLevel', (site, level) => adblock.setSiteLevel(String(site), level || null));

  adblock.events.on('status', (status) => {
    for (const wc of settingsContents()) if (!wc.isDestroyed()) wc.send('cs:status', status);
  });
}

module.exports = { registerSettingsIpc, SECTIONS };
