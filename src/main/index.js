// Titik masuk Cell Browser.
const { app, BrowserWindow, nativeTheme, session } = require('electron');
const path = require('path');

app.setName('Cell');

const privacy = require('./privacy');
const { TabManager } = require('./tabs');
const { buildAppMenu } = require('./menu');
const adblock = require('./adblock');
const i18n = require('./i18n');
const { t } = i18n;
const { ShieldPanel } = require('./shield-panel');
const { DownloadsPanel } = require('./downloads-panel');
const { SuggestPanel } = require('./suggest-panel');
const { BookmarksBar } = require('./bookmarks-bar');
const theme = require('./theme');
const downloads = require('./downloads');
const { registerSettingsIpc } = require('./settings-page');
const { registerHistoryIpc } = require('./history-page');
const { registerBookmarksIpc } = require('./bookmarks-page');

privacy.applySwitches();

let win = null;
let tabs = null;
let lastTheme = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 640,
    minHeight: 400,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 13 },
    // Efek kaca macOS: toolbar setengah tembus memperlihatkan blur di balik jendela.
    vibrancy: 'under-window',
    visualEffectState: 'followWindow',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, '../preload/toolbar.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  tabs = new TabManager(win);
  tabs.bar = new BookmarksBar(win, {
    open: (url, newTab) => tabs.openBookmarkUrl(url, newTab),
    menu: (id, x, y) => tabs.bookmarkMenu(id, x, y),
    overflow: (ids, x, y) => tabs.bookmarkOverflow(ids, x, y),
    hover: (inside) => tabs.setBarHover('bar', inside),
  });
  tabs.downloadsPanel = new DownloadsPanel(win);
  tabs.suggest = new SuggestPanel(win, { navigate: (url) => tabs.navigate(url) });
  tabs.panel = new ShieldPanel(win, tabs, {
    openSettings: () => tabs.openSettings('adblock'),
    pickElement: () => tabs.pickElement(),
  });
  buildAppMenu(tabs);
  tabs.onBarChanged = () => buildAppMenu(tabs);
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  win.webContents.once('did-finish-load', () => tabs.restoreOrNew());
  // Toolbar dimuat ulang (misalnya setelah ganti bahasa): kirim ulang state tab.
  win.webContents.on('did-finish-load', () => tabs.emit());
  win.on('close', () => tabs.saveSession());
  win.on('closed', () => { win = null; });
}

// Bahasa diganti: bangun ulang menu dan muat ulang semua tampilan Cell (bukan halaman web).
i18n.events.on('changed', () => {
  if (!win || win.isDestroyed()) return;
  buildAppMenu(tabs);
  app.setAboutPanelOptions({ applicationName: 'Cell', applicationVersion: app.getVersion(), credits: t('Browser kecil dan sederhana. Tanpa telemetry.') });
  win.webContents.reload();
  for (const p of [tabs.panel, tabs.downloadsPanel, tabs.suggest]) { p?.hide(); p?.view.webContents.reload(); }
  tabs.bar?.view.webContents.reload();
  tabs.relabel();
});

app.whenReady().then(async () => {
  app.userAgentFallback = privacy.cleanUA(app.userAgentFallback);
  app.setAboutPanelOptions({
    applicationName: 'Cell',
    applicationVersion: app.getVersion(),
    credits: t('Browser kecil dan sederhana. Tanpa telemetry.'),
  });

  const ses = session.defaultSession;
  privacy.applyDoh();
  privacy.setupSession(ses, () => win);
  downloads.track(ses);
  // Tunggu pemblokir aktif (maksimal 2 detik) supaya tab pertama sudah terlindungi.
  registerBookmarksIpc({
    isBookmarks: (wc) => !!tabs?.isPage(wc, 'bookmarks'),
    bookmarksContents: () => tabs?.pageContents('bookmarks') || [],
    openUrl: (url, background) => tabs?.create(url, { activate: !background }),
  });
  registerHistoryIpc({
    isHistory: (wc) => !!tabs?.isPage(wc, 'history'),
    historyContents: () => tabs?.pageContents('history') || [],
    openUrl: (url, background) => tabs?.create(url, { activate: !background }),
  });
  registerSettingsIpc({
    isSettings: (wc) => !!tabs?.isSettings(wc),
    settingsContents: () => tabs?.settingsContents() || [],
    setBookmarksBarMode: (mode) => tabs?.setBookmarksBarMode(mode),
    getBookmarksBarMode: () => tabs?.bookmarksBarMode() || 'never',
    onChanged: () => {
      tabs?.emit();
      tabs?.panel?.update();
      // Warna tema ke popup & halaman Cell (hanya kalau berubah).
      const c = theme.color();
      if (c !== lastTheme) {
        lastTheme = c;
        theme.broadcast([tabs?.panel, tabs?.downloadsPanel, tabs?.suggest].map((p) => p?.view.webContents)
          .concat(...['settings', 'history', 'bookmarks'].map((n) => tabs?.pageContents(n) || [])));
      }
    },
  });
  // Tunggu pemblokir siap (maksimal 2 detik) supaya tab pertama sudah terlindungi.
  await Promise.race([adblock.init(ses), new Promise((r) => setTimeout(r, 2000))]);

  createWindow();
});

app.on('window-all-closed', () => app.quit());
