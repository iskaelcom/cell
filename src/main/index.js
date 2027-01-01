// Titik masuk Cell Browser.
const { app, BaseWindow, BrowserWindow, nativeTheme, session } = require('electron');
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
const { BookmarkFolderPanel } = require('./bookmark-folder-panel');
const { BookmarkBubble } = require('./bookmark-bubble');
const { CommandPalette } = require('./command-palette');
const { PolesPanel } = require('./poles-panel');
const { QrPanel } = require('./qr-panel');
const videoGrab = require('./video-grab');
const { RecordPanel } = require('./record-panel');
const { MemoryPanel } = require('./memory-panel');
const { ImagesPanel } = require('./images-panel');
const { NotesPanel } = require('./notes-panel');
const { PasswordPanel } = require('./password-panel');
const passwords = require('./passwords');
const siteNotes = require('./site-notes');
const highlights = require('./highlights');
const siteLimits = require('./site-limits');
const { Peek } = require('./peek');
const pagePrompts = require('./page-prompts');
const { isAsk } = require('./ask');
const { isEditor } = require('./shot-editor');
const shortcuts = require('./shortcuts');
const unsaved = require('./unsaved');
const { BookmarksBar } = require('./bookmarks-bar');
const { FindBar } = require('./find-bar');
const theme = require('./theme');
const downloads = require('./downloads');
const history = require('./history');
const sandboxes = require('./sandboxes');
const permissions = require('./permissions');
const exitCleaner = require('./exit-cleaner');
const { registerSettingsIpc } = require('./settings-page');
const { registerHistoryIpc } = require('./history-page');
const { nodeOf } = require('./trails');
const { registerBookmarksIpc } = require('./bookmarks-page');
const { registerNewTabIpc } = require('./newtab-page');
const privateLock = require('./private-lock');
const dockProgress = require('./dock-progress');
const windowBounds = require('./window-bounds');
const tabRecord = require('./tab-record');
const recall = require('./recall');
const bookmarks = require('./bookmarks');
require('./screenshot-thumb').registerThumbIpc();

// Ikon aplikasi (sumber: assets/icon.svg → icon.png 1024 px & icon.icns).
const APP_ICON = path.join(__dirname, '../../assets/icon.png');

privacy.applySwitches();

// Semua jendela Cell: jendela biasa (menyimpan sesi) dan jendela privat.
const windows = new Set(); // TabManager per jendela
let lastTheme = null;

// Penanda "Cell sedang berjalan". Kalau masih ada saat Cell dibuka, berarti sebelumnya tertutup tidak wajar.
const fs = require('fs');
let previousRunCrashed = false;
function markRunning() {
  const lock = path.join(app.getPath('userData'), 'running.lock');
  previousRunCrashed = fs.existsSync(lock);
  try { fs.writeFileSync(lock, String(process.pid)); } catch { /* abaikan */ }
  app.on('will-quit', () => { try { fs.unlinkSync(lock); } catch { /* abaikan */ } });
}

const allTabs = () => [...windows];
let quitting = false; // ⌘Q: semua jendela ditutup, sesi jendela utama jangan ditimpa jendela lain
app.on('before-quit', (e) => {
  if (unsaved.guardQuit(app, allTabs(), e)) return; // ada perubahan belum disimpan? tanya dulu
  quitting = true;
  // Penyimpanan yang masih menunggu (ditunda sebentar setelah perubahan): tulis sekarang.
  for (const store of [siteNotes, highlights, require('./reading-spots'), require('./drafts'), siteLimits, history, downloads, bookmarks, require('./reading-list')]) store.flush();
  recall.close();
});
// Jendela yang sedang aktif (untuk menu & shortcut); kalau tidak ada yang fokus, jendela terakhir.
function currentTabs() {
  const focused = BaseWindow.getFocusedWindow(); // termasuk jendela potongan melayang: milik jendela asalnya
  return allTabs().find((t) => t.win === focused || t.tabs.some((x) => x.float?.win === focused && focused)) || allTabs().at(-1) || null;
}
// Menu memanggil "tabs.xxx": diteruskan ke jendela yang sedang aktif.
const tabsProxy = new Proxy({}, {
  get(_t, key) {
    const tabs = currentTabs();
    if (!tabs) return () => {};
    const v = tabs[key];
    // Jendela privat terkunci: shortcut menu (⌘T, ⌘W, ⌘L, …) tidak berbuat apa-apa.
    // ⌘; tetap boleh (tekan kedua menyembunyikan yang sudah terkunci).
    // Begitu juga selama jendela tanya (login, pilih layar) sedang terbuka.
    const focused = BrowserWindow.getFocusedWindow();
    // Jendela coret screenshot: Tutup Tab menutup jendela itu, shortcut lain tidak menyentuh tab di belakangnya.
    if (isEditor(focused) && typeof v === 'function') return key === 'closeActive' ? () => focused.close() : () => {};
    if (isAsk(focused) && typeof v === 'function' && key !== 'lockPrivateNow') return () => {};
    if (privateLock.blocksInput(tabs) && typeof v === 'function' && key !== 'lockPrivateNow') return () => {};
    return typeof v === 'function' ? v.bind(tabs) : v;
  },
});
const rebuildMenu = () => buildAppMenu(tabsProxy);
// Pemilik sebuah webContents (tab di jendela mana pun).
const ownerOf = (wc) => allTabs().find((t) => t.panes.some((x) => x.view.webContents === wc)) || null;

// Pemilik halaman web: tab, atau jendela intip tautan.
const pageOwner = (wc) => ownerOf(wc) || allTabs().find((t) => t.peek?.page?.webContents === wc) || null;
pagePrompts.install({ find: pageOwner, blocked: (tabs, wc) => tabs.locked || (tabs.privateLocked && wc.session !== session.defaultSession) });

// ---- Sandbox privat ----
// Setiap sandbox baru disiapkan sekali: perlindungan privasi, pemblokir iklan (pengaturan situs sementara), unduhan.
sandboxes.configure((partition) => privacy.preparePrivateSession(partition, () => currentTabs()?.win, (ses) => {
  adblock.attachSession(ses);
  adblock.markPrivate(ses);
  permissions.markTemporary(ses);
  pagePrompts.setupScreenShare(ses, pageOwner);
  downloads.track(ses, { ephemeral: true });
  videoGrab.watch(ses);
}));

// Sandbox dilepas: hapus cookie/cache/login, riwayat privat, dan pengaturan situs sementaranya.
sandboxes.events.on('released', (id, partition) => {
  privacy.clearPrivatePartition(partition);
  history.clear({ private: true, sandbox: id });
  adblock.forgetPrivate(session.fromPartition(partition));
  permissions.forgetTemporary(session.fromPartition(partition));
  require('./third-party-cookies').forget(session.fromPartition(partition));
  require('./autoplay').forget(session.fromPartition(partition));
  for (const tabs of allTabs()) tabs.emit();
});

const sandboxInUse = (id) => allTabs().some((t) => t.panes.some((x) => x.private && x.sandbox === id));
const releaseIfUnused = (id) => { if (id && !sandboxInUse(id)) sandboxes.release(id); };

function createWindow({ privateWindow = false, restore = false, empty = false, at = null } = {}) {
  const place = windowBounds.initial(currentTabs()?.win, at);
  const win = new BrowserWindow({
    ...place.bounds,
    minWidth: windowBounds.MIN.width,
    minHeight: windowBounds.MIN.height,
    title: privateWindow ? t('Cell — Privat') : 'Cell',
    ...(process.platform === 'darwin' ? {
      titleBarStyle: 'hiddenInset',
      trafficLightPosition: { x: 14, y: 13 },
      // Efek kaca macOS: toolbar setengah tembus memperlihatkan blur di balik jendela.
      vibrancy: 'under-window',
      visualEffectState: 'followWindow',
      backgroundColor: '#00000000',
    } : {
      // Windows/Linux: toolbar Cell jadi bilah judul; tombol minimize/maximize/close bawaan di kanan
      // (warnanya diikutkan ke toolbar di tabs.syncTitleBar). Menu aplikasi lewat tombol ☰.
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: nativeTheme.shouldUseDarkColors ? '#2a2a2c' : '#ececec', symbolColor: nativeTheme.shouldUseDarkColors ? '#ececec' : '#222222', height: 40 },
      autoHideMenuBar: true,
      icon: APP_ICON, // ikon di taskbar & Alt+Tab
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#2a2a2c' : '#ececec',
    }),
    webPreferences: {
      preload: path.join(__dirname, '../preload/toolbar.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.setMaxListeners(30); // banyak panel memasang pendengar resize/closed sendiri-sendiri
  if (place.maximized) win.maximize();
  if (!privateWindow) windowBounds.track(win);

  const tabs = new TabManager(win, { privateWindow, persist: !privateWindow && !allTabs().some((t) => t.persist) });
  windows.add(tabs);
  // Workspace baru dari menu toolbar: perbarui shortcut ⌃1–9, tombol workspace & halaman Pengaturan.
  tabs.onWorkspacesChanged = () => {
    rebuildMenu();
    for (const other of allTabs()) other.emit();
    for (const wc of allTabs().flatMap((x) => x.pageContents('settings'))) if (!wc.isDestroyed()) wc.reload();
  };
  tabs.bar = new BookmarksBar(win, {
    open: (url, newTab) => tabs.openBookmarkUrl(url, newTab),
    menu: (id, x, y) => tabs.bookmarkMenu(id, x, y),
    overflow: (ids, x, y) => tabs.bookmarkOverflow(ids, x, y),
    folder: (id, x, y) => tabs.folderPanel?.toggle(id, x, y),
    drag: (dragging) => tabs.setBarHover('drag', dragging),
    hover: (inside) => tabs.setBarHover('bar', inside),
  });
  tabs.find = new FindBar(win, tabs);
  tabs.bubble = new BookmarkBubble(win);
  tabs.palette = new CommandPalette(win, tabs);
  tabs.polesPanel = new PolesPanel(win, tabs);
  tabs.memoryPanel = new MemoryPanel(win, tabs, allTabs);
  tabs.imagesPanel = new ImagesPanel(win, tabs); // unduh semua gambar di halaman
  tabs.recordPanel = new RecordPanel(win, tabs); // opsi rekam tab jadi video (opsional)
  tabs.qrPanel = new QrPanel(win, tabs); // kirim ke HP lewat QR (opsional)
  tabs.notesPanel = new NotesPanel(win, tabs); // catatan per situs (opsional)
  tabs.passwordPanel = new PasswordPanel(win, tabs); // isi & simpan kata sandi (opsional)
  tabs.peek = new Peek(win, tabs); // intip tautan dengan ⇧+klik (opsional)
  tabs.folderPanel = new BookmarkFolderPanel(win, {
    open: (url, newTab) => tabs.openBookmarkUrl(url, newTab),
    onVisible: (shown) => tabs.setBarHover('folder', shown), // bilah markah auto-hide tetap tampil selama popup terbuka
  });
  tabs.openPrivateWindow = () => createWindow({ privateWindow: true });
  tabs.openWindow = () => createWindow(); // ⌘N: jendela biasa baru
  tabs.openEmptyWindow = (isPrivate, at) => createWindow({ privateWindow: isPrivate, empty: true, at }); // diisi tab pindahan
  tabs.otherWindows = () => allTabs().filter((x) => x !== tabs);
  privateLock.attach(tabs); // kunci jendela/tab privat setelah lama tidak difokus (opsional)
  tabs.onPrivateClosed = (sandboxId) => releaseIfUnused(sandboxId);

  tabs.downloadsPanel = new DownloadsPanel(win);
  tabs.suggest = new SuggestPanel(win, {
    // Hasil hitungan disalin: kolom alamat dilepas dulu supaya pesannya terlihat.
    copied: (text) => { tabs.focusPage(); setTimeout(() => tabs.flash(text), 80); },
    navigate: (url) => tabs.navigate(url),
    context: () => ({ private: !!tabs.active?.private, sandbox: tabs.active?.sandbox || null }),
  });
  tabs.panel = new ShieldPanel(win, tabs, {
    openSettings: () => tabs.openSettings('adblock'),
    pickElement: () => tabs.pickElement(),
  });
  // Bilah markah berubah di satu jendela: perbarui semua jendela & tanda centang menu.
  tabs.onFocusModeChanged = () => { for (const other of allTabs()) other.applyFocusMode(); rebuildMenu(); };
  tabs.onBarChanged = () => { for (const other of allTabs()) if (other !== tabs) other.emit(); rebuildMenu(); };

  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  win.webContents.once('did-finish-load', () => {
    if (restore) tabs.restoreOrNew({ crashed: previousRunCrashed });
    else if (!empty) tabs.create();
  });
  // Toolbar dimuat ulang (misalnya setelah ganti bahasa): kirim ulang state tab.
  win.webContents.on('did-finish-load', () => tabs.emit());
  win.on('focus', () => { tabs.focusedAt = Date.now(); rebuildMenu(); });
  win.on('close', (e) => { if (!unsaved.guardWindow(tabs, e)) tabs.saveSession(); });
  win.on('closed', () => {
    const used = [...new Set(tabs.panes.filter((x) => x.private).map((x) => x.sandbox))];
    windows.delete(tabs);
    if (tabs.trailsOpen) history.events.emit('open'); // tanda "Terbuka" di halaman Jejak jendela lain
    // Jendela penyimpan sesi ditutup sementara jendela biasa lain masih terbuka (bukan saat keluar dari Cell):
    // tugas menyimpan sesi pindah ke jendela itu, supaya sesi yang dipulihkan nanti berisi tab yang memang masih terbuka.
    if (tabs.persist && !quitting) {
      const next = allTabs().find((x) => !x.privateWindow);
      if (next) { next.persist = true; next.saveSession(); }
    }
    // Sandbox privat yang tidak dipakai jendela lain: hapus datanya.
    used.forEach(releaseIfUnused);
    rebuildMenu();
  });
  rebuildMenu();
  return tabs;
}

// Menu dibangun ulang dan semua tampilan Cell (bukan halaman web) dimuat ulang supaya teksnya yang terbaru.
function refreshTexts(except = null) {
  rebuildMenu();
  for (const tabs of allTabs()) {
    if (tabs.win.isDestroyed()) continue;
    tabs.win.webContents.reload();
    for (const p of [tabs.panel, tabs.downloadsPanel, tabs.suggest]) { p?.hide(); p?.lv.reload(); }
    tabs.find?.close(); tabs.find?.lv.reload();
    tabs.bar?.lv.reload();
    tabs.relabel(except);
  }
}
// Shortcut diubah dari halaman Pengaturan: halaman itu sendiri tidak dimuat ulang (settings-shortcuts.js).
shortcuts.events.on('changed', () => refreshTexts('settings'));
// Bahasa diganti.
i18n.events.on('changed', () => {
  refreshTexts();
  app.setAboutPanelOptions({ applicationName: 'Cell', applicationVersion: app.getVersion(), credits: t('Browser kecil dan sederhana. Tanpa telemetry.'), iconPath: APP_ICON });
});

app.whenReady().then(async () => {
  markRunning();
  exitCleaner.install();
  unsaved.watchShutdown();
  app.userAgentFallback = privacy.cleanUA(app.userAgentFallback);
  app.setAboutPanelOptions({
    applicationName: 'Cell',
    applicationVersion: app.getVersion(),
    credits: t('Browser kecil dan sederhana. Tanpa telemetry.'),
    iconPath: APP_ICON,
  });
  // Ikon Dock saat dijalankan lewat `npm start` (Cell.app yang sudah dipaketkan memakai assets/icon.icns).
  if (process.platform === 'darwin' && !app.isPackaged) app.dock?.setIcon(APP_ICON);

  const ses = session.defaultSession;
  privacy.applyDoh();
  await require('./proxy').apply(ses); // sebelum permintaan jaringan pertama
  privacy.setupSession(ses, () => currentTabs()?.win);
  downloads.track(ses);
  videoGrab.watch(ses);
  pagePrompts.setupScreenShare(ses, pageOwner);
  const isPage = (name) => (wc) => allTabs().some((t) => t.isPage(wc, name));
  const pageContents = (name) => allTabs().flatMap((t) => t.pageContents(name));
  // Buka alamat di jendela tempat halaman Cell itu berada.
  const openFrom = (wc, url, background) => (ownerOf(wc) || currentTabs())?.create(url, { activate: !background });
  // Pengaturan berubah (dari halaman Pengaturan atau dari tab baru): perbarui semua yang terkait.
  siteLimits.sync(allTabs);
  const settingsChanged = () => {
    siteLimits.sync();
    recall.sync(allTabs);
    for (const tabs of allTabs()) { tabs.syncFloats(); tabs.syncSplit(); tabs.syncPhones(); tabs.syncWorkspaces(); tabs.panel?.update(); tabs.applyFocusMode(); tabs.syncPasswords(); tabs.emit(); }
    rebuildMenu(); // label ⇧⌘N, centang bilah markah, dll.
    // Halaman tab baru yang sudah terbuka: ambil ulang jadwal sholat (kota/aktif bisa berubah).
    for (const wc of pageContents('newtab')) if (!wc.isDestroyed()) wc.send('nt:refresh');
    // Warna tema ke popup & halaman Cell (hanya kalau berubah).
    const c = theme.color();
    if (c !== lastTheme) {
      lastTheme = c;
      theme.broadcast(allTabs().flatMap((tabs) => [tabs.panel, tabs.downloadsPanel, tabs.suggest, tabs.find].map((p) => p?.lv.webContents()))
        .concat(...['settings', 'history', 'bookmarks', 'newtab'].map(pageContents)));
    }
    for (const wc of pageContents('settings')) if (!wc.isDestroyed()) wc.send('cs:refresh');
  };
  // Macro: mulai/berhenti merekam, disimpan, dihapus → menu, toolbar & Pengaturan ikut diperbarui.
  const macros = require('./macros');
  macros.events.on('changed', settingsChanged);
  // Catatan situs berubah → titik di ikon catatan & daftar di Pengaturan diperbarui.
  siteNotes.events.on('changed', () => { for (const tabs of allTabs()) tabs.emit(); for (const wc of pageContents('settings')) if (!wc.isDestroyed()) wc.send('cs:refresh'); });
  passwords.events.on('changed', () => { for (const tabs of allTabs()) tabs.emit(); for (const wc of pageContents('settings')) if (!wc.isDestroyed()) wc.send('cs:refresh'); });
  permissions.events.on('changed', () => { for (const wc of pageContents('settings')) if (!wc.isDestroyed()) wc.send('cs:refresh'); });
  highlights.events.on('changed', () => { for (const wc of pageContents('settings')) if (!wc.isDestroyed()) wc.send('cs:refresh'); });
  bookmarks.events.on('undo', rebuildMenu); // "Urungkan Hapus Markah" muncul/hilang
  videoGrab.events.on('changed', (wc) => { for (const tabs of allTabs()) if (!wc || tabs.active?.view.webContents === wc) tabs.emit(); });
  tabRecord.events.on('changed', () => { for (const tabs of allTabs()) tabs.emit(); rebuildMenu(); });
  privateLock.events.on('changed', settingsChanged); // jendela privat disembunyikan/dimunculkan → Pengaturan diperbarui
  macros.events.on('progress', () => { for (const tabs of allTabs()) tabs.emit(); rebuildMenu(); });
  // Lupa password kunci privat: tutup semua jendela & tab privat (isinya memang hilang saat ditutup).
  const closeAllPrivate = () => {
    for (const tabs of allTabs()) {
      if (tabs.privateWindow) { if (!tabs.win.isDestroyed()) { tabs.closeApproved = true; tabs.win.close(); } }
      else { privateLock.closePrivateTabs(tabs); privateLock.unlock(tabs); }
    }
  };
  privateLock.registerLockIpc((wc) => allTabs().find((x) => x.lockView?.webContents === wc) || null, closeAllPrivate);
  registerNewTabIpc({
    isNewTab: isPage('newtab'),
    newTabContents: () => pageContents('newtab'),
    onChanged: () => settingsChanged(),
    typeToAddress: (wc, text) => ownerOf(wc)?.typeToAddress(text),
    openUrl: (wc, url, background) => ownerOf(wc)?.openFromNewTab(wc, url, background),
  });
  registerBookmarksIpc({
    isBookmarks: isPage('bookmarks'),
    bookmarksContents: () => pageContents('bookmarks'),
    openUrl: (url, background, wc) => openFrom(wc, url, background),
  });
  registerHistoryIpc({
    isHistory: isPage('history'),
    isPrivate: (wc) => !!ownerOf(wc)?.privateWindow,
    // Riwayat Privat menampilkan situs dari sandbox-sandbox di jendela ini.
    sandboxesOf: (wc) => {
      const owner = ownerOf(wc);
      if (!owner) return [];
      return [...new Set([...owner.panes.filter((x) => x.private).map((x) => x.sandbox), owner.windowSandbox?.id].filter(Boolean))];
    },
    historyContents: () => pageContents('history'),
    openUrl: (url, background, wc) => openFrom(wc, url, background),
    onSetting: () => settingsChanged(),
    openNodes: () => new Set(allTabs().flatMap((w) => w.panes.map(nodeOf)).filter(Boolean)),
    // Semua halaman sebuah jejak atau cabang: jadi tab tidur di latar belakang, dimuat saat dibuka. Yang masih terbuka dilewati.
    openMany: (list, wc) => {
      const owner = ownerOf(wc);
      if (!owner) return;
      const seen = new Set(owner.panes.map((p) => p.url));
      let n = 0;
      for (const e of list) {
        if (seen.has(e.url) || n >= 50) continue;
        seen.add(e.url);
        owner.create(e.url, { activate: false, private: owner.privateWindow, sleep: { title: e.title, favicon: e.favicon } }).trailResume = e.id;
        n++;
      }
      owner.flash(n ? t('{n} tab dibuka', { n }) : t('Semua halamannya sudah terbuka'));
    },
    // Masih terbuka di jendela ini: pindah ke tabnya. Kalau tidak: buka lagi, dan jejaknya dilanjutkan dari situ.
    openNode: (entry, background, wc) => {
      const owner = ownerOf(wc);
      const shown = owner?.panes.find((p) => nodeOf(p) === entry.id);
      if (shown && !background) { owner.activate(owner.stripOf(shown).id); owner.paneFocused(shown); return; }
      const tab = openFrom(wc, entry.url, background);
      if (tab) tab.trailResume = entry.id;
    },
  });
  dockProgress.start(() => BrowserWindow.getAllWindows());
  recall.sync(allTabs);
  registerSettingsIpc({
    playMacro: (id, csv) => { const tabs = currentTabs(); if (tabs) require('./macros').play(tabs, id, csv); },
    forgotLockPassword: () => privateLock.forgot(closeAllPrivate),
    isSettings: isPage('settings'),
    settingsContents: () => pageContents('settings'),
    setBookmarksBarMode: (mode) => currentTabs()?.setBookmarksBarMode(mode),
    getBookmarksBarMode: () => currentTabs()?.bookmarksBarMode() || 'never',
    onChanged: settingsChanged,
  });
  // Tunggu pemblokir siap (maksimal 2 detik) supaya tab pertama sudah terlindungi.
  await Promise.race([adblock.init(ses), new Promise((r) => setTimeout(r, 2000))]);

  createWindow({ restore: true });
});

app.on('window-all-closed', () => app.quit());
// Klik ikon Dock saat tidak ada jendela yang tampil (misalnya hanya tersisa jendela privat tersembunyi): buka jendela biasa.
app.on('activate', () => { if (app.isReady() && windows.size && ![...windows].some((t) => !t.win.isDestroyed() && t.win.isVisible())) createWindow(); });
