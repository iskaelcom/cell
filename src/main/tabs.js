// Manajemen tab: satu WebContentsView per tab, ditempatkan di bawah toolbar.
const { WebContentsView, ipcMain, Menu, nativeTheme } = require('electron');
const path = require('path');
const settings = require('./settings');
const adblock = require('./adblock');
const downloads = require('./downloads');
const history = require('./history');
const bookmarks = require('./bookmarks');
const { t } = require('./i18n');
const { SECTIONS } = require('./settings-page');
const { pickElement } = require('./picker');
const { hamburgerMenu, pageContextMenu } = require('./menu');

const TOOLBAR_HEIGHT = 40;
const BOOKMARKS_BAR_HEIGHT = 30;
const pageBackground = () => (nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#ffffff');
const isBlank = (url) => !url || url === 'about:blank';

const SAFE_PREFS = { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true };
// Tab web memakai preload kecil yang hanya melaporkan warna atas halaman (untuk warna toolbar).
const WEB_PREFS = { ...SAFE_PREFS, preload: path.join(__dirname, '../preload/page.js') };

// Halaman internal (cell://...). Tab ini punya akses ke data Cell, jadi tidak boleh membuka situs web.
const PAGES = {
  settings: { file: 'settings.html', preload: 'settings.js', title: 'Pengaturan' },
  history: { file: 'history.html', preload: 'history.js', title: 'Riwayat' },
  bookmarks: { file: 'bookmarks.html', preload: 'bookmarks.js', title: 'Markah' },
};
const isInternal = (url) => String(url || '').startsWith('cell://');
const pageOf = (url) => {
  const m = String(url || '').match(/^cell:\/\/([a-z]+)/);
  return m && PAGES[m[1]] ? m[1] : null;
};

class TabManager {
  constructor(win) {
    this.win = win;
    this.tabs = [];
    this.activeId = null;
    this.nextId = 1;
    this.closedUrls = [];
    this.editingAddress = false;

    win.on('resize', () => this.layout());
    // Electron memberi fokus ke toolbar setiap kali jendela aktif lagi. Kembalikan ke halaman,
    // kecuali pengguna memang sedang mengedit URL; kalau tidak, ketikan di situs masuk ke toolbar.
    win.on('focus', () => setImmediate(() => {
      if (!this.editingAddress && !isBlank(this.active?.url)) this.active.view.webContents.focus();
    }));
    nativeTheme.on('updated', () => this.tabs.forEach((t) => t.view.setBackgroundColor(pageBackground())));
    this.panel = null; // popup perisai, dipasang dari index.js

    // Statistik pemblokir berubah: perbarui angka di perisai dan isi popup (dibatasi 4x per detik).
    adblock.events.on('stats', (id) => { if (id === this.active?.view.webContents.id) this.statsSoon(); });
    adblock.events.on('status', () => this.statsSoon());
    downloads.events.on('changed', () => this.emit());
    bookmarks.events.on('changed', () => this.emit());
    this.registerIpc();
  }

  // ---- Latar toolbar buram: potongan bagian atas halaman, diburamkan di toolbar ----
  backdropSoon() {
    if (this.backdropBusy) { this.backdropAgain = true; return; }
    this.backdropBusy = true;
    this.captureBackdrop().finally(() => {
      setTimeout(() => {
        this.backdropBusy = false;
        if (this.backdropAgain) { this.backdropAgain = false; this.backdropSoon(); }
      }, 90); // paling banyak ±10x per detik
    });
  }

  async captureBackdrop() {
    const tab = this.active;
    let url = null;
    if (tab && !tab.internal && /^https?:/.test(tab.url) && settings.get('tintToolbar') !== false) {
      try {
        const { width } = tab.view.getBounds();
        const img = await tab.view.webContents.capturePage({ x: 0, y: 0, width, height: 64 });
        // Kecilkan: lebih ringan dikirim, dan nanti diburamkan juga di toolbar.
        if (!img.isEmpty()) url = img.resize({ width: Math.max(80, Math.round(width / 6)), quality: 'good' }).toDataURL();
      } catch { /* halaman sedang berganti */ }
    }
    if (tab !== this.active || this.win.isDestroyed()) return;
    this.win.webContents.send('backdrop', url);
    this.bar?.view.webContents.send('backdrop', url);
  }

  // Kirim state paling banyak ±8x per detik (dipakai saat warna berubah selama scroll).
  emitSoon() {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => { this.emitTimer = null; this.emit(); }, 120);
  }

  statsSoon() {
    if (this.statsTimer) return;
    this.statsTimer = setTimeout(() => {
      this.statsTimer = null;
      this.emit();
      this.panel?.update();
    }, 250);
  }

  // Pemilih elemen: blokir elemen yang dipilih di halaman aktif.
  async pickElement() {
    const wc = this.active?.view.webContents;
    if (!wc || this.active.internal || isBlank(wc.getURL())) return;
    const selector = await pickElement(wc);
    if (!selector) return;
    let host;
    try { host = new URL(wc.getURL()).hostname; } catch { return; }
    wc.insertCSS(`${selector} { display: none !important; }`).catch(() => {});
    adblock.addElementFilter(host, selector);
  }

  // Buka (atau pindah ke) halaman internal, misalnya Pengaturan di bagian tertentu.
  openPage(name, hash) {
    if (!PAGES[name]) return;
    const existing = this.tabs.find((t) => t.internal === name);
    if (existing) {
      this.activate(existing.id);
      if (hash) existing.view.webContents.send('page:hash', hash);
    } else {
      this.create(`cell://${name}${hash ? '#' + hash : ''}`);
    }
  }

  openSettings(section = 'general') {
    this.openPage('settings', SECTIONS.includes(section) ? section : 'general');
  }

  openHistory() {
    this.openPage('history');
  }

  // Mode bilah markah: 'always' (selalu), 'newtab' (hanya di tab kosong), 'never' (sembunyikan).
  bookmarksBarMode() {
    const mode = settings.get('bookmarksBar');
    if (['always', 'newtab', 'never'].includes(mode)) return mode;
    return settings.get('showBookmarksBar') ? 'always' : 'never'; // setelan lama
  }

  bookmarksBarVisible() {
    const mode = this.bookmarksBarMode();
    // Di tab berisi halaman, bilah hanya muncul saat kursor di toolbar/bilah (tidak menutupi header situs).
    if (mode === 'always') return this.bookmarksBarFloating() ? !!this.barRevealed : true;
    if (mode === 'newtab') return !!this.active && !this.active.internal && isBlank(this.active.url);
    return false;
  }

  // Mode "Selalu" di tab berisi halaman: bilah mengambang di atas halaman (tidak mendorongnya).
  bookmarksBarFloating() {
    return this.bookmarksBarMode() === 'always' && !!this.active && !isBlank(this.active.url);
  }

  toolbarHeight() {
    const pushes = this.bookmarksBarVisible() && !this.bookmarksBarFloating();
    return TOOLBAR_HEIGHT + (pushes ? BOOKMARKS_BAR_HEIGHT : 0);
  }

  // Kursor masuk/keluar toolbar atau bilah markah.
  setBarHover(part, inside) {
    this.barHover = { ...(this.barHover || {}), [part]: !!inside };
    const any = Object.values(this.barHover).some(Boolean);
    clearTimeout(this.barHideTimer);
    if (any) {
      if (!this.barRevealed) { this.barRevealed = true; this.emit(); }
    } else if (this.barRevealed) {
      // Jeda singkat supaya tidak berkedip saat kursor pindah dari toolbar ke bilah.
      this.barHideTimer = setTimeout(() => { this.barRevealed = false; this.emit(); }, 350);
    }
  }

  setBookmarksBarMode(mode) {
    if (!['always', 'newtab', 'never'].includes(mode)) return;
    const current = this.bookmarksBarMode();
    if (mode !== current && current !== 'always') settings.set('bookmarksBarPrevious', current);
    settings.set('bookmarksBar', mode);
    this.layout();
    this.emit();
    this.onBarChanged?.();
  }

  // ⇧⌘B: saklar cepat antara "Selalu" dan mode sebelumnya (bawaan: sembunyikan).
  toggleBookmarksBar() {
    if (this.bookmarksBarMode() === 'always') this.setBookmarksBarMode(settings.get('bookmarksBarPrevious') || 'never');
    else this.setBookmarksBarMode('always');
  }

  setBookmarksBar(show) { // dipakai menu klik kanan bilah ("Sembunyikan Bilah Markah")
    this.setBookmarksBarMode(show ? 'always' : 'never');
  }

  // ---- Aksi dari bilah markah ----
  openBookmarkUrl(url, newTab) {
    if (!bookmarks.bookmarkable(url)) return;
    if (newTab || this.active?.internal) this.create(url, { activate: newTab !== 'background' });
    else this.navigate(url);
  }

  bookmarkMenu(id, x, y) {
    const b = bookmarks.search().find((m) => m.id === id);
    if (!b) return;
    Menu.buildFromTemplate([
      { label: t('Buka'), click: () => this.navigate(b.url) },
      { label: t('Buka di Tab Baru'), click: () => this.create(b.url) },
      { label: t('Salin Alamat'), click: () => require('electron').clipboard.writeText(b.url) },
      { type: 'separator' },
      { label: t('Hapus markah'), click: () => bookmarks.remove(b.id) },
      { type: 'separator' },
      { label: t('Kelola Markah…'), click: () => this.openBookmarks() },
      { label: t('Sembunyikan Bilah Markah'), click: () => this.setBookmarksBar(false) },
    ]).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  }

  bookmarkOverflow(ids, x, y) {
    const list = bookmarks.search().filter((m) => (ids || []).includes(m.id)).reverse();
    Menu.buildFromTemplate(list.map((b) => ({ label: b.title || b.url, click: () => this.navigate(b.url) })))
      .popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  }

  // Warna toolbar untuk tab aktif: null = netral (tab kosong, halaman internal, atau dimatikan).
  toolbarTint() {
    const chosen = settings.get('toolbarColor');
    // id dari palet, atau warna bebas '#rrggbb'; null = abu-abu bawaan
    const custom = settings.TOOLBAR_COLORS[chosen]?.color || (/^#[0-9a-f]{6}$/i.test(chosen || '') ? chosen : null);
    const tab = this.active;
    if (!tab || tab.internal || !/^https?:/.test(tab.url) || settings.get('tintToolbar') === false) return custom;
    return tab.themeColor || tab.pageColor || custom;
  }

  openBookmarks() {
    this.openPage('bookmarks');
  }

  // ⌘D / ikon bintang: tandai atau hapus tanda halaman aktif.
  toggleBookmark() {
    const tab = this.active;
    if (!tab || tab.internal || !bookmarks.bookmarkable(tab.url)) return;
    bookmarks.toggle(tab.url, tab.title, tab.favicon);
  }

  isPage(webContents, name) {
    return this.tabs.some((t) => t.internal === name && t.view.webContents === webContents);
  }

  pageContents(name) {
    return this.tabs.filter((t) => t.internal === name).map((t) => t.view.webContents);
  }

  // Setelah bahasa diganti: muat ulang halaman internal dan perbarui judulnya.
  relabel() {
    for (const tab of this.tabs) {
      if (!tab.internal) continue;
      tab.title = t(PAGES[tab.internal].title);
      tab.view.webContents.reload();
    }
    this.emit();
  }

  isSettings(webContents) { return this.isPage(webContents, 'settings'); }
  settingsContents() { return this.pageContents('settings'); }

  get active() {
    return this.tabs.find((t) => t.id === this.activeId);
  }

  create(url, { activate = true, index } = {}) {
    const internal = pageOf(url);
    if (isInternal(url) && !internal) url = 'cell://settings'; // halaman internal tak dikenal
    const page = PAGES[internal || 'settings'];
    const prefs = internal
      ? { ...SAFE_PREFS, spellcheck: false, preload: path.join(__dirname, '../preload', page.preload) }
      : WEB_PREFS;
    const view = new WebContentsView({ webPreferences: prefs });
    view.setBackgroundColor(pageBackground());
    const tab = { id: this.nextId++, view, title: '', url: url || '', favicon: null, loading: false, fullscreen: false, internal };

    // Tab baru di ujung kanan (supaya posisi tab lain tidak bergeser), kecuali diminta di posisi tertentu.
    if (index === undefined) this.tabs.push(tab);
    else this.tabs.splice(index, 0, tab);
    this.wire(tab);

    if (internal) {
      tab.url = `cell://${internal}`;
      tab.title = t(page.title);
      const hash = String(url).split('#')[1] || '';
      view.webContents.loadFile(path.join(__dirname, '../renderer', page.file), hash ? { hash } : {}).catch(() => {});
    } else if (url) {
      view.webContents.loadURL(url).catch(() => {});
    }
    if (activate) this.activate(tab.id);
    else this.emit();
    return tab;
  }

  wire(tab) {
    const wc = tab.view.webContents;
    const changed = () => { this.emit(); this.saveSoon(); };

    wc.on('page-title-updated', (_e, title) => {
      tab.title = title;
      if (!tab.internal) history.update(tab.url, { title });
      if (tab.id === this.activeId) this.win.setTitle(title);
      this.emit();
    });
    wc.on('did-navigate', (_e, url) => {
      if (tab.internal) return;
      tab.url = url;
      tab.favicon = null;
      tab.pageColor = null;
      history.visit(url, wc.getTitle());
      changed();
    });
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => { if (isMainFrame && !tab.internal) { tab.url = url; changed(); } });
    // Tab Settings tidak boleh berpindah ke halaman lain; link dibuka di tab biasa.
    wc.on('will-navigate', (e, url) => {
      if (!tab.internal) return;
      e.preventDefault();
      if (/^https?:/.test(url)) this.create(url);
    });
    wc.on('page-favicon-updated', (_e, icons) => {
      tab.favicon = icons[0] || null;
      if (!tab.internal) { history.update(tab.url, { favicon: tab.favicon }); bookmarks.touch(tab.url, tab.favicon); }
      this.emit();
    });
    wc.on('did-start-loading', () => { tab.loading = true; this.emit(); });
    wc.on('did-stop-loading', () => { tab.loading = false; tab.title ||= wc.getTitle(); this.emit(); if (tab.id === this.activeId) this.backdropSoon(); });
    // Warna tema situs (<meta name="theme-color">), dipakai lebih dulu seperti di Safari.
    wc.on('did-change-theme-color', (_e, color) => { tab.themeColor = color || null; this.emit(); });
    wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
      if (!isMainFrame || code === -3) return; // -3 = ERR_ABORTED (biasa saat redirect)
      const html = `<meta charset="utf-8"><title>${t('Gagal memuat')}</title>
        <style>body{font:15px -apple-system,sans-serif;color:#888;display:grid;place-items:center;height:90vh;text-align:center}
        @media(prefers-color-scheme:dark){body{background:#1e1e1e}}</style>
        <div><h2>${t('Halaman tidak bisa dibuka')}</h2><p>${desc} (${code})</p></div>`;
      wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => { tab.url = url; this.emit(); }).catch(() => {});
    });

    // Link target=_blank jadi tab baru. Popup kecil (misalnya login OAuth) tetap jadi jendela,
    // karena butuh window.opener untuk bekerja.
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (disposition === 'new-window' && !tab.internal) {
        return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, webPreferences: SAFE_PREFS } };
      }
      this.create(url, { activate: disposition !== 'background-tab' });
      return { action: 'deny' };
    });

    wc.on('enter-html-full-screen', () => { tab.fullscreen = true; this.layout(); });
    wc.on('leave-html-full-screen', () => { tab.fullscreen = false; this.layout(); });
    wc.on('did-start-navigation', (d) => {
      if (d.isMainFrame && !d.isSameDocument) adblock.resetStats(wc.id);
    });
    wc.on('context-menu', (_e, params) => pageContextMenu(this, tab, params));
  }

  activate(id) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    const prev = this.active;
    this.panel?.hide();
    this.downloadsPanel?.hide();
    this.suggest?.hide();
    if (prev && prev !== tab) this.win.contentView.removeChildView(prev.view);
    this.activeId = id;
    this.win.contentView.addChildView(tab.view);
    this.bar?.raise(); // bilah markah tetap di atas halaman
    this.layout();
    this.backdropSoon();
    this.win.setTitle(tab.title || 'Cell');
    this.emit(); // kirim state dulu, supaya kolom URL sudah pindah ke tab ini sebelum diberi fokus
    if (isBlank(tab.url)) this.focusAddress();
    else this.focusPage();
    this.saveSoon();
  }

  close(id) {
    const i = this.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const [tab] = this.tabs.splice(i, 1);
    if (!isBlank(tab.url)) this.closedUrls.push(tab.url);
    if (id === this.activeId) {
      this.win.contentView.removeChildView(tab.view);
      this.activeId = null;
    }
    tab.view.webContents.close();

    if (!this.tabs.length) this.create();
    else if (this.activeId === null) this.activate(this.tabs[Math.min(i, this.tabs.length - 1)].id);
    else this.emit();
    this.saveSoon();
  }

  // Tutup beberapa tab sekaligus, tab `keepId` tetap terbuka dan jadi aktif.
  closeMany(ids, keepId) {
    if (keepId !== this.activeId && ids.includes(this.activeId)) this.activate(keepId);
    ids.forEach((id) => this.close(id));
  }

  reopen() {
    const url = this.closedUrls.pop();
    if (url) this.create(url);
  }

  select(index) {
    const tab = index < 0 ? this.tabs.at(-1) : this.tabs[index];
    if (tab) this.activate(tab.id);
  }

  cycle(step) {
    const i = this.tabs.findIndex((t) => t.id === this.activeId);
    const n = this.tabs.length;
    if (n > 1) this.activate(this.tabs[(i + step + n) % n].id);
  }

  navigate(input) {
    // Enter saat sebuah saran dipilih: buka alamat saran itu.
    const url = this.suggest?.resolve(input) || settings.toUrl(input);
    const tab = this.active;
    if (!url || !tab) return;
    if (isInternal(url)) { this.openPage(pageOf(url) || 'settings', url.split('#')[1]); return; }
    if (tab.internal) {
      // Mengetik alamat di tab Settings: buka di tab biasa di posisi yang sama, lalu tutup Settings.
      const i = this.tabs.indexOf(tab);
      this.create(url, { index: i + 1 });
      this.close(tab.id);
      return;
    }
    tab.url = url;
    tab.view.webContents.loadURL(url).catch(() => {});
    this.focusPage();
    this.emit();
  }

  focusPage() {
    this.win.webContents.send('blur-address');
    this.active?.view.webContents.focus();
  }

  back() { const h = this.active?.view.webContents.navigationHistory; if (h?.canGoBack()) h.goBack(); }
  forward() { const h = this.active?.view.webContents.navigationHistory; if (h?.canGoForward()) h.goForward(); }

  // Buka popup download dari menu/shortcut: toolbar yang tahu posisi tombolnya.
  showDownloads() {
    this.win.webContents.send('open-downloads');
  }

  focusAddress() {
    this.win.webContents.focus();
    this.win.webContents.send('focus-address');
  }

  layout() {
    const tab = this.active;
    if (!tab) return;
    const { width, height } = this.win.getContentBounds();
    const y = tab.fullscreen ? 0 : this.toolbarHeight();
    tab.view.setBounds({ x: 0, y, width, height: height - y });
  }

  // Kirim state ke toolbar.
  emit() {
    if (this.win.isDestroyed()) return;
    this.layout();
    this.bar?.update({
      tint: this.toolbarTint(),
      visible: this.bookmarksBarVisible(),
      floating: this.bookmarksBarFloating(),
      list: bookmarks.search().slice().reverse().map(({ id, title, url, favicon }) => ({ id, title, url, favicon })),
    });
    const history = this.active?.view.webContents.navigationHistory;
    this.win.webContents.send('state', {
      activeId: this.activeId,
      canBack: !!history?.canGoBack(),
      canForward: !!history?.canGoForward(),
      downloads: downloads.summary(),
      tint: this.toolbarTint(),
      bookmarked: !!this.active && !this.active.internal && bookmarks.has(this.active.url),
      shield: adblock.shieldState(this.active?.url, this.active?.view.webContents.id),
      tabs: this.tabs.map(({ id, title, url, favicon, loading }) => ({ id, title, url, favicon, loading })),
    });
  }

  // ---- Sesi ----
  saveSoon() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveSession(), 1000);
  }

  saveSession() {
    clearTimeout(this.saveTimer);
    const open = this.tabs.filter((t) => !isBlank(t.url) && !t.url.startsWith('data:'));
    settings.write('session.json', {
      urls: open.map((t) => t.url),
      active: Math.max(0, open.findIndex((t) => t.id === this.activeId)),
    });
  }

  restoreOrNew() {
    const session = settings.get('restoreSession') ? settings.read('session.json') : null;
    if (session?.urls?.length) {
      session.urls.forEach((url) => this.create(url, { activate: false }));
      this.activate((this.tabs[session.active] || this.tabs[0]).id);
    } else {
      this.create();
    }
  }

  // ---- IPC dari toolbar ----
  registerIpc() {
    const on = (channel, fn) => ipcMain.on(channel, (e, ...args) => {
      if (e.sender === this.win.webContents) fn(...args);
    });
    const popupAt = (menu, x, y) => menu.popup({ window: this.win, x: Math.round(x), y: Math.round(y) });

    on('tab:new', () => this.create());
    on('tab:close', (id) => this.close(id));
    on('tab:activate', (id) => this.activate(id));
    on('tab:navigate', (text) => this.navigate(text));
    on('nav:back', () => this.back());
    on('nav:forward', () => this.forward());
    on('nav:reload', () => this.active?.view.webContents.reload());
    on('nav:stop', () => this.active?.view.webContents.stop());
    on('ui:focusPage', () => this.focusPage());
    on('ui:shield', (right) => { this.downloadsPanel?.hide(); this.panel?.toggle(right); });
    on('ui:downloads', (right) => { this.panel?.hide(); this.downloadsPanel?.toggle(right); });
    on('ui:bookmark', () => this.toggleBookmark());
    // Warna atas halaman dari preload tab web (saat dimuat & saat di-scroll).
    ipcMain.on('page:topColor', (e, color) => {
      const tab = this.tabs.find((x) => x.view.webContents === e.sender);
      if (!tab || tab.internal || typeof color !== 'string' || color.length > 64) return;
      if (tab.pageColor === color) return;
      tab.pageColor = color;
      if (tab.id === this.activeId && !tab.themeColor) this.emitSoon();
    });
    ipcMain.on('page:scrolled', (e) => {
      if (this.active && this.active.view.webContents === e.sender) this.backdropSoon();
    });
    on('ui:toolbarHover', (inside) => this.setBarHover('toolbar', inside));
    on('ui:editing', (editing) => { this.editingAddress = !!editing; });
    on('ui:menu', (x, y) => popupAt(hamburgerMenu(this), x, y));
    on('ui:tabMenu', (id, x, y) => {
      const i = this.tabs.findIndex((t) => t.id === id);
      if (i < 0) return;
      const others = this.tabs.filter((t) => t.id !== id).map((t) => t.id);
      const right = this.tabs.slice(i + 1).map((t) => t.id);
      popupAt(Menu.buildFromTemplate([
        { label: t('Tutup Tab'), click: () => this.close(id) },
        { label: t('Tutup Tab Lain'), enabled: others.length > 0, click: () => this.closeMany(others, id) },
        { label: t('Tutup Tab di Kanan'), enabled: right.length > 0, click: () => this.closeMany(right, id) },
        { type: 'separator' },
        { label: t('Muat Ulang'), click: () => this.tabs[i]?.view.webContents.reload() },
        { label: t('Buka Kembali Tab Tertutup'), enabled: this.closedUrls.length > 0, click: () => this.reopen() },
      ]), x, y);
    });
    on('ui:overflow', (x, y) => popupAt(Menu.buildFromTemplate(this.tabs.map((tab) => ({
      label: tab.title || tab.url || t('Tab Baru'),
      type: 'checkbox',
      checked: tab.id === this.activeId,
      click: () => this.activate(tab.id),
    }))), x, y));
  }
}

module.exports = { TabManager, TOOLBAR_HEIGHT };
