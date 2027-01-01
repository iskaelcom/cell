// Halaman Settings (cell://settings): dibuka sebagai tab, berisi pengaturan umum,
// pemblokir iklan, privasi, dan info aplikasi. Hanya tab Settings yang boleh memanggil IPC ini.
const { app, ipcMain, shell, session, dialog, BrowserWindow } = require('electron');
const downloads = require('./downloads');
const { RATES } = require('./net-stream');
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
const newtabBg = require('./newtab-bg');
const searchKeywords = require('./search-keywords');
const siteLimits = require('./site-limits');
const highlights = require('./highlights');
const readAloud = require('./read-aloud');
const shotFrame = require('./shot-frame');
const imageSearch = require('./image-search');
const shortcuts = require('./shortcuts');
const autoplay = require('./autoplay');
const thirdPartyCookies = require('./third-party-cookies');
const tabRecord = require('./tab-record');
const videoGrab = require('./video-grab');
const proxy = require('./proxy');
const path = require('path');
const fs = require('fs');

const SECTIONS = ['general', 'appearance', 'newtab', 'tabs', 'shortcuts', 'poles', 'macros', 'adblock', 'filters', 'sites', 'passwords', 'privacy', 'data', 'about'];

let getBookmarksBarMode = () => 'never';

function snapshot() {
  return {
    general: {
      language: i18n.lang(),
      languages: Object.entries(i18n.LANGUAGES).map(([id, label]) => ({ id, label })),
      searchEngine: settings.get('searchEngine'),
      imageSearch: imageSearch.choice(),
      engines: Object.entries(settings.engines()).map(([id, e]) => ({ id, label: e.label })),
      customEngines: settings.customEngines(),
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
      newTabHidden: (settings.get('newTabHidden') || []).length,
      clock: { on: settings.get('newtabClock') !== false, format: settings.get('clockFormat') === '12' ? '12' : '24', seconds: !!settings.get('clockSeconds') },
      newtabTodo: !!settings.get('newtabTodo'),
      newtabBg: newtabBg.get(),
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
      downloadFolders: downloads.folders(),
      downloadMax: settings.get('downloadMax'),
      downloadLimit: settings.get('downloadLimit'),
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
    siteNotes: require('./site-notes').list().map(({ site, text }) => ({ site, text: text.slice(0, 120) })),
    searchKeywords: { enabled: searchKeywords.enabled(), list: searchKeywords.list() },
    proxy: { mode: proxy.mode(), server: settings.get('proxyServer') || '', active: proxy.active() },
    addressCalc: settings.get('addressCalc') === true,
    shotFrame: (({ list, ...f }) => ({ ...f, list: list.map((x) => ({ ...x, name: i18n.t(x.name) })) }))(shotFrame.snapshot()),
    readAloud: { enabled: readAloud.enabled(), rate: readAloud.rate(), rates: readAloud.RATES },
    highlights: { enabled: highlights.enabled(), pages: highlights.enabled() ? highlights.list() : [] },
    siteLimits: siteLimits.snapshot(),
    passwords: settings.get('passwords') === true,
    extras: Object.fromEntries(['tabAudio', 'dupTabs', 'linkPeek', 'phoneView', 'qrShare', 'httpsOnly', 'siteNotes', 'hideWebrtcIp', 'resumeReading', 'linkStatus', 'tabMru', 'trails', 'blockPopups', 'jsonView', 'downloadByType', 'drafts', 'tabRecord', 'downloadSplit', 'videoGrab', 'floatPiece', 'recall'].map((k) => [k, ['tabAudio', 'qrShare', 'httpsOnly', 'linkStatus', 'blockPopups', 'jsonView'].includes(k) ? settings.get(k) !== false : settings.get(k) === true])),
    macros: (() => {
      const m = require('./macros');
      return { enabled: settings.get('macros') === true, playing: m.isPlaying(), list: m.list().map((x) => ({ ...x, columns: m.columnsOf(x), lastRun: m.lastRun(x.id) && { ...m.lastRun(x.id), failed: m.lastRun(x.id).failed.length, results: m.lastRun(x.id).results?.length || 0 }, site: m.siteOf(x) })) };
    })(),
    toolbarLayout: settings.toolbarLayout(),
    shortcuts: shortcuts.snapshot(i18n.t),
    autoplay: { block: autoplay.enabled(), sites: autoplay.sites() },
    tabSleep: Number(settings.get('tabSleep')) || 0,
    poles: { enabled: poles.enabled(), sites: poles.sites() },
    hideCookieBanners: settings.get('hideCookieBanners') === true,
    jsOffSites: adblock.jsOffSites(),
    cookieSites: thirdPartyCookies.sites(),
    privateLock: { mode: privateLock.mode(), hasPassword: privateLock.hasPassword(), hidden: privateLock.hiddenCount(), onScreenLock: settings.get('privateLockScreen') === true, idle: Number(settings.get('privateLockIdle')) || 0 },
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
function registerSettingsIpc({ playMacro, forgotLockPassword, isSettings, settingsContents, onChanged, setBookmarksBarMode, getBookmarksBarMode: getBarMode }) {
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
  handle('cs:setGeneral', (key, value, pw) => {
    if (key === 'privateLockScreen' && !value) needLockPassword(settings.get('privateLockScreen') === true, pw);
    if (key === 'privateLockIdle' && !Number(value)) needLockPassword(privateLock.idleMinutes() > 0, pw);
    if (key === 'newTabHidden') settings.set('newTabHidden', []); // tampilkan lagi semua situs favorit yang disembunyikan
    if (key === 'imageSearch' && imageSearch.CHOICES.includes(value)) settings.set('imageSearch', value);
    if (key === 'searchEngine' && Object.hasOwn(settings.engines(), value)) {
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
    if (key === 'shotFrame') settings.set('shotFrame', shotFrame.valid(value) ? value : null);
    if (key === 'shotFrameSize' && Object.hasOwn(shotFrame.SIZES, value)) settings.set('shotFrameSize', value);
    if (key === 'shotFrameBar') settings.set('shotFrameBar', !!value);
    if (key === 'blockAutoplay') settings.set('blockAutoplay', !!value);
    if (key === 'cookieRemove') thirdPartyCookies.setAllowed(`https://${String(value)}/`, false);
    if (key === 'autoplayRemove') autoplay.setAllowed(`https://${String(value)}/`, false);
    if (key === 'splitView') settings.set('splitView', !!value);
    if (key === 'workspaces') settings.set('workspaces', !!value);
    if (key === 'macros') {
      settings.set('macros', !!value);
      if (!value) { const m = require('./macros'); m.stopRecording(false); m.stopPlaying(); }
    }
    if (key === 'privateLockScreen') settings.set('privateLockScreen', !!value);
    if (key === 'privateLockIdle' && privateLock.IDLE_CHOICES.includes(Number(value))) settings.set('privateLockIdle', Number(value));
    if (['tabAudio', 'dupTabs', 'linkPeek', 'phoneView', 'qrShare', 'httpsOnly', 'siteNotes', 'hideWebrtcIp', 'resumeReading', 'linkStatus', 'tabMru', 'trails', 'blockPopups', 'jsonView', 'downloadByType', 'drafts', 'tabRecord', 'downloadSplit', 'videoGrab', 'floatPiece', 'recall'].includes(key)) settings.set(key, !!value);
    if (key === 'drafts' && !value) require('./drafts').clear(); // dimatikan: simpanannya ikut dihapus
    if (key === 'videoGrab') videoGrab.applyAll();
    if (key === 'downloadMax' && [0, 1, 2, 3, 5].includes(Number(value))) { settings.set('downloadMax', Number(value)); downloads.next(); }
    if (key === 'downloadLimit' && RATES.includes(Number(value))) settings.set('downloadLimit', Number(value));
    if (key === 'tabRecord' && !value) tabRecord.stop();
    if (key === 'hideWebrtcIp') privacy.applyWebrtc();
    if (key === 'proxyMode' && proxy.MODES.includes(value)) settings.set('proxyMode', value);
    if (key === 'proxyServer') {
      const server = proxy.parse(value);
      if (!server) throw new Error(i18n.t('Tulis alamat dan portnya, misalnya 127.0.0.1:1080'));
      settings.set('proxyServer', server);
    }
    if (key === 'proxyMode' || key === 'proxyServer') { proxy.applyAll(); privacy.applyWebrtc(); }
    if (key === 'siteNoteRemove' && typeof value === 'string') require('./site-notes').set(value, '');
    if (['searchKeywords', 'addressCalc', 'readAloud', 'siteLimits', 'highlights'].includes(key)) settings.set(key, !!value);
    if (key === 'readAloudRate' && readAloud.RATES.includes(Number(value))) settings.set('readAloudRate', Number(value));
    if (key === 'highlightRemove') highlights.remove(String(value));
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
  // Kata kunci pencarian & rem situs: pesan kesalahan diterjemahkan untuk ditampilkan di halaman.
  const friendly = (fn) => (...args) => { try { fn(...args); } catch (e) { throw new Error(i18n.t(e.message)); } };
  handle('cs:keyword', friendly((action, key, entry) => {
    if (action === 'put') searchKeywords.put(entry, key ? String(key) : null);
    if (action === 'remove') searchKeywords.remove(String(key));
    if (action === 'reset') settings.set('searchKeywordList', null);
  }));
  handle('cs:engine', friendly((action, id, entry) => {
    if (action === 'put') searchKeywords.putEngine(entry, id ? String(id) : null);
    if (action === 'remove') searchKeywords.removeEngine(String(id));
  }));
  handle('cs:limit', friendly((action, site, patch) => {
    if (action === 'add') siteLimits.add(String(site));
    if (action === 'update') siteLimits.update(String(site), patch || {});
    if (action === 'remove') siteLimits.remove(String(site));
  }));
  // keys: kombinasi, null = tanpa shortcut, 'default' = kembali ke bawaan; id null = semua kembali ke bawaan.
  handle('cs:shortcut', (id, keys) => {
    if (id === null) { shortcuts.reset(); return; }
    const { error, name } = shortcuts.set(String(id), keys === 'default' ? undefined : keys === null ? null : String(keys));
    if (error === 'taken') throw new Error(i18n.t('Sudah dipakai untuk "{name}". Ganti yang itu dulu.', { name: i18n.t(name).replace(/…$/, '') }));
    if (error === 'system') throw new Error(i18n.t('Kombinasi ini dipakai sistem atau tidak bisa diubah.'));
    if (error) throw new Error(i18n.t('Pakai ⌘ ditambah satu tombol, atau F1–F12.'));
  });
  // Selama kombinasi baru direkam, shortcut menu dimatikan di halaman ini supaya tidak ikut jalan.
  ipcMain.on('cs:shortcutRecord', (e, on) => { if (isSettings(e.sender)) e.sender.setIgnoreMenuShortcuts(!!on); });
  handle('cs:openDownloads', () => shell.openPath(downloads.downloadDir()));
  // ---- Impor & Backup: hasilnya (jumlah item) dikembalikan langsung ke halaman ----
  const raw = (channel, fn) => ipcMain.handle(channel, async (e, ...args) => {
    if (!isSettings(e.sender)) throw new Error('ditolak');
    return fn(...args);
  });
  // Latar tab baru: file yang dipilih dikecilkan di halaman (nt-bg.js), lalu disimpan.
  raw('cs:bgPick', () => newtabBg.pick());
  handle('cs:bgSet', (patch) => newtabBg.set(patch));
  handle('cs:bgSave', (result) => newtabBg.save(result));
  handle('cs:bgRemove', () => newtabBg.remove());
  const winFor = () => BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  const stamp = () => new Date().toISOString().slice(0, 10);
  require('./password-settings').registerPasswordIpc({ raw, handle, winFor, stamp });
  // ---- Macro: CSV, impor & ekspor ----
  const pendingCsv = {}; // CSV yang sudah dipilih per macro (dibaca di sini, tidak lewat halaman)
  raw('cs:macroCsv', async (id) => {
    const m = require('./macros');
    const macro = m.list().find((x) => x.id === id);
    if (!macro) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(winFor(), {
      title: i18n.t('Pilih file CSV'), filters: [{ name: 'CSV', extensions: ['csv', 'txt'] }], properties: ['openFile'],
    });
    if (canceled || !filePaths[0]) return null;
    if (fs.statSync(filePaths[0]).size > 20 * 1024 * 1024) throw new Error(i18n.t('File CSV terlalu besar (maksimal 20 MB)'));
    const csv = m.parseCsv(fs.readFileSync(filePaths[0], 'utf8'));
    if (!csv.headers.length || !csv.rows.length) throw new Error(i18n.t('CSV kosong atau tanpa judul kolom'));
    pendingCsv[id] = { ...csv, file: path.basename(filePaths[0]) };
    const columns = m.columnsOf(macro);
    return { file: path.basename(filePaths[0]), count: csv.rows.length, headers: csv.headers, preview: csv.rows.slice(0, 3), columns, missing: columns.filter((c) => !csv.headers.includes(c)) };
  });
  raw('cs:macroPlayCsv', (id, delay) => {
    const csv = pendingCsv[id];
    if (!csv) return false;
    delete pendingCsv[id];
    playMacro?.(String(id), { ...csv, delay: Number(delay) || 0 });
    return true;
  });
  raw('cs:macroSaveResults', async (id) => {
    const m = require('./macros');
    const text = m.resultsCsv(id);
    if (!text) return null;
    const macro = m.list().find((x) => x.id === id);
    const { canceled, filePath } = await dialog.showSaveDialog(winFor(), {
      title: i18n.t('Simpan hasil macro'), defaultPath: path.join(app.getPath('downloads'), `${(macro?.name || 'Macro').replace(/[\\/:*?"<>|]/g, '-')} - hasil ${stamp()}.csv`), filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, text);
    return filePath;
  });
  raw('cs:macroSaveFailed', async (id) => {
    const m = require('./macros');
    const text = m.failedCsv(id);
    if (!text) return null;
    const { canceled, filePath } = await dialog.showSaveDialog(winFor(), {
      title: i18n.t('Simpan baris yang gagal'), defaultPath: path.join(app.getPath('downloads'), `${m.lastRun(id).file.replace(/\.csv$/i, '')} - gagal.csv`), filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, text);
    return filePath;
  });
  // id: satu macro; site: semua macro situs itu; keduanya kosong: semua macro.
  raw('cs:macroExport', async (id, site) => {
    const m = require('./macros');
    const one = id ? m.list().find((x) => x.id === id) : null;
    const ids = one ? [one.id] : site ? m.list().filter((x) => m.siteOf(x) === site).map((x) => x.id) : null;
    const name = (one ? one.name : site ? `Macro ${site}` : i18n.t('Macro Cell')).replace(/[\\/:*?"<>|]/g, '-');
    const { canceled, filePath } = await dialog.showSaveDialog(winFor(), {
      title: i18n.t('Ekspor macro'), defaultPath: path.join(app.getPath('downloads'), `${name}.json`), filters: [{ name: 'Macro Cell', extensions: ['json'] }],
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, JSON.stringify(m.exportData(ids), null, 2));
    return filePath;
  });
  raw('cs:macroImport', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(winFor(), {
      title: i18n.t('Impor macro'), filters: [{ name: 'Macro Cell', extensions: ['json'] }], properties: ['openFile'],
    });
    if (canceled || !filePaths[0]) return null;
    let data;
    try { data = JSON.parse(fs.readFileSync(filePaths[0], 'utf8')); } catch { throw new Error(i18n.t('Bukan file macro Cell')); }
    const n = require('./macros').importData(data);
    onChanged();
    return n;
  });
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
      detail: i18n.t('Dibuat {date}. Berisi {n} markah{history}. Pengaturan, markah, catatan, dan macro di Cell sekarang akan diganti, lalu Cell dibuka ulang.', {
        date: info.createdAt ? new Date(info.createdAt).toLocaleString(i18n.lang() === 'en' ? 'en-US' : 'id-ID') : '?',
        n: info.bookmarks,
        history: info.history !== null ? i18n.t(' dan {n} riwayat', { n: info.history }) : '',
      }),
    });
    if (response !== 0) return null;
    importer.restoreData(data);
    try { fs.unlinkSync(path.join(app.getPath('userData'), 'running.lock')); } catch { /* sudah tidak ada */ } // app.exit tidak lewat will-quit: jangan dikira crash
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
  handle('cs:chooseTypeDir', async (kind) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0], {
      title: i18n.t('Pilih folder unduhan'), buttonLabel: i18n.t('Pilih'), defaultPath: downloads.kindDir(String(kind)), properties: ['openDirectory', 'createDirectory'],
    });
    if (!canceled && filePaths[0]) downloads.setFolder(String(kind), filePaths[0]);
  });
  handle('cs:resetTypeDir', (kind) => downloads.setFolder(String(kind), null));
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
  // Mematikan salah satu kuncinya juga butuh password, supaya tidak bisa dimatikan orang lain.
  const needLockPassword = (on, pw) => { if (on && privateLock.hasPassword() && !privateLock.verify(String(pw || ''))) throw new Error('password salah'); };
  handle('cs:setPrivateLock', (mode, pw) => {
    if (!privateLock.MODES.includes(String(mode))) return;
    if (mode === 'off') needLockPassword(privateLock.mode() !== 'off', pw);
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
  handle('cs:revealPrivate', () => privateLock.revealHidden());
  handle('cs:macro', (action, id, a, b) => {
    const m = require('./macros');
    if (action === 'rename') m.rename(String(id), a);
    if (action === 'remove') m.remove(String(id));
    if (action === 'play') playMacro?.(String(id));
    if (action === 'stop') m.stopPlaying();
    if (action === 'step') m.editStep(String(id), Number(a), b);
  });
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
