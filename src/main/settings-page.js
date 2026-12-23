// Halaman Settings (cell://settings): dibuka sebagai tab, berisi pengaturan umum,
// pemblokir iklan, privasi, dan info aplikasi. Hanya tab Settings yang boleh memanggil IPC ini.
const { app, ipcMain, shell, session, dialog, BrowserWindow } = require('electron');
const downloads = require('./downloads');
const settings = require('./settings');
const adblock = require('./adblock');
const history = require('./history');
const privacy = require('./privacy');
const permissions = require('./permissions');
const exitCleaner = require('./exit-cleaner');
const zoom = require('./zoom');
const workspaces = require('./workspaces');
const privateLock = require('./private-lock');
const prayerCities = require('./prayer-cities');
const { site } = require('./site');
const i18n = require('./i18n');
const importer = require('./importer');
const poles = require('./poles');
const path = require('path');
const fs = require('fs');

const SECTIONS = ['general', 'appearance', 'newtab', 'tabs', 'poles', 'adblock', 'filters', 'sites', 'privacy', 'data', 'about'];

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
      newTabPage: settings.get('newTabPage') === 'speed' ? 'speed' : 'blank',
      tintToolbar: settings.get('tintToolbar') !== false,
      pipButton: settings.get('pipButton') !== false,
      swipeNavigation: settings.get('swipeNavigation') === true,
      pullRefresh: settings.get('pullRefresh') === true,
      newtabNotes: !!settings.get('newtabNotes'),
      readingList: settings.get('readingList') === true,
      newtabSites: settings.get('newtabSites') !== false,
      clock: { on: settings.get('newtabClock') !== false, format: settings.get('clockFormat') === '12' ? '12' : '24', seconds: !!settings.get('clockSeconds') },
      newtabTodo: !!settings.get('newtabTodo'),
      prayer: {
        enabled: !!settings.get('prayerTimes'),
        city: prayerCities.CITIES.some((c) => c.name === settings.get('prayerCity')) ? settings.get('prayerCity') : null,
        auto: prayerCities.resolve(null).name,
        cities: prayerCities.CITIES.map((c) => c.name),
      },
      toolbarColor: settings.get('toolbarColor') || null,
      themeUi: settings.get('themeUi') !== false,
      toolbarColors: Object.entries(settings.TOOLBAR_COLORS).map(([id, c]) => ({ id, name: i18n.t(c.name), color: c.color })),
      historyCount: history.count(),
      stripTracking: settings.get('stripTracking') !== false,
      privateMode: settings.get('privateMode') === 'tab' ? 'tab' : 'window',
      privateIsolation: ['shared', 'window', 'tab'].includes(settings.get('privateIsolation')) ? settings.get('privateIsolation') : 'shared',
      doh: {
        mode: settings.get('dohMode'),
        provider: settings.get('dohProvider'),
        custom: settings.get('dohCustom') || '',
        providers: Object.entries(settings.DOH_PROVIDERS).map(([id, p]) => ({ id, label: p.label })),
      },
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
    workspaces: { enabled: workspaces.enabled(), list: workspaces.list() },
    splitView: settings.get('splitView') === true,
    focusMode: settings.get('focusMode') === true,
    toolbarLayout: settings.toolbarLayout(),
    tabSleep: Number(settings.get('tabSleep')) || 0,
    poles: { enabled: poles.enabled(), sites: poles.sites() },
    hideCookieBanners: settings.get('hideCookieBanners') === true,
    jsOffSites: adblock.jsOffSites(),
    privateLock: { mode: privateLock.mode(), hasPassword: privateLock.hasPassword() },
    zoom: { default: zoom.defaultZoom(), steps: zoom.STEPS, sites: Object.entries(zoom.siteZooms()).map(([host, percent]) => ({ host, percent })).sort((a, b) => a.host.localeCompare(b.host)) },
    permissions: permissions.snapshot(),
    clearOnExit: { choices: exitCleaner.choices(), keep: exitCleaner.keepList() },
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
function registerSettingsIpc({ forgotLockPassword, isSettings, settingsContents, onChanged, setBookmarksBarMode, getBookmarksBarMode: getBarMode }) {
  getBookmarksBarMode = getBarMode;
  const handle = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!isSettings(e.sender)) throw new Error('ditolak');
    await fn(...args);
    // cs:get hanya membaca: jangan picu "pengaturan berubah" (itu mengirim cs:refresh ke halaman ini,
    // yang memanggil cs:get lagi → putaran tanpa henti, menu macOS berkedip).
    if (channel !== 'cs:get') onChanged();
    return snapshot();
  });

  handle('cs:get', () => {});
  handle('cs:setGeneral', (key, value) => {
    if (key === 'searchEngine' && settings.SEARCH_ENGINES[value]) {
      settings.set('searchEngine', value);
      // DuckDuckGo sering diblokir lewat DNS oleh ISP di Indonesia: setiap kali dipilih, nyalakan DNS aman
      // (Otomatis). Setelah itu pengguna tetap bisa mematikannya manual.
      if (value === 'duckduckgo' && settings.get('dohMode') === 'off') {
        settings.set('dohMode', 'auto');
        privacy.applyDoh();
      }
    }
    if (key === 'restoreSession') settings.set('restoreSession', !!value);
    if (key === 'saveHistory') settings.set('saveHistory', !!value);
    if (key === 'askWhereToSave') settings.set('askWhereToSave', !!value);
    if (key === 'bookmarksBar') setBookmarksBarMode(String(value));
    if (key === 'tintToolbar') settings.set('tintToolbar', !!value);
    if (key === 'pipButton') settings.set('pipButton', !!value);
    if (key === 'clock' && value && typeof value === 'object') {
      settings.set('newtabClock', !!value.on);
      settings.set('clockFormat', value.format === '12' ? '12' : '24');
      settings.set('clockSeconds', !!value.seconds);
    }
    if (key === 'newtabSites') settings.set('newtabSites', !!value);
    if (key === 'readingList') settings.set('readingList', !!value);
    if (key === 'newtabNotes') settings.set('newtabNotes', !!value);
    if (key === 'newtabTodo') settings.set('newtabTodo', !!value);
    if (key === 'prayerTimes') settings.set('prayerTimes', !!value);
    if (key === 'prayerCity') settings.set('prayerCity', prayerCities.CITIES.some((c) => c.name === value) ? value : null);
    if (key === 'hideCookieBanners') { settings.set('hideCookieBanners', !!value); adblock.build(); }
    if (key === 'poles') { settings.set('poles', !!value); poles.events.emit('changed', '*'); }
    if (key === 'tabSleep' && [0, 5, 15, 30, 60, 120].includes(Number(value))) settings.set('tabSleep', Number(value));
    if (key === 'splitView') settings.set('splitView', !!value);
    if (key === 'workspaces') settings.set('workspaces', !!value);
    if (key === 'focusMode') settings.set('focusMode', !!value);
    if (key === 'toolbarLayout' && value && typeof value === 'object') {
      settings.set('toolbarLayout', { left: value.left, right: value.right, hidden: value.hidden });
      settings.set('toolbarLayout', settings.toolbarLayout()); // simpan versi yang sudah dibersihkan
    }
    if (key === 'pullRefresh') settings.set('pullRefresh', !!value);
    if (key === 'swipeNavigation') settings.set('swipeNavigation', !!value);
    if (key === 'themeUi') settings.set('themeUi', !!value);
    if (key === 'stripTracking') settings.set('stripTracking', !!value);
    if (key === 'privateMode' && ['window', 'tab'].includes(value)) settings.set('privateMode', value);
    if (key === 'privateIsolation' && ['shared', 'window', 'tab'].includes(value)) settings.set('privateIsolation', value);
    if (key === 'newTabPage' && ['blank', 'speed'].includes(value)) settings.set('newTabPage', value);
    if (key === 'dohMode' && ['off', 'auto', 'secure'].includes(value)) {
      settings.set('dohMode', value);
      privacy.applyDoh();
    }
    if (key === 'dohProvider' && (settings.DOH_PROVIDERS[value] || value === 'custom')) { settings.set('dohProvider', value); privacy.applyDoh(); }
    if (key === 'dohCustom') { settings.set('dohCustom', String(value).trim().slice(0, 300)); privacy.applyDoh(); }
    if (key === 'toolbarColor') settings.set('toolbarColor', settings.TOOLBAR_COLORS[value] || /^#[0-9a-f]{6}$/i.test(String(value)) ? String(value).toLowerCase() : null);
    if (key === 'language') i18n.setLanguage(String(value));
  });
  handle('cs:openDownloads', () => shell.openPath(downloads.downloadDir()));
  // ---- Impor & Backup: hasilnya (jumlah item) dikembalikan langsung ke halaman ----
  const raw = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!isSettings(e.sender)) throw new Error('ditolak');
    return fn(...args);
  });
  const winFor = () => BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  const stamp = () => new Date().toISOString().slice(0, 10);
  raw('cs:importSources', () => importer.sources());
  raw('cs:import', async (sourceId, what) => {
    let result;
    if (sourceId === 'html') {
      const { canceled, filePaths } = await dialog.showOpenDialog(winFor(), {
        title: i18n.t('Pilih file markah HTML'), filters: [{ name: 'HTML', extensions: ['html', 'htm'] }], properties: ['openFile'],
      });
      if (canceled || !filePaths[0]) return null;
      result = importer.importHtmlFile(filePaths[0]);
    } else {
      try { result = importer.importFrom(String(sourceId), { bookmarks: !!what?.bookmarks, history: !!what?.history }); }
      catch (err) { throw new Error(i18n.t(err.message)); }
    }
    onChanged();
    return result;
  });
  raw('cs:exportBookmarks', async () => {
    const { canceled, filePath } = await dialog.showSaveDialog(winFor(), {
      title: i18n.t('Ekspor markah'), defaultPath: path.join(app.getPath('downloads'), `Markah Cell ${stamp()}.html`), filters: [{ name: 'HTML', extensions: ['html'] }],
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, importer.bookmarksHtml());
    return filePath;
  });
  raw('cs:backup', async (includeHistory) => {
    const { canceled, filePath } = await dialog.showSaveDialog(winFor(), {
      title: i18n.t('Simpan backup Cell'), defaultPath: path.join(app.getPath('downloads'), `Backup Cell ${stamp()}.json`), filters: [{ name: 'Backup Cell', extensions: ['json'] }],
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, JSON.stringify(importer.backupData({ includeHistory: !!includeHistory }), null, 2));
    return filePath;
  });
  // Pulihkan: pilih file → konfirmasi (dengan ringkasan isinya) → tulis → buka ulang Cell.
  raw('cs:restore', async () => {
    const win = winFor();
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: i18n.t('Pulihkan dari backup'), filters: [{ name: 'Backup Cell', extensions: ['json'] }], properties: ['openFile'],
    });
    if (canceled || !filePaths[0]) return null;
    let data, info;
    try { data = JSON.parse(fs.readFileSync(filePaths[0], 'utf8')); info = importer.checkBackup(data); }
    catch (err) { throw new Error(err instanceof SyntaxError ? i18n.t('File ini bukan backup Cell yang dikenali.') : i18n.t(err.message)); }
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning', buttons: [i18n.t('Pulihkan & Buka Ulang'), i18n.t('Batal')], defaultId: 0, cancelId: 1,
      message: i18n.t('Pulihkan data Cell dari backup ini?'),
      detail: i18n.t('Dibuat {date}. Berisi {n} markah{history}. Pengaturan, markah, dan catatan di Cell sekarang akan diganti, lalu Cell dibuka ulang.', {
        date: info.createdAt ? new Date(info.createdAt).toLocaleString(i18n.lang() === 'en' ? 'en-US' : 'id-ID') : '?',
        n: info.bookmarks,
        history: info.history !== null ? i18n.t(' dan {n} riwayat', { n: info.history }) : '',
      }),
    });
    if (response !== 0) return null;
    importer.restoreData(data);
    app.relaunch();
    app.exit(0); // tanpa menyimpan ulang data lama di memori
    return true;
  });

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
  handle('cs:setPermission', (origin, type, value) => {
    if (/^https?:\/\/[^/\s]+$/i.test(String(origin))) permissions.set(String(origin), String(type), String(value));
  });
  handle('cs:removePermissionSite', (origin) => permissions.removeOrigin(String(origin)));
  handle('cs:setPermissionDefault', (type, value) => permissions.setDefault(String(type), String(value)));
  handle('cs:setClearOnExit', (kind, value) => {
    if (!exitCleaner.KINDS.includes(kind)) return;
    settings.set('clearOnExit', { ...exitCleaner.choices(), [kind]: !!value });
  });
  handle('cs:setClearOnExitKeep', (sites) => {
    const clean = (Array.isArray(sites) ? sites : []).map((x) => String(x).trim().toLowerCase()
      .replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '')).filter(Boolean).map((h) => site(h));
    settings.set('clearOnExitKeep', [...new Set(clean)]);
  });
  handle('cs:clearNow', () => exitCleaner.run());
  handle('cs:workspace', (action, id, value) => {
    if (action === 'add') workspaces.add(value?.name);
    if (action === 'update') workspaces.update(String(id), value || {});
    if (action === 'remove') workspaces.remove(String(id));
  });
  // Kunci jendela privat. Mengganti/menghapus password butuh password lama.
  handle('cs:setPrivateLock', (mode) => {
    if (!privateLock.MODES.includes(String(mode))) return;
    if (mode !== 'off' && !privateLock.hasPassword()) throw new Error('buat password dulu');
    settings.set('privateLock', String(mode));
  });
  handle('cs:setLockPassword', (oldPw, newPw) => {
    if (privateLock.hasPassword() && !privateLock.verify(String(oldPw || ''))) throw new Error('password lama salah');
    if (String(newPw || '').length < 4) throw new Error('password minimal 4 karakter');
    privateLock.setPassword(String(newPw));
    if (privateLock.mode() === 'off') settings.set('privateLock', '5'); // baru dibuat: langsung aktif (5 menit)
  });
  handle('cs:forgotLockPassword', () => forgotLockPassword?.());
  handle('cs:removeLockPassword', (oldPw) => {
    if (!privateLock.verify(String(oldPw || ''))) throw new Error('password salah');
    privateLock.removePassword();
  });
  handle('cs:removePoles', (siteKey) => poles.reset(String(siteKey)));
  handle('cs:clearPoles', () => poles.resetAll());
  handle('cs:jsOn', (siteKey) => adblock.setJsOff(`https://${String(siteKey)}/`, false, null));
  handle('cs:setDefaultZoom', (percent) => { if (zoom.STEPS.includes(Number(percent))) settings.set('defaultZoom', Number(percent)); });
  handle('cs:removeSiteZoom', (host) => { const m = { ...zoom.siteZooms() }; delete m[String(host)]; settings.set('siteZoom', m); });
  handle('cs:setCustom', (text) => adblock.setCustomFilters(String(text)));
  handle('cs:setSiteLevel', (site, level) => adblock.setSiteLevel(String(site), level || null));

  adblock.events.on('status', (status) => {
    for (const wc of settingsContents()) if (!wc.isDestroyed()) wc.send('cs:status', status);
  });
}

module.exports = { registerSettingsIpc, SECTIONS };
