// Manajemen tab: satu WebContentsView per tab, ditempatkan di bawah toolbar.
const { WebContentsView, ipcMain, Menu, nativeImage, nativeTheme, screen } = require('electron');
const { windowScope } = require('./window-scope');
const path = require('path');
const settings = require('./settings');
const adblock = require('./adblock');
const privacy = require('./privacy');
const workspaces = require('./workspaces');
const privateLock = require('./private-lock');
const httpsOnly = require('./https-only');
const siteNotes = require('./site-notes');
const siteData = require('./site-data');
const unsaved = require('./unsaved');
const searchKeywords = require('./search-keywords');
const siteLimits = require('./site-limits');
const highlights = require('./highlights');
const { pageToolMethods, run } = require('./page-tools');
const areaShot = require('./area-shot');
const { grabMethods } = require('./grab-tools');
const autoplay = require('./autoplay');
const mediaUse = require('./media-use');
const popups = require('./popups');
const unlockCopy = require('./unlock-copy');
const archive = require('./archive');
const jsonView = require('./json-view');
const drafts = require('./drafts');
const { qrReadMethods } = require('./qr-read');
const { imageSearchMethods } = require('./image-search');
const { tabKeepMethods, clean: cleanName } = require('./tab-keep');
const { linkStatusMethods } = require('./link-status');
const { tabOrderMethods } = require('./tab-order');
const { tabPickMethods } = require('./tab-pick');
const { savePageMethods } = require('./save-page');
const certificates = require('./certificates');
const lookalike = require('./lookalike');
const proxy = require('./proxy');
const { esc, warningUrl } = require('./page-warning');
const { closedTabMethods } = require('./closed-tabs');
const { tabMoveMethods } = require('./tab-move');
const tabRecord = require('./tab-record');
const videoGrab = require('./video-grab');
const { floatMethods } = require('./float-piece');
const tabDrag = require('./tab-drag');
const { phoneMethods } = require('./phone-view');
const { passwordMethods } = require('./password-tabs');
const { tabSleepMethods } = require('./tab-sleep');
const readingList = require('./reading-list');
const poles = require('./poles');
const screenshot = require('./screenshot');
const { splitMethods, splitEnabled } = require('./split');
const sandboxes = require('./sandboxes');
const reader = require('./reader');
const zoom = require('./zoom');
const downloads = require('./downloads');
const history = require('./history');
const { trailMethods, nodeOf } = require('./trails');
const bookmarks = require('./bookmarks');
const { t, lang: i18nLang } = require('./i18n');
const { SECTIONS } = require('./settings-page');
const { pickElement } = require('./picker');
const { hamburgerMenu, screenshotMenu, canShot, pageContextMenu } = require('./menu');

const TOOLBAR_HEIGHT = 40;
const BOOKMARKS_BAR_HEIGHT = 30;
const pageBackground = () => (nativeTheme.shouldUseDarkColors ? '#1e1e1e' : '#ffffff');
// Tab kosong: belum ada alamat, about:blank, atau halaman tab baru Cell.
const isBlank = (url) => !url || url === 'about:blank' || String(url).startsWith('cell://newtab');

const SAFE_PREFS = { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true };
// Tab web memakai preload kecil yang hanya melaporkan warna atas halaman (untuk warna toolbar).
const webPrefs = () => ({ ...SAFE_PREFS, preload: path.join(__dirname, '../preload/page.js'), ...autoplay.prefs() });

// Halaman internal (cell://...). Tab ini punya akses ke data Cell, jadi tidak boleh membuka situs web.
const PAGES = {
  settings: { file: 'settings.html', preload: 'settings.js', title: 'Pengaturan' },
  history: { file: 'history.html', preload: 'history.js', title: 'Riwayat' },
  bookmarks: { file: 'bookmarks.html', preload: 'bookmarks.js', title: 'Markah' },
  newtab: { file: 'newtab.html', preload: 'newtab.js', title: 'Tab Baru' },
};
const isLocalUrl = (url) => { try { return require('./https-only').isLocal(new URL(url).hostname); } catch { return false; } };
const isInternal = (url) => String(url || '').startsWith('cell://');
const pageOf = (url) => {
  const m = String(url || '').match(/^cell:\/\/([a-z]+)/);
  return m && PAGES[m[1]] ? m[1] : null;
};

class TabManager {
  // privateWindow: semua tab di jendela ini privat. persist: jendela ini menyimpan sesi (jendela biasa utama).
  constructor(win, { privateWindow = false, persist = true } = {}) {
    this.win = win;
    this.scope = windowScope(win);
    this.privateWindow = privateWindow;
    this.persist = persist;
    this.tabs = [];
    this.phones = []; // ruang halaman bertampilan HP (phone-view.js)
    this.activeId = null;
    this.nextId = 1;
    this.closedTabs = []; // closed-tabs.js
    this.editingAddress = false;
    // Workspace: id yang tampil di jendela ini, dan tab tidur milik workspace lain { id: { tabs, active } }.
    this.workspace = workspaces.list()[0].id;
    this.stash = {};

    win.on('resize', () => this.layout());
    // Electron memberi fokus ke toolbar setiap kali jendela aktif lagi. Kembalikan ke halaman,
    // kecuali pengguna memang sedang mengedit URL; kalau tidak, ketikan di situs masuk ke toolbar.
    win.on('focus', () => setImmediate(() => {
      if (this.editingAddress || !this.active || this.lockView) return;
      const front = require('electron').BrowserWindow.getFocusedWindow();
      if (front && front !== this.win) return; // jendela lain keburu aktif: jangan ditarik balik
      // Tab kosong (termasuk tab privat): langsung ke kolom alamat. Tab berisi halaman: ke halaman.
      if (isBlank(this.active.url)) this.focusAddress();
      else this.active.view.webContents.focus();
    }));
    this.scope.listen(nativeTheme, 'updated', () => this.panes.forEach((t) => t.view.setBackgroundColor(pageBackground())));
    this.scope.onClose(() => this.closeFloats());
    this.panel = null; // popup perisai, dipasang dari index.js

    // Statistik pemblokir berubah: perbarui angka di perisai dan isi popup (dibatasi 4x per detik).
    this.scope.listen(adblock.events, 'stats', (id) => { if (id === this.active?.view.webContents.id) this.statsSoon(); });
    this.scope.listen(adblock.events, 'status', () => this.statsSoon());
    this.scope.listen(downloads.events, 'changed', () => this.emit());
    this.scope.listen(bookmarks.events, 'changed', () => this.emit());
    // Poles situs berubah (atau fiturnya dinyalakan/dimatikan): terapkan ulang ke tab situs itu.
    this.scope.listen(poles.events, 'changed', (key) => {
      this.emit(); // tombol Poles di toolbar (aktif/tidak)
      for (const p of this.panes) if (!p.internal && !p.slept && (key === '*' || poles.siteOf(p.url) === key)) poles.apply(p.view.webContents, p.url);
    });
    // Stabilo berubah (ditambah, dihapus di Pengaturan): warnai ulang tab yang membuka halaman itu.
    this.scope.listen(highlights.events, 'changed', (key) => {
      for (const p of this.panes) if (!p.internal && !p.slept && !p.sleeping && highlights.keyOf(p.url) === key) this.showHighlights(p, true);
    });
    // Kamera/mikrofon mulai atau berhenti dipakai: ikon merah di tab.
    this.scope.listen(mediaUse.events, 'changed', (wc) => { if (this.panes.some((p) => p.view.webContents === wc)) this.emit(); });
    this.scope.listen(history.events, 'cleared', () => { this.closedTabs = []; });
    this.registerIpc();
    this.watchWalk(win.webContents);
    win.on('blur', () => this.endWalk());
    // Klik kanan di kolom alamat (toolbar.js membiarkan menu bawaannya hanya di sana).
    win.webContents.on('context-menu', (_e, p) => { if (p.isEditable) this.addressMenu(p); });
    // Tidurkan tab otomatis (kalau diaktifkan): cek tiap 30 detik.
    const sleepTimer = setInterval(() => { if (!this.win.isDestroyed()) this.sleepIdleTabs(); }, 30_000);
    win.on('closed', () => clearInterval(sleepTimer));
    // Mode Fokus: toolbar disembunyikan, muncul saat kursor menyentuh tepi atas jendela.
    this.focusRevealed = false;
    this.focusAway = 0;
    win.on('closed', () => clearInterval(this.focusTimer));
    setImmediate(() => this.applyFocusMode());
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
    if (tab && !tab.internal && !tab.private && /^https?:/.test(tab.url) && settings.get('tintToolbar') !== false) {
      try {
        const { width } = tab.view.getBounds();
        const img = await tab.view.webContents.capturePage({ x: 0, y: 0, width, height: 64 });
        // Kecilkan: lebih ringan dikirim, dan nanti diburamkan juga di toolbar.
        if (!img.isEmpty()) url = img.resize({ width: Math.max(80, Math.round(width / 6)), quality: 'good' }).toDataURL();
      } catch { /* halaman sedang berganti */ }
    }
    if (tab !== this.active || this.win.isDestroyed()) return;
    this.win.webContents.send('backdrop', url);
    this.bar?.lv.send('backdrop', url);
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
    const tab = this.active;
    const wc = tab?.view.webContents;
    if (!wc || tab.internal || isBlank(wc.getURL())) return;
    const selector = await pickElement(wc);
    if (!selector) return;
    let host;
    try { host = new URL(wc.getURL()).hostname; } catch { return; }
    wc.insertCSS(`${selector} { display: none !important; }`).catch(() => {});
    adblock.addElementFilter(host, selector, wc.session);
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

  // Riwayat, langsung di pencarian isi halaman (Mesin Ingatan).
  openRecall() {
    settings.set('historyView', 'recall');
    this.openPage('history', 'recall');
  }

  // Mode bilah markah: 'always' (selalu), 'newtab' (hanya di tab kosong), 'never' (sembunyikan).
  bookmarksBarMode() {
    const mode = settings.get('bookmarksBar');
    if (['always', 'newtab', 'never'].includes(mode)) return mode;
    return settings.get('showBookmarksBar') ? 'always' : 'never'; // setelan lama
  }

  bookmarksBarVisible() {
    if (this.focusHidden()) return false;
    const mode = this.bookmarksBarMode();
    // Di tab berisi halaman, bilah hanya muncul saat kursor di toolbar/bilah (tidak menutupi header situs).
    if (mode === 'always') return this.bookmarksBarFloating() ? !!this.barRevealed : true;
    if (mode === 'newtab') return !!this.active && isBlank(this.active.url); // kosong atau halaman tab baru Cell
    return false;
  }

  // Mode "Selalu" di tab berisi halaman: bilah mengambang di atas halaman (tidak mendorongnya).
  bookmarksBarFloating() {
    return this.bookmarksBarMode() === 'always' && !!this.active && !isBlank(this.active.url);
  }

  // Judul jendela (Mission Control, menu Jendela). Jendela privat selalu diberi tanda.
  setWindowTitle(title) {
    if (this.win.isDestroyed() || this.locked) return; // terkunci: judul halaman tidak ditampilkan
    if (this.privateLocked && this.active?.private) { this.win.setTitle('Cell'); return; }
    const base = title || 'Cell';
    this.win.setTitle(this.privateWindow ? `${base} — ${t('Privat')}` : base);
  }

  // Halaman peringatan HTTPS saja: situs tidak mendukung https. Tombol "Tetap buka" menuju alamat http aslinya
  // (diizinkan di will-navigate), "Kembali" ke halaman sebelumnya.
  showHttpsWarning(tab, httpUrl, code) {
    const wc = tab.view.webContents;
    let host = httpUrl;
    try { host = new URL(httpUrl).hostname; } catch { /* biarkan */ }
    tab.httpsBlocked = httpUrl;
    const page = warningUrl({
      title: t('Koneksi tidak aman'), heading: t('Situs ini tidak mendukung koneksi aman'),
      body: t('<b>{host}</b> hanya bisa dibuka lewat HTTP. Data yang kamu kirim atau terima bisa dilihat dan diubah orang lain di jaringan yang sama.', { host: esc(host) }),
      go: httpUrl, note: t('Mode HTTPS saja aktif · kode {code}', { code }),
    });
    this.showNotice(tab, page, httpUrl);
  }

  // Sertifikat situs bermasalah: jelaskan, dengan pilihan "Tetap buka".
  showCertWarning(tab, url, code) {
    const { address, canOpen } = certificates.page(tab.view.webContents, url, code);
    tab.certBlocked = canOpen ? url : null;
    this.showNotice(tab, address, url);
  }

  // Halaman buatan Cell (data:) pengganti halaman yang gagal dibuka: kolom alamat tetap menunjukkan alamat aslinya.
  showNotice(tab, address, url) {
    tab.noticeFor = url;
    tab.view.webContents.loadURL(address).catch(() => {});
  }

  // Ikon suara di tab (opsional): 'muted' kalau dibisukan, 'on' kalau sedang berbunyi. Tab terbelah: dua halamannya.
  audioState(strip, other) {
    if (settings.get('tabAudio') === false) return null;
    if (this.locked || (this.privateLocked && (strip.private || other?.private))) return null;
    const panes = [strip, other].filter((p) => p && !p.slept && !p.view.webContents.isDestroyed());
    const wcs = panes.map((p) => p.view.webContents);
    if (panes.some((p) => p.view.webContents.isAudioMuted() && !p.lockMuted)) return 'muted';
    return wcs.some((w) => w.isCurrentlyAudible()) ? 'on' : null;
  }

  // Kamera/mikrofon yang sedang dipakai tab ini: 'camera' | 'microphone' | 'both' | null.
  captureState(strip) {
    if (this.locked || (this.privateLocked && (strip.private || strip.pane2?.private))) return null;
    const used = this.stripContents(strip).map((wc) => mediaUse.state(wc)).filter(Boolean);
    const camera = used.some((u) => u.camera);
    const microphone = used.some((u) => u.microphone);
    return camera && microphone ? 'both' : camera ? 'camera' : microphone ? 'microphone' : null;
  }

  stripContents(strip) {
    return [strip, strip.pane2].filter((p) => p && !p.view.webContents.isDestroyed()).map((p) => p.view.webContents);
  }

  captureItems(strip) {
    const now = this.captureState(strip);
    if (!now) return [];
    return [
      { label: t({ camera: 'Hentikan Kamera', microphone: 'Hentikan Mikrofon', both: 'Hentikan Kamera & Mikrofon' }[now]), click: () => this.stripContents(strip).forEach((wc) => mediaUse.stop(wc)) },
      { label: t('Atur Izin Situs…'), click: () => this.openSettings('privacy') },
    ];
  }

  // Klik ikon suara / menu tab: bisukan atau nyalakan suara tab itu (kedua halaman kalau terbelah).
  toggleMute(id) {
    const strip = this.tabs.find((t) => t.id === id);
    if (!strip) return;
    const panes = [strip, strip.pane2].filter((p) => p && !p.view.webContents.isDestroyed());
    const mute = !panes.some((p) => p.view.webContents.isAudioMuted());
    for (const p of panes) { p.view.webContents.setAudioMuted(mute); p.lockMuted = false; }
    this.emit();
  }

  // Kirim ke HP lewat QR (opsional): panel QR alamat halaman (atau alamat tertentu, misalnya link yang diklik kanan).
  showQr(url, title) {
    if (settings.get('qrShare') === false) return;
    const tab = this.active;
    url ||= tab && !tab.internal ? tab.url : null;
    if (!/^https?:/.test(url || '')) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    this.qrPanel?.show(url, title ?? (url === tab?.url ? tab.title : ''));
  }

  // Hapus data situs ini: konfirmasi dulu (akan logout), lalu hapus cookie & penyimpanan situs itu dan muat ulang.
  async clearSiteData(tab = this.active) {
    const site = tab && !tab.internal ? siteData.siteOf(tab.url) : null;
    if (!site) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    const { response } = await require('electron').dialog.showMessageBox(this.win, {
      type: 'warning', buttons: [t('Hapus'), t('Batal')], defaultId: 1, cancelId: 1,
      message: t('Hapus data {site}?', { site }),
      detail: t('Cookie dan data tersimpan {site} beserta semua subdomainnya dihapus, jadi kamu akan keluar (logout). Situs lain tidak terpengaruh.', { site }),
    });
    if (response !== 0 || tab.view.webContents.isDestroyed()) return;
    const visited = history.search('', { limit: Infinity, private: !!tab.private, sandboxes: tab.private ? [tab.sandbox] : null }).map((e) => e.url);
    await siteData.clear(tab.view.webContents.session, tab.url, visited);
    if (!tab.private) { drafts.removeSite(site); require('./reading-spots').removeSite(site); require('./recall').removeSite(site); }
    if (!tab.slept && !tab.sleeping && !tab.view.webContents.isDestroyed()) tab.view.webContents.reload(); // tab tidur dimuat saat dibuka
    this.flash(t('Data {site} dihapus', { site }));
  }

  // Catatan per situs (opsional): situs halaman aktif, atau null (bukan situs web / tab privat / terkunci).
  siteNoteSite() {
    const tab = this.active;
    if (!siteNotes.enabled() || !tab || tab.internal || tab.private || this.locked) return null;
    return siteNotes.siteOf(tab.url);
  }

  siteNoteState() {
    const site = this.siteNoteSite();
    return site ? { has: siteNotes.has(site) } : null;
  }

  toggleSiteNote() {
    if (!siteNotes.enabled()) return;
    if (this.active?.private) { this.flash(t('Catatan situs tidak tersedia di jendela privat'), true); return; }
    const site = this.siteNoteSite();
    if (!site) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    this.notesPanel?.toggle(site);
  }

  // Objek TabManager asli (menu memakai proxy ke jendela aktif).
  self() {
    return this;
  }

  // ⌘;: kunci semua jendela & tab privat sekarang.
  lockPrivateNow() {
    if (!privateLock.hasPassword()) { this.openSettings('privacy'); this.flash(t('Buat password kunci privat dulu'), true); return; }
    const result = privateLock.lockOrHide();
    if (result === 'none') this.flash(t('Tidak ada jendela atau tab privat yang terbuka'), true);
    else if (result === 'hidden') [...require('electron').BrowserWindow.getAllWindows()].find((w) => w.isFocused())?.webContents.send('flash', t('Jendela privat disembunyikan · munculkan lewat Pengaturan → Privasi'));
  }

  // Tab privat disembunyikan (⌘; kedua): kalau tab aktif ikut hilang, pindah ke tab lain yang masih tampil.
  leaveHiddenStrips() {
    if (this.activeStrip?.lockHidden) {
      const next = this.visibleStrips()[0];
      if (next) this.activate(next.id); else this.create();
    }
    this.emit();
  }

  // Isinya sedang dikunci atau disembunyikan: jangan tampilkan judul & alamatnya di menu mana pun.
  isSecret(pane) {
    const strip = this.stripOf(pane) || pane;
    return !!this.locked || !!strip.lockHidden || (!!this.privateLocked && !!(strip.private || strip.pane2?.private));
  }

  visibleStrips() {
    return this.tabs.filter((s) => !s.lockHidden);
  }

  // Pesan singkat di kolom alamat. warn: tanda ⚠ (bukan ✓).
  flash(text, warn = false) {
    if (!this.win.isDestroyed()) this.win.webContents.send('flash', warn ? '!' + text : text);
  }

  // ---- Mode Fokus ----
  focusMode() {
    return settings.get('focusMode') === true;
  }

  // Toolbar sedang disembunyikan oleh Mode Fokus (tidak saat mengetik alamat).
  focusHidden() {
    return this.focusMode() && !this.focusRevealed && !this.editingAddress;
  }

  toggleFocusMode() {
    settings.set('focusMode', !this.focusMode());
    this.onFocusModeChanged?.(); // semua jendela ikut (dipasang dari index.js)
  }

  // Dipanggil saat pengaturan berubah: nyalakan/matikan pemantau kursor & atur ulang tata letak.
  applyFocusMode() {
    if (this.win.isDestroyed() || this.focusOn === this.focusMode()) return;
    this.focusOn = this.focusMode();
    clearInterval(this.focusTimer);
    this.focusRevealed = false;
    if (this.focusMode()) this.focusTimer = setInterval(() => this.focusTick(), 100);
    this.syncFocusFullScreen();
    this.syncFocusChrome();
  }

  // Windows/Linux: tombol minimize/maximize/close bawaan tidak bisa disembunyikan, jadi Mode Fokus
  // sekaligus membuat jendela layar penuh (seperti Zen Mode di VS Code). Kalau jendelanya memang sudah
  // layar penuh sebelumnya, keadaan itu dibiarkan saat Mode Fokus dimatikan.
  syncFocusFullScreen() {
    if (process.platform === 'darwin') return;
    if (this.focusOn) {
      if (this.win.isFullScreen()) return;
      this.focusFullScreen = true;
      this.win.setFullScreen(true);
      if (!this.focusFsHooked) {
        this.focusFsHooked = true;
        // Keluar layar penuh sendiri (F11/Esc) saat Mode Fokus: matikan Mode Fokus juga.
        this.win.on('leave-full-screen', () => {
          if (!this.focusFullScreen) return;
          this.focusFullScreen = false;
          if (this.focusMode()) this.toggleFocusMode();
        });
      }
    } else if (this.focusFullScreen) {
      this.focusFullScreen = false;
      this.win.setFullScreen(false);
    }
  }

  syncFocusChrome() {
    if (this.win.isDestroyed()) return;
    // Tombol jendela macOS (merah-kuning-hijau) ikut sembunyi supaya tidak menempel di atas halaman.
    if (process.platform === 'darwin') this.win.setWindowButtonVisibility(!this.focusHidden());
    this.emit();
  }

  // Cek posisi kursor 10x per detik (hanya saat Mode Fokus aktif). Halaman menutupi seluruh jendela,
  // jadi tepi atas tidak bisa dideteksi lewat event mouse di toolbar.
  focusTick() {
    if (this.win.isDestroyed() || !this.focusMode()) return;
    const pt = screen.getCursorScreenPoint();
    const b = this.win.getContentBounds();
    const inX = pt.x >= b.x && pt.x < b.x + b.width;
    const dy = pt.y - b.y;
    if (!this.focusRevealed) {
      if (this.win.isFocused() && inX && dy >= -2 && dy <= 4) { this.focusRevealed = true; this.focusAway = 0; this.syncFocusChrome(); }
      return;
    }
    const full = TOOLBAR_HEIGHT + (this.bookmarksBarMode() === 'always' ? BOOKMARKS_BAR_HEIGHT : 0);
    // Popup (perisai, unduhan, Poles, saran alamat, …) sedang terbuka: toolbar tetap tampil.
    const pages = new Set(this.panes.map((p) => p.view));
    const popup = this.win.contentView.children.some((v) => !pages.has(v) && v !== this.bar?.view && v.getVisible?.() !== false);
    const near = inX && dy >= -40 && dy < full + 12;
    if (near || popup || this.editingAddress) { this.focusAway = 0; return; }
    if (++this.focusAway >= 5) { this.focusRevealed = false; this.syncFocusChrome(); }
  }

  toolbarHeight() {
    if (this.focusHidden()) return 0;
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

  // Klik folder di bilah markah: daftar markah di dalamnya.
  bookmarkFolderMenu(id, x, y) {
    Menu.buildFromTemplate(this.folderMenuItems(id)).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  }

  // Isi folder sebagai menu; subfolder jadi submenu bertingkat.
  folderMenuItems(id) {
    const list = bookmarks.contents(id);
    if (!list.length) return [{ label: t('Folder ini masih kosong'), enabled: false }];
    const pages = list.filter((b) => b.type !== 'folder');
    return [
      ...list.map((b) => (b.type === 'folder'
        ? { label: b.title, submenu: this.folderMenuItems(b.id) }
        : { label: b.title || b.url, click: () => this.openBookmarkUrl(b.url, false) })),
      ...(pages.length > 1 ? [
        { type: 'separator' },
        { label: t('Buka Semua ({n})', { n: pages.length }), click: () => pages.forEach((b) => this.create(b.url, { activate: false })) },
      ] : []),
    ];
  }

  undoBookmark() { if (bookmarks.undo()) this.flash(t('Markah dikembalikan')); }

  bookmarkMenu(id, x, y) {
    const folder = bookmarks.folders().find((f) => f.id === id);
    if (folder) {
      const count = bookmarks.descendants(id).length;
      Menu.buildFromTemplate([
        { label: t('Buka Folder'), click: () => this.folderPanel?.toggle(id, x, y) },
        { label: t('Ganti Nama…'), click: () => this.folderPanel?.toggle(id, x, y, { rename: true }) },
        {
          label: t('Hapus Folder…'),
          click: async () => {
            if (count) {
              const { response } = await require('electron').dialog.showMessageBox(this.win, {
                type: 'warning', buttons: [t('Hapus'), t('Batal')], defaultId: 1, cancelId: 1,
                message: t('Hapus folder "{name}"?', { name: folder.title }),
                detail: t('{n} item di dalamnya ikut terhapus.', { n: count }),
              });
              if (response !== 0) return;
            }
            bookmarks.remove(id);
            this.flash(t('Markah dihapus. Urungkan dari menu ☰.'));
          },
        },
        { type: 'separator' },
        { label: t('Kelola Markah…'), click: () => this.openBookmarks() },
      ]).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
      return;
    }
    const b = bookmarks.search().find((m) => m.id === id);
    if (!b) return;
    Menu.buildFromTemplate([
      { label: t('Buka'), click: () => this.navigate(b.url) },
      { label: t('Buka di Tab Baru'), click: () => this.create(b.url) },
      { label: t('Salin Alamat'), click: () => require('electron').clipboard.writeText(b.url) },
      { type: 'separator' },
      { label: t('Hapus markah'), click: () => { bookmarks.remove(b.id); this.flash(t('Markah dihapus. Urungkan dari menu ☰.')); } },
      { type: 'separator' },
      { label: t('Kelola Markah…'), click: () => this.openBookmarks() },
      { label: t('Sembunyikan Bilah Markah'), click: () => this.setBookmarksBar(false) },
    ]).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  }

  bookmarkOverflow(ids, x, y) {
    const list = bookmarks.barItems().filter((m) => (ids || []).includes(m.id));
    Menu.buildFromTemplate(list.map((b) => (b.type === 'folder'
      ? { label: b.title, submenu: this.folderMenuItems(b.id) }
      : { label: b.title || b.url, click: () => this.navigate(b.url) })))
      .popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  }

  // Warna toolbar untuk tab aktif: null = netral (tab kosong, halaman internal, atau dimatikan).
  toolbarTint() {
    if (this.active?.private || this.privateWindow) return '#3b2f63'; // ungu gelap: penanda tab/jendela privat
    const chosen = settings.get('toolbarColor');
    // id dari palet, atau warna bebas '#rrggbb'; null = abu-abu bawaan
    const custom = settings.TOOLBAR_COLORS[chosen]?.color || (/^#[0-9a-f]{6}$/i.test(chosen || '') ? chosen : null);
    const tab = this.active;
    if (!tab || tab.internal || !/^https?:/.test(tab.url) || settings.get('tintToolbar') === false) return custom;
    return tab.themeColor || tab.pageColor || custom;
  }

  // Windows/Linux: tombol minimize/maximize/close bawaan diwarnai seperti toolbar
  // (toolbar = warna tint 78% di atas latar jendela, lihat toolbar.js applyTint).
  syncTitleBar() {
    if (process.platform === 'darwin' || !this.win.setTitleBarOverlay) return;
    const dark = nativeTheme.shouldUseDarkColors;
    const base = dark ? [42, 42, 44] : [236, 236, 236];
    const tint = this.toolbarTint();
    let rgb = base;
    if (tint) {
      const c = tint.startsWith('#') ? [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16)) : (tint.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      if (c.length === 3 && c.every(Number.isFinite)) rgb = c.map((v, i) => Math.round(v * 0.78 + base[i] * 0.22));
    }
    const hex = '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('');
    if (hex === this.titleBarColor) return;
    this.titleBarColor = hex;
    const light = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 >= 0.6;
    try { this.win.setTitleBarOverlay({ color: hex, symbolColor: light ? '#222222' : '#f2f2f2', height: TOOLBAR_HEIGHT }); } catch { /* tidak didukung */ }
  }

  // ⇧⌘N: jendela privat baru (bawaan, juga dari dalam jendela privat — seperti Chrome/Safari),
  // atau tab privat di jendela ini kalau dipilih di Pengaturan → Privasi.
  // ⌘N: jendela biasa baru (juga dari jendela privat).
  newWindow() {
    this.openWindow?.();
  }

  newPrivateTab() {
    if (settings.get('privateMode') === 'tab') this.create(undefined, { private: true });
    else this.openPrivateWindow?.();
  }

  // Klik situs di halaman tab baru: buka di tab itu sendiri (atau tab baru di latar belakang).
  openFromNewTab(webContents, url, background) {
    const tab = this.panes.find((t) => t.view.webContents === webContents);
    if (tab && url === 'cell://settings#newtab') { this.openSettings('newtab'); return; } // tautan "pilih kota" jadwal sholat
    if (!tab || !/^https?:\/\//i.test(url)) return;
    if (background) { this.create(url, { activate: false }); return; }
    if (tab.id !== this.activeId) this.activate(tab.id);
    this.navigate(url);
  }

  // Picture-in-Picture: video di titik (x, y), atau video yang sedang diputar / terbesar di halaman.
  // Kalau sudah ada video PiP, tutup PiP-nya.
  togglePictureInPicture(x, y) {
    const wc = this.active?.view.webContents;
    if (!wc || this.active.internal) return;
    const z = wc.getZoomFactor() || 1; // titik klik dalam koordinat jendela, halaman dalam koordinat CSS
    const at = Number.isFinite(x) ? `document.elementsFromPoint(${Math.round(x / z)}, ${Math.round(y / z)}).find((e) => e.tagName === 'VIDEO')` : 'null';
    wc.executeJavaScript(`(async () => {
      if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return 'keluar'; }
      const videos = [...document.querySelectorAll('video')].filter((v) => v.readyState > 0);
      const area = (v) => v.getBoundingClientRect().width * v.getBoundingClientRect().height;
      const video = ${at} || videos.find((v) => !v.paused) || videos.sort((a, b) => area(b) - area(a))[0];
      if (!video) return 'tidak ada video';
      video.disablePictureInPicture = false;
      await video.requestPictureInPicture();
      return 'masuk';
    })()`, true).catch(() => {});
  }

  // Mode baca (⌥⌘R / tombol buku): tampilkan artikel bersih, atau kembali ke halaman asli.
  async toggleReader(tab = this.active) {
    if (!tab || tab.internal) return;
    const wc = tab.view.webContents;
    if (tab.reader) {
      if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
      else wc.loadURL(tab.reader.url).catch(() => {});
      return;
    }
    const article = await reader.extract(wc);
    if (!article) return;
    tab.reader = { url: tab.url };
    const html = reader.buildHtml(article, tab.url);
    wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).catch(() => {});
    this.emit();
  }

  // ⌘+ / ⌘− / ⌘0: zoom untuk situs di tab aktif (diingat; tab privat tidak disimpan).
  zoomActive(step) {
    const tab = this.active;
    if (!tab) return;
    zoom.change(tab.view.webContents, tab.url, step, !tab.private && !tab.internal);
    this.emit();
  }

  openBookmarks() {
    this.openPage('bookmarks');
  }

  // Bintang / ⌘D: simpan (kalau belum), lalu popup di bawah bintang untuk nama & folder (seperti Chrome).
  // Tanpa posisi (dari ⌘D): toolbar diminta "mengklik" bintangnya supaya popup muncul di tempat yang tepat.
  toggleBookmark(x, y) {
    const tab = this.active;
    if (!tab || tab.internal || !bookmarks.bookmarkable(tab.url)) return;
    if (x === undefined) { this.win.webContents.send('click-star'); return; }
    // Klik bintang saat popup terbuka = tutup (popup sudah tertutup sesaat sebelumnya karena kehilangan fokus).
    if (this.bubble?.visible || Date.now() - (this.bubble?.hiddenAt || 0) < 250) { this.bubble?.hide(); return; }
    const isNew = !bookmarks.has(tab.url);
    if (isNew) bookmarks.add(tab.url, tab.title, tab.favicon);
    this.bubble?.show(tab, x, y, isNew);
  }

  isPage(webContents, name) {
    return this.panes.some((t) => t.internal === name && t.view.webContents === webContents);
  }

  pageContents(name) {
    return this.panes.filter((t) => t.internal === name).map((t) => t.view.webContents);
  }

  // Setelah bahasa diganti: muat ulang halaman internal dan perbarui judulnya.
  // except: halaman Cell yang tidak dimuat ulang.
  relabel(except = null) {
    for (const tab of this.panes) {
      if (!tab.internal || tab.internal === except) continue;
      tab.title = t(PAGES[tab.internal].title);
      tab.view.webContents.reload();
    }
    this.emit();
  }

  isSettings(webContents) { return this.isPage(webContents, 'settings'); }
  settingsContents() { return this.pageContents('settings'); }

  // Tab di deretan atas yang sedang dibuka.
  get activeStrip() {
    return this.tabs.find((t) => t.id === this.activeId);
  }

  // Halaman yang aktif: tab itu sendiri, atau halaman yang terakhir diklik kalau tabnya terbelah (split.js).
  get active() {
    const strip = this.activeStrip;
    return strip?.pane2 && strip.focus === 2 ? strip.pane2 : strip;
  }

  // Semua halaman di jendela ini, termasuk halaman kanan dari tab terbelah.
  get panes() {
    return this.tabs.flatMap((t) => (t.pane2 ? [t, t.pane2] : [t]));
  }

  stripOf(tab) {
    return this.tabs.find((t) => t === tab || t.pane2 === tab) || null;
  }

  // opener: tab asal (link/popup dari tab privat ikut sandbox tab asalnya).
  // detached: halaman untuk belahan kanan (split.js), tidak masuk deretan tab.
  create(url, { activate = true, index, private: isPrivate = this.privateWindow, opener = null, sleep = null, detached = false } = {}) {
    // Tab baru tanpa alamat: halaman tab baru Cell kalau dipilih di Pengaturan (bukan untuk tab privat).
    if (!url && !isPrivate && settings.get('newTabPage') === 'speed') url = 'cell://newtab';
    const internal = pageOf(url);
    if (isInternal(url) && !internal) url = 'cell://settings'; // halaman internal tak dikenal
    const page = PAGES[internal || 'settings'];
    if (internal) isPrivate = false; // halaman Cell tidak pernah privat
    const sandbox = isPrivate
      ? sandboxes.assign({ opener: opener?.private ? opener.sandbox : null, windowRef: (this.windowSandbox ||= {}) })
      : null;
    const prefs = internal
      ? { ...SAFE_PREFS, spellcheck: false, preload: path.join(__dirname, '../preload', page.preload) }
      : { ...webPrefs(), ...(isPrivate ? { partition: sandboxes.partition(sandbox) } : {}) };
    const view = new WebContentsView({ webPreferences: prefs });
    view.setBackgroundColor(pageBackground());
    const tab = { id: this.nextId++, view, title: '', url: url || '', favicon: null, loading: false, fullscreen: false, internal, private: isPrivate, createdAt: Date.now() };
    tab.sandbox = sandbox;
    tab.trailFrom = url && !internal ? nodeOf(opener) : null;
    tab.trailResume = !!sleep;
    if (isPrivate) this.hadPrivate = true;

    // Tab privat yang sandbox-nya sudah ada di jendela ini: taruh tepat setelah anggota terakhir grupnya,
    // supaya grup warna tetap berkumpul. Selain itu: tab baru di ujung kanan.
    if (index === undefined && sandbox && !detached) {
      const last = this.tabs.map((x) => x.sandbox).lastIndexOf(sandbox);
      if (last !== -1) index = last + 1;
    }
    if (detached) { /* disimpan oleh pemanggil sebagai strip.pane2 */ }
    else if (index === undefined) this.tabs.push(tab);
    else this.tabs.splice(index, 0, tab);
    this.wire(tab);

    if (internal) {
      tab.url = `cell://${internal}`;
      tab.title = t(page.title);
      const hash = String(url).split('#')[1] || '';
      view.webContents.loadFile(path.join(__dirname, '../renderer', page.file), hash ? { hash } : {}).catch(() => {});
      // Halaman tab baru mengambil fokus saat selesai dimuat: kembalikan ke kolom alamat supaya bisa langsung mengetik.
      if (internal === 'newtab') {
        view.webContents.once('did-finish-load', () => {
          if (this.active === tab && !this.win.isDestroyed()) this.focusAddress();
        });
      }
    } else if (url && sleep) {
      // Tab tidur (workspace): dimuat saat pertama kali dibuka.
      tab.sleeping = true;
      tab.title = sleep.title || '';
      tab.favicon = sleep.favicon || null;
      tab.customName = cleanName(sleep.name);
      tab.keep = sleep.keep === true;
      tab.pinned = sleep.pinned === true;
    } else if (url) {
      view.webContents.loadURL(url).catch(() => {});
    }
    if (activate && !detached) this.activate(tab.id);
    else if (!detached) this.emit();
    return tab;
  }

  popupPrefs(tab) {
    return { ...SAFE_PREFS, ...autoplay.prefs(), ...(tab.private ? { partition: sandboxes.partition(tab.sandbox) } : {}) };
  }

  // Sambungkan halaman ke jendela ini. moved: pindahan dari jendela lain, jadi pemantau yang tidak terikat jendela sudah terpasang.
  wire(tab, moved = false) {
    const wc = tab.view.webContents;
    const changed = () => { this.emit(); this.saveSoon(); };
    if (!tab.internal && !moved) { autoplay.watch(wc); mediaUse.hookFrames(wc); popups.watch(wc); unlockCopy.watch(wc); }
    const before = new Map(wc.eventNames().map((ev) => [ev, new Set(wc.rawListeners(ev))]));
    this.watchWalk(wc);
    wc.on('update-target-url', (_e, url) => this.showLinkStatus(tab, url));
    // Poles: tampilan per situs diterapkan setiap halaman siap.
    wc.on('dom-ready', () => { if (!tab.internal) { jsonView.show(run, wc); poles.apply(wc, wc.getURL()); this.showHighlights(tab); this.loginReady(tab); this.resumeReading(tab); this.watchDrafts(tab, run); } });
    // Belah layar: halaman yang diklik jadi aktif; event mouse dipakai untuk menggeser pembatas.
    wc.on('focus', () => {
      // Tab kosong / tab baru yang baru dibuat merebut fokus sendiri (bukan diklik): kembalikan ke kolom alamat,
      // ketikan yang sudah ada dipulihkan oleh toolbar.
      if (isBlank(tab.url) && this.active === tab && Date.now() - tab.createdAt < 1500 && this.win.isFocused()) { this.focusAddress(); return; }
      this.paneFocused(tab);
    });
    wc.on('before-mouse-event', (e, m) => {
      if (this.phoneDrag) {
        e.preventDefault();
        const b = tab.view.getBounds();
        if (m.type === 'mouseMove') this.phoneDragTo(m.x + b.x, m.y + b.y);
        else if (m.type === 'mouseUp') this.endPhoneDrag();
        return;
      }
      if (tabDrag.pageMouse(m)) { e.preventDefault(); return; }
      if (!this.splitDragging) return;
      e.preventDefault();
      const x = m.x + (tab.view.getBounds().x || 0);
      if (m.type === 'mouseMove') this.splitDragTo(x);
      else if (m.type === 'mouseUp') this.endSplitDrag();
    });

    wc.on('page-title-updated', (_e, title) => {
      tab.title = title;
      if (!tab.internal) history.update(tab.url, { title }, { private: tab.private, sandbox: tab.sandbox });
      if (this.active === tab) this.setWindowTitle(title);
      this.emit();
    });
    wc.on('did-navigate', (_e, url, code) => {
      if (tab.internal) return;
      const own = adblock.ownCss(url, wc.session); // elemen yang diblokir sendiri
      if (own) wc.insertCSS(own).catch(() => {});
      this.draftArrived(tab, code);
      this.loginNavigated(tab);
      // Halaman mode baca (data:): bilah alamat tetap menunjukkan alamat artikel aslinya.
      if (tab.reader && url.startsWith('data:')) { changed(); return; }
      // Halaman "Waktu habis" (rem situs): alamat situsnya tetap tampil.
      if (tab.limitPending && url.startsWith('data:')) { tab.limitBlocked = tab.limitPending; tab.limitPending = null; tab.reader = null; tab.readerable = false; changed(); return; }
      const notice = url.startsWith('data:') ? tab.noticeFor : null;
      tab.noticeFor = null;
      tab.reader = null;
      tab.readerable = false;
      tab.linkShown = false;
      tab.popups = null;
      tab.popupTold = false;
      tab.held = null;
      tab.gone = archive.isGone(url, code);
      mediaUse.refresh(wc);
      tab.limitBlocked = null;
      if (notice) { tab.url = notice; tab.favicon = null; tab.pageColor = null; changed(); return; }
      if (!url.startsWith('data:')) tab.certBlocked = null;
      tab.url = url;
      zoom.apply(wc, url); // zoom yang diingat untuk situs ini
      tab.favicon = null;
      tab.pageColor = null;
      if (/^https?:/.test(url)) httpsOnly.done(wc.id);
      this.trailVisit(tab, url, wc.getTitle());
      changed();
      siteLimits.check(this); // halaman dari cache ("Kembali") tidak lewat pemeriksaan jaringan
    });
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (!isMainFrame || tab.internal) return;
      const moved = highlights.enabled() && highlights.keyOf(url) !== highlights.keyOf(tab.url);
      if (tab.url.split('#')[0] !== url.split('#')[0]) tab.gone = false;
      tab.url = url;
      this.trailInPage(tab, url);
      this.watchDrafts(tab, run);
      changed();
      if (moved) this.showHighlights(tab, true);
    });
    // Tab Settings tidak boleh berpindah ke halaman lain; link dibuka di tab biasa.
    wc.on('will-navigate', (e, url) => {
      tab.trailRoot = false; // dari halamannya sendiri (tautan), bukan alamat yang diketik
      // "Tetap buka (tidak aman)" di halaman peringatan HTTPS: situs ini boleh http sampai Cell ditutup.
      if (tab.httpsBlocked && url === tab.httpsBlocked) { httpsOnly.allow(url, wc.session); tab.httpsBlocked = null; return; }
      if (tab.certBlocked && url === tab.certBlocked) { certificates.allow(wc, url); tab.certBlocked = null; return; }
      if (!tab.internal) { tab.moved = !popups.fromLink(wc, url, tab.url); if (this.redirectHeld(tab, url)) e.preventDefault(); return; }
      e.preventDefault();
      if (/^https?:/.test(url)) this.create(url);
    });
    // Pengalihan dari server di tengah perpindahan yang dimulai halamannya sendiri. Tautan yang diklik dan alamat yang diketik tidak diperiksa.
    wc.on('will-redirect', (e) => {
      if (e.isMainFrame && tab.moved && this.redirectHeld(tab, e.url)) e.preventDefault();
    });
    wc.on('page-favicon-updated', (_e, icons) => {
      tab.favicon = icons[0] || null;
      if (!tab.internal) {
        history.update(tab.url, { favicon: tab.favicon }, { private: tab.private, sandbox: tab.sandbox });
        if (!tab.private) bookmarks.touch(tab.url, tab.favicon);
      }
      this.emit();
    });
    wc.on('did-start-loading', () => { tab.loading = true; this.emit(); });
    wc.on('did-stop-loading', () => {
      tab.loading = false;
      tab.title ||= wc.getTitle();
      this.emit();
      if (this.activeStrip === tab) this.backdropSoon();
      // Halaman berupa artikel? Tampilkan tombol mode baca.
      if (!tab.internal && !tab.reader && /^https?:/.test(wc.getURL())) {
        reader.isReaderable(wc).then((ok) => { if (ok !== tab.readerable) { tab.readerable = ok; this.emit(); } if (ok) this.resumeReading(tab, true); });
      }
    });
    // Warna tema situs (<meta name="theme-color">), dipakai lebih dulu seperti di Safari.
    // Suara mulai/berhenti: perbarui ikon suara di tab.
    wc.on('audio-state-changed', () => { if (settings.get('tabAudio') !== false) this.emit(); });
    wc.on('did-change-theme-color', (_e, color) => { tab.themeColor = color || null; this.emit(); });
    // Proses halaman crash (misalnya kehabisan memori): tampilkan halaman dengan tombol "Muat ulang".
    wc.on('render-process-gone', (_e, details) => {
      if (details.reason === 'clean-exit' || wc.isDestroyed()) return;
      const url = tab.url;
      tab.loading = false;
      const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      const html = `<meta charset="utf-8"><title>${esc(t('Tab ini berhenti bekerja'))}</title>
        <style>body{font:15px -apple-system,sans-serif;color:#888;display:grid;place-items:center;height:90vh;text-align:center}
        h2{color:#555;font-weight:600}a{display:inline-block;margin-top:14px;padding:8px 18px;border-radius:8px;background:#0a84ff;color:#fff;text-decoration:none;font-weight:500}
        @media(prefers-color-scheme:dark){body{background:#1e1e1e}h2{color:#ddd}}</style>
        <div><h2>${esc(t('Tab ini berhenti bekerja'))}</h2><p>${esc(t('Halaman mengalami masalah ({reason}). Tab lain tidak terpengaruh.', { reason: details.reason }))}</p>
        ${/^https?:/.test(url) ? `<a href="${esc(url)}">${esc(t('Muat ulang'))}</a>` : ''}</div>`;
      wc.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => { tab.url = url; this.emit(); }).catch(() => {});
      this.emit();
    });
    wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
      if (!isMainFrame || code === -3) return; // -3 = ERR_ABORTED (biasa saat redirect)
      // Rem situs: waktunya habis, halamannya tidak dimuat.
      const limit = siteLimits.state(url);
      if (limit) { tab.url = url; tab.limitTriedAt = 0; siteLimits.block(this, tab, limit); return; }
      const proxyDown = proxy.failed(code);
      // Mode HTTPS saja: versi https gagal (tidak didukung / sertifikat salah) → peringatan + "Tetap buka".
      const httpUrl = !proxyDown && httpsOnly.failed(wc.id, url);
      if (httpUrl) { this.showHttpsWarning(tab, httpUrl, code); return; }
      if (certificates.isCertError(code)) { this.showCertWarning(tab, url, code); return; }
      const html = `<meta charset="utf-8"><title>${t('Gagal memuat')}</title>
        <style>body{font:15px -apple-system,sans-serif;color:#888;display:grid;place-items:center;height:90vh;text-align:center}
        @media(prefers-color-scheme:dark){body{background:#1e1e1e}}</style>
        <div><h2>${t('Halaman tidak bisa dibuka')}</h2>${proxyDown ? `<p>${esc(t('Proxy {server} tidak bisa dihubungi. Cek di Pengaturan → Privasi → Proxy.', { server: proxy.server() }))}</p>` : ''}<p>${desc} (${code})</p>${!proxyDown && archive.isDead(url, code) ? `<p style="margin-top:26px"><a style="color:#0a84ff" href="${esc(archive.urlFor(url))}">${esc(t('Lihat versi arsip'))}</a><br><small>${esc(t('Alamatnya dikirim ke web.archive.org.'))}</small></p>` : ''}</div>`;
      this.showNotice(tab, 'data:text/html;charset=utf-8,' + encodeURIComponent(html), url);
    });

    // Link target=_blank jadi tab baru. Popup kecil (misalnya login OAuth) tetap jadi jendela,
    // karena butuh window.opener untuk bekerja.
    wc.setWindowOpenHandler(({ url, disposition, features }) => {
      if (!this.popupAllowed(tab, wc, url)) return { action: 'deny' };
      // Intip tautan (opsional): ⇧+klik = disposition 'new-window' tanpa fitur jendela (bukan popup window.open).
      if (disposition === 'new-window' && !features && !tab.internal && settings.get('linkPeek') === true && /^https?:/.test(url) && this.peek) {
        this.peek.show(url, tab);
        return { action: 'deny' };
      }
      if (disposition === 'new-window' && !tab.internal) {
        this.popupOpenedAt = Date.now();
        // Popup dari tab privat ikut memakai session privat (cookie login tidak bocor ke session biasa).
        return { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, webPreferences: this.popupPrefs(tab) } };
      }
      this.create(url, { activate: disposition !== 'background-tab', private: tab.private, opener: tab });
      return { action: 'deny' };
    });

    wc.on('enter-html-full-screen', () => { tab.fullscreen = true; this.layout(); });
    wc.on('leave-html-full-screen', () => { tab.fullscreen = false; this.layout(); });
    wc.on('did-start-navigation', (d) => {
      if (d.isMainFrame && !d.isSameDocument) {
        if (!d.initiator) tab.moved = false; // dibuka dari Cell, bukan oleh halamannya
        adblock.resetStats(wc.id);
        if (tab.phone) { this.phoneIdentity(tab, d.url); return; }
        const ua = privacy.uaFor(d.url, wc.session);
        if (wc.getUserAgent() !== ua) wc.setUserAgent(ua);
      }
    });
    // Jendela popup yang diizinkan (misalnya login) tidak boleh membuka popup lain begitu saja.
    const guard = (popup) => {
      if (tab.private) privateLock.watchPopup(this, popup); // ikut terkunci bersama tab privatnya
      autoplay.watch(popup.webContents);
      popups.watch(popup.webContents);
      popup.webContents.setWindowOpenHandler(({ url }) => (this.popupAllowed(tab, popup.webContents, url)
        ? { action: 'allow', overrideBrowserWindowOptions: { width: 520, height: 680, webPreferences: this.popupPrefs(tab) } } : { action: 'deny' }));
      popup.webContents.on('did-create-window', guard);
    };
    wc.on('did-create-window', guard);
    wc.on('found-in-page', (_e, result) => this.find?.result(wc, result));
    wc.on('context-menu', async (_e, params) => {
      if (tab.float) { this.floatMenu(tab, params); return; }
      const [mark, table] = await Promise.all([this.highlightAt(tab, params.x, params.y), this.tableAt(tab, params.x, params.y)]);
      if (!wc.isDestroyed() && !this.win.isDestroyed()) pageContextMenu(this, tab, params, mark, table);
    });
    // Semua pendengar yang dipasang di atas, supaya bisa dilepas kalau tab pindah jendela.
    const own = wc.eventNames().flatMap((ev) => wc.rawListeners(ev).filter((fn) => !before.get(ev)?.has(fn)).map((fn) => [ev, fn]));
    tab.unwire = () => { if (!wc.isDestroyed()) for (const [ev, fn] of own) wc.removeListener(ev, fn); };
  }

  // ---- Workspace ----
  workspacesOn() { return !this.privateWindow && workspaces.enabled(); }

  // Simpan tab biasa (bukan privat) yang sedang tampil sebagai tab tidur workspace `id`, lalu tutup view-nya.
  stashCurrent() {
    // Tab terbelah disimpan sebagai dua tab biasa.
    for (const strip of [...this.tabs]) if (strip.pane2) this.unsplit(strip.id);
    const own = this.tabs.filter((t) => !t.private);
    const keep = own.filter((t) => !isBlank(t.url) && !t.url.startsWith('data:'));
    const prev = this.stash[this.workspace]?.tabs || [];
    this.stash[this.workspace] = {
      tabs: [...prev, ...keep.map((s) => this.tabData(s))],
      active: Math.max(0, prev.length + keep.findIndex((t) => t.id === this.activeId)),
    };
    if (!this.stash[this.workspace].tabs.length) delete this.stash[this.workspace];
    for (const tab of own) {
      this.endFloat(tab);
      this.tabs.splice(this.tabs.indexOf(tab), 1);
      if (tab.id === this.activeId) { this.win.contentView.removeChildView(tab.view); this.activeId = null; }
      tab.view.webContents.close();
    }
  }

  // Bangunkan daftar tab tidur workspace `id` di jendela ini (tab-nya dimuat saat dibuka).
  unstash(id) {
    const saved = this.stash[id];
    delete this.stash[id];
    const created = (saved?.tabs || []).map((d) => this.create(d.url, { activate: false, sleep: d, private: false }));
    if (created.some((s) => s.pinned)) this.tabs.sort((a, b) => !!b.pinned - !!a.pinned); // yang disematkan tetap di depan
    return created[saved?.active] || created[0] || null;
  }

  switchWorkspace(id) {
    if (!this.workspacesOn() || id === this.workspace || !workspaces.list().some((w) => w.id === id)) return;
    const go = () => {
      if (!this.workspacesOn() || id === this.workspace || !workspaces.list().some((w) => w.id === id)) return; // bisa berubah selama bertanya
      this.stashCurrent();
      this.workspace = id;
      const tab = this.unstash(id);
      if (tab) this.activate(tab.id);
      else this.create();
      this.saveSoon();
    };
    // Halamannya ditutup saat pindah: tanya dulu kalau ada perubahan yang belum disimpan.
    const panes = this.panes.filter((p) => !p.private);
    if (panes.length) unsaved.closeTabs(this, panes, go, null, 'workspace'); else go();
  }

  switchWorkspaceIndex(i) {
    const w = workspaces.list()[i];
    if (w) this.switchWorkspace(w.id);
  }

  moveTabToWorkspace(tabId, id) {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab || tab.private || id === this.workspace) return;
    this.stashTabs([tab], id);
  }

  // Tab terbelah dipindah sebagai dua tab biasa. Tab aktif ditutup terakhir, supaya tab lain tidak ikut dibuka sebentar.
  stashTabs(strips, id) {
    unsaved.closeTabs(this, strips.flatMap((s) => [s, s.pane2]).filter((p) => p && !p.private), () => this.stashNow(strips.filter((s) => this.tabs.includes(s)), id), null, 'move');
  }

  stashNow(strips, id) {
    if (id === this.workspace || !workspaces.list().some((w) => w.id === id)) return; // bisa berubah selama bertanya
    // Halaman privat di belahan kanan tidak ikut disimpan: tetap di jendela ini sebagai tab sendiri.
    for (const s of strips) if (s.pane2?.private) this.unsplit(s.id);
    const entry = (this.stash[id] ||= { tabs: [], active: 0 });
    entry.tabs.push(...strips.flatMap((s) => (s.pane2 ? [s, s.pane2] : [s])).map((s) => this.tabData(s)));
    for (const s of [...strips].sort((a, b) => (a.id === this.activeId) - (b.id === this.activeId))) this.close(s.id, { quiet: true, keepWindow: true });
  }

  // Setelah pengaturan berubah: fitur dimatikan → semua tab tidur kembali ke jendela;
  // workspace dihapus → tab-nya pindah ke workspace pertama.
  syncWorkspaces() {
    const ids = workspaces.list().map((w) => w.id);
    const first = ids[0];
    const wake = (key) => { this.unstash(key); };
    if (!this.workspacesOn()) {
      Object.keys(this.stash).forEach(wake);
      this.workspace = first;
    } else {
      for (const key of Object.keys(this.stash)) {
        if (ids.includes(key)) continue;
        if (first === this.workspace) wake(key);
        else { (this.stash[first] ||= { tabs: [], active: 0 }).tabs.push(...this.stash[key].tabs); delete this.stash[key]; }
      }
      if (!ids.includes(this.workspace)) { this.workspace = first; wake(first); }
    }
    this.emit();
    this.saveSoon();
  }

  workspaceMenu(x, y) {
    const list = workspaces.list();
    Menu.buildFromTemplate([
      ...list.map((w, i) => ({
        label: w.name, type: 'radio', checked: w.id === this.workspace,
        accelerator: i < 9 ? `${process.platform === 'darwin' ? 'Ctrl' : 'Alt'}+${i + 1}` : undefined, registerAccelerator: false,
        click: () => this.switchWorkspace(w.id),
      })),
      { type: 'separator' },
      { label: t('Workspace Baru'), click: () => { const w = workspaces.add(t('Workspace {n}', { n: list.length + 1 })); this.switchWorkspace(w.id); this.onWorkspacesChanged?.(); } },
      { label: t('Kelola Workspace…'), click: () => this.openSettings('tabs') },
    ]).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  }

  activate(id) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    if (tab.float) this.endFloat(tab); // potongannya sedang melayang: halamannya kembali ke tab
    const prev = this.activeStrip;
    this.panel?.hide();
    if (prev?.id !== id) { this.peek?.close(); this.notesPanel?.hide(); this.passwordPanel?.hide(); } // pindah tab: jendela intip, catatan & kata sandi ditutup
    this.downloadsPanel?.hide();
    this.suggest?.hide();
    this.find?.close();
    this.folderPanel?.hide();
    this.bubble?.hide();
    this.palette?.hide();
    this.polesPanel?.hide();
    if (prev && prev !== tab) { prev.lastActive = Date.now(); this.viewsOf(prev).forEach((v) => this.win.contentView.removeChildView(v)); }
    // Tab yang ditidurkan otomatis: pulihkan halamannya (kedua halaman kalau terbelah).
    for (const p of [tab, tab.pane2].filter(Boolean)) if (p.slept) this.wakeTab(p);
    tab.lastActive = Date.now();
    if (prev !== tab) require('./screenshot-thumb').close(this.win); // thumbnail screenshot milik tab sebelumnya
    if (this.activeId !== id) this.picked = null; // pilihan beberapa tab selesai
    this.activeId = id;
    this.tabUsed(tab);
    if (tab.sleeping) { tab.sleeping = false; tab.view.webContents.loadURL(tab.url).catch(() => {}); }
    this.viewsOf(tab).forEach((v) => this.win.contentView.addChildView(v));
    this.bar?.raise(); // bilah markah tetap di atas halaman
    this.layout();
    this.backdropSoon();
    this.setWindowTitle(this.active.title);
    siteLimits.check(this);
    this.emit(); // kirim state dulu, supaya kolom URL sudah pindah ke tab ini sebelum diberi fokus
    if (isBlank(this.active.url)) {
      this.focusAddress();
      // Tab kosong tanpa halaman (misalnya tab privat): fokus kadang diambil view yang baru ditambahkan
      // atau jendela yang baru muncul. Pastikan sekali lagi sesaat kemudian.
      const pane = this.active;
      setTimeout(() => {
        if (this.active === pane && isBlank(pane.url) && !this.editingAddress && !this.win.isDestroyed() && this.win.isFocused()) this.focusAddress();
      }, 150);
    } else this.focusPage();
    this.resumeOffer(); // tawaran menyimpan kata sandi milik tab ini
    this.saveSoon();
  }

  // quiet: tab dipindah ke workspace lain, bukan ditutup (tidak masuk "buka kembali tab").
  // keepWindow: tab terakhir ditutup karena dipindah/dibersihkan (bukan ⌘W): jendela tetap ada dengan tab baru.
  close(id, { quiet = false, keepWindow = false } = {}) {
    const i = this.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    this.endFloat(this.tabs[i]);
    const [tab] = this.tabs.splice(i, 1);
    if (!quiet) this.rememberClosed(tab);
    // Tab privat ditutup: hapus data privat kalau tidak ada lagi tab privat di jendela mana pun.
    if (tab.private) this.onPrivateClosed?.(tab.sandbox);
    if (id === this.activeId) {
      this.viewsOf(tab).forEach((v) => this.win.contentView.removeChildView(v));
      this.activeId = null;
    }
    tab.view.webContents.close();
    // Tab terbelah ditutup: halaman kanannya ikut ditutup.
    if (tab.pane2) {
      const pane = tab.pane2;
      tab.pane2 = null;
      if (!quiet) this.rememberClosed(pane);
      if (pane.private) this.onPrivateClosed?.(pane.sandbox);
      pane.view.webContents.close();
    }

    if (!this.tabs.length) {
      // Tab terakhir ditutup: jendelanya ikut ditutup (seperti Safari & Chrome).
      if (!keepWindow || this.privateWindow) { setImmediate(() => !this.win.isDestroyed() && this.win.close()); return; }
      this.create();
    }
    else if (this.activeId === null) this.activate((this.tabs.slice(i).find((x) => !x.float) || this.tabs.findLast((x) => !x.float) || this.tabs[Math.min(i, this.tabs.length - 1)]).id);
    else this.emit();
    this.saveSoon();
  }

  // Tutup beberapa tab sekaligus, tab `keepId` tetap terbuka dan jadi aktif.
  closeMany(list, keepId) {
    const strips = this.tabs.filter((x) => list.includes(x.id) && !x.keep); // yang dikunci tetap terbuka
    const ids = list.filter((id) => strips.some((x) => x.id === id));
    if (!ids.length) return;
    unsaved.closeTabs(this, strips.flatMap((x) => (x.pane2 ? [x, x.pane2] : [x])), () => {
      if (keepId !== this.activeId && ids.includes(this.activeId)) this.activate(keepId);
      ids.forEach((id) => this.close(id));
    });
  }

  // Tutup atas permintaan pengguna (⌘W, ×, menu): tanya dulu kalau ada perubahan belum disimpan (unsaved.js).
  askClose(id) {
    const strip = this.tabs.find((x) => x.id === id);
    if (!strip || this.refuseClose(strip)) return;
    unsaved.closeTabs(this, strip.pane2 ? [strip, strip.pane2] : [strip], () => this.close(id),
      id === this.activeId ? null : () => { if (this.tabs.includes(strip)) this.activate(id); });
  }

  select(index) {
    const list = this.visibleStrips();
    const tab = index < 0 ? list.at(-1) : list[index];
    if (tab) this.activate(tab.id);
  }

  navigate(input) {
    // Enter saat sebuah saran dipilih: buka alamat saran itu.
    const picked = this.suggest?.resolve(input);
    if (picked === false) { this.focusPage(); return; } // hasil hitungan: sudah disalin
    const url = picked || searchKeywords.match(input)?.url || settings.toUrl(input);
    const tab = this.active;
    if (!url || !tab) return;
    if (isInternal(url)) { this.openPage(pageOf(url) || 'settings', url.split('#')[1]); return; }
    if (settings.get('macros') === true) require('./macros').typedUrl(this, url);
    const dup = this.findDuplicate(url, tab);
    if (tab.internal && this.stripOf(tab)?.pane2) {
      // Halaman Cell di tab terbelah: ganti halaman itu saja, belahan tetap.
      this.replacePane(tab, this.create(url, { activate: false, detached: true, private: tab.private }));
      this.focusPage();
      return;
    }
    if (tab.internal) {
      // Mengetik alamat di halaman Cell (Pengaturan, tab baru, …): buka di tab biasa di posisi yang sama.
      const i = this.tabs.indexOf(tab);
      const created = this.create(url, { index: i + 1 });
      this.close(tab.id);
      if (dup) this.offerDuplicate(created, dup, true);
      return;
    }
    const fresh = isBlank(tab.url) && !tab.view.webContents.navigationHistory.canGoBack();
    tab.url = url;
    tab.trailRoot = true;
    tab.view.webContents.loadURL(url).catch(() => {});
    this.focusPage();
    if (dup) this.offerDuplicate(tab, dup, fresh);
    this.emit();
  }

  // ---- Peringatan tab ganda (opsional) ----
  // Alamat sama (tanpa #, garis miring akhir, www.) sudah terbuka di tab lain jendela ini?
  findDuplicate(url, except) {
    if (settings.get('dupTabs') !== true) return null;
    const norm = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase(); } catch { return null; } };
    const key = norm(url);
    if (!key) return null;
    return this.panes.find((p) => p !== except && !p.internal && !!p.private === !!except?.private && norm(p.url) === key) || null;
  }

  // Tawarkan "Pindah" di toolbar selama 8 detik. fresh: tab baru khusus alamat ini (ditutup kalau pindah).
  offerDuplicate(tab, other, fresh) {
    clearTimeout(this.dupTimer);
    this.dupOffer = { tabId: tab.id, otherId: other.id, fresh };
    this.dupTimer = setTimeout(() => { this.dupOffer = null; this.emit(); }, 8000);
    this.emit();
  }

  switchToDuplicate() {
    const offer = this.dupOffer;
    this.dupOffer = null;
    clearTimeout(this.dupTimer);
    if (!offer) return;
    const other = this.panes.find((p) => p.id === offer.otherId);
    const tab = this.panes.find((p) => p.id === offer.tabId);
    if (!other) { this.emit(); return; }
    const strip = this.stripOf(other);
    if (strip) { if (strip.pane2) strip.focus = other === strip.pane2 ? 2 : 1; this.activate(strip.id); }
    if (tab && tab !== other) {
      if (offer.fresh) this.close(tab.id, { keepWindow: true });
      else if (tab.view.webContents.navigationHistory.canGoBack()) tab.view.webContents.navigationHistory.goBack();
    }
    this.emit();
  }

  focusPage() {
    this.win.webContents.send('blur-address');
    if (!this.keepBehind) this.active?.view.webContents.focus();
  }

  back() { const h = this.active?.view.webContents.navigationHistory; if (h?.canGoBack()) h.goBack(); }
  forward() { const h = this.active?.view.webContents.navigationHistory; if (h?.canGoForward()) h.goForward(); }

  // Buka popup download dari menu/shortcut: toolbar yang tahu posisi tombolnya.
  showDownloads() {
    this.win.webContents.send('open-downloads');
  }

  // Screenshot halaman aktif (full: seluruh halaman sampai bawah). Halaman Cell tidak bisa di-screenshot.
  // ⌘P: dialog cetak macOS (pratinjau, pilih printer, atau "Simpan sebagai PDF"). Halaman Cell tidak dicetak.
  printPage() {
    const tab = this.active;
    if (!tab || tab.internal || tab.view.webContents.isDestroyed()) return;
    tab.view.webContents.print({}, () => {});
  }

  // Simpan ke Daftar Baca (⇧⌘D, klik kanan halaman/tautan, ⌘K). Hanya kalau fiturnya aktif.
  saveToReadingList(url = this.active?.url, title = this.active?.title, favicon = this.active?.favicon) {
    if (!readingList.enabled() || !readingList.savable(url)) return;
    if (this.active?.private) { this.flash(t('Daftar Baca tidak tersedia di tab privat'), true); return; } // daftarnya tersimpan di disk
    readingList.add(url, url === this.active?.url ? title : title || url, url === this.active?.url ? favicon : null);
    new (require('electron').Notification)({ title: t('Disimpan ke Daftar Baca'), body: title || url, silent: true }).show();
  }

  // Poles Situs Ini… (hanya kalau fiturnya aktif & tab berisi halaman web).
  // right: tepi kanan tombol Poles di toolbar (panel muncul tepat di bawahnya).
  openPoles(right) {
    if (!poles.enabled()) return;
    this.panel?.hide(); this.downloadsPanel?.hide();
    this.polesPanel?.toggle(right);
  }

  // ⇧⌘C: salin alamat halaman aktif tanpa parameter pelacak (selalu dibersihkan, apa pun pengaturan pembersih tautan).
  copyCleanLink() {
    const tab = this.active;
    if (!tab || tab.internal || !/^https?:/.test(tab.url || '')) return;
    const url = require('./url-cleaner').clean(tab.url) || tab.url;
    require('electron').clipboard.writeText(url);
    this.flash(t('Tautan bersih tersalin'));
  }

  // Sematkan tab: tab berpindah ke deretan paling kiri (sebagai ikon), tidak ikut "Tutup Tab Lain",
  // dan dibuka lagi saat Cell dimulai (walaupun "buka lagi tab terakhir" mati).
  togglePin(id) {
    const tab = this.tabs.find((x) => x.id === id);
    if (!tab || tab.private || tab.internal) return;
    tab.pinned = !tab.pinned;
    this.tabs.splice(this.tabs.indexOf(tab), 1);
    const lastPinned = this.tabs.reduce((n, x, i) => (x.pinned ? i + 1 : n), 0);
    this.tabs.splice(tab.pinned ? lastPinned : lastPinned, 0, tab);
    this.emit();
    this.saveSoon();
  }

  screenshot(full) { this.screenshotTab(this.active, full); }
  // Tombol "Cari di …" di thumbnail: baru dikirim setelah ditekan.
  searchShot(tab) { return (png, engine) => { if (!this.win.isDestroyed()) this.searchImage(nativeImage.createFromBuffer(png), tab, engine); }; }

  screenshotTab(tab, full) {
    if (!tab || tab.internal || !/^(https?|data|file):/.test(tab.view.webContents.getURL())) return;
    screenshot.take(tab, { full, win: this.win, top: this.toolbarHeight(), onSearch: this.searchShot(tab), onCut: (px) => this.flash(t('Halaman terlalu panjang: hanya {n} piksel pertama yang tersimpan', { n: px.toLocaleString(i18nLang() === 'en' ? 'en-US' : 'id-ID') }), true) }).then(() => { if (full && tab.phone) this.applyPhone(tab); });
  }

  // ⌥⌘S: seret kotak di halaman, hanya bagian itu yang disimpan.
  async screenshotArea(tab = this.active) {
    if (!tab || tab.internal || !/^(https?|data|file):/.test(tab.view.webContents.getURL())) return;
    const rect = await areaShot.pick(tab, run);
    if (rect && !this.win.isDestroyed()) screenshot.take(tab, { rect, win: this.win, top: this.toolbarHeight(), onSearch: this.searchShot(tab) });
  }

  // Huruf yang terlanjur masuk ke halaman tab baru: pindahkan ke kolom alamat.
  typeToAddress(text) {
    this.win.webContents.focus();
    this.win.webContents.send('type-address', text);
  }

  focusAddress() {
    if (this.keepBehind) return;
    this.win.webContents.focus();
    this.win.webContents.send('focus-address');
  }

  layout() {
    const tab = this.activeStrip;
    if (!tab) return;
    this.phones = [];
    if (tab.pane2) { this.layoutSplit(tab); this.sendPhones(); if (this.locked || this.privateLocked) privateLock.sync(this); return; }
    const { width, height } = this.win.getContentBounds();
    const y = tab.fullscreen ? 0 : this.toolbarHeight();
    this.placePage(tab, { x: 0, y, width, height: height - y });
    this.sendPhones();
    if (this.locked || this.privateLocked) privateLock.sync(this); // layar kunci tetap paling atas
  }

  // Kirim state ke toolbar.
  emit() {
    if (this.win.isDestroyed()) return;
    // Tab privat terkunci sudah tidak ada (ditutup): kunci tidak diperlukan lagi.
    if (this.privateLocked && !this.panes.some((p) => p.private)) { privateLock.unlock(this); return; }
    privateLock.syncIdleWatch(); // kunci-saat-diam: pemantau hanya jalan selama ada isi privat
    tabRecord.check(this); // tab privat yang terkunci berhenti direkam
    this.trailsShown();
    this.syncTitleBar();
    this.layout();
    this.bar?.update({
      tint: this.toolbarTint(),
      visible: this.bookmarksBarVisible(),
      floating: this.bookmarksBarFloating(),
      list: bookmarks.barItems().map(({ id, title, url, favicon, type }) => ({ id, title, url, favicon, folder: type === 'folder' })),
    });
    const history = this.active?.view.webContents.navigationHistory;
    this.win.webContents.send('state', {
      activeId: this.activeId,
      canBack: !!history?.canGoBack(),
      canForward: !!history?.canGoForward(),
      downloads: downloads.summary(),
      tint: this.toolbarTint(),
      // Zoom tab aktif (persen) & zoom bawaan: tanda "125%" di tab kalau berbeda.
      zoom: this.active && !this.active.internal ? Math.round(this.active.view.webContents.getZoomFactor() * 100) : null,
      defaultZoom: zoom.defaultZoom(),
      bookmarked: !!this.active && !this.active.internal && bookmarks.has(this.active.url),
      // Peringatan di kolom alamat: alamat tiruan, atau sertifikat bermasalah yang tetap dibuka.
      lookalike: this.active && !this.active.internal ? lookalike.check(this.active.url) : null,
      local: isLocalUrl(this.active?.url), // router, NAS, localhost: tanpa tanda "Tidak aman"
      certBad: !!this.active && !this.active.internal && certificates.isException(this.active.view.webContents, this.active.url),
      siteNote: this.siteNoteState(),
      password: this.passwordState(),
      toolbarLayout: settings.toolbarLayout(),
      canShot: canShot(this),
      dup: this.dupOffer && this.dupOffer.tabId === this.active?.id ? true : null,
      locked: !!this.locked, // jendela privat terkunci: isi toolbar disamarkan
      watch: privateLock.watchState(this),
      macro: settings.get('macros') === true ? require('./macros').state(this) : null,
      record: tabRecord.state(this),
      videos: this.locked || (this.privateLocked && this.active?.private) ? 0 : videoGrab.count(this.active),
      focusHidden: this.focusHidden(),
      poles: (() => {
        const a = this.active;
        const key = a && !a.internal ? poles.siteOf(a.url) : null;
        return poles.enabled() && key ? { available: true, site: key, active: !!poles.cssFor(key) } : null;
      })(),
      shield: adblock.shieldState(this.active?.url, this.active?.view.webContents.id, this.active?.private ? this.active.view.webContents.session : null),
      tabs: this.visibleStrips().map((strip) => {
        // Tab terbelah: tampilkan halaman yang aktif di dalamnya, plus favicon halaman satunya.
        const shown = strip.pane2 && strip.focus === 2 ? strip.pane2 : strip;
        const other = strip.pane2 ? (shown === strip ? strip.pane2 : strip) : null;
        let { title, url, favicon, loading, private: p, sandbox } = shown;
        if (strip.customName) title = strip.customName;
        // Tab privat terkunci: judul, alamat & ikon disembunyikan dari deretan tab.
        if (this.locked || (this.privateLocked && (p || other?.private))) { title = t('Tab privat terkunci'); url = ''; favicon = null; }
        const sb = p ? sandboxes.info(sandbox) : null;
        return {
          id: strip.id, title, url, favicon, loading: loading || !!other?.loading, private: !!p, pinned: !!strip.pinned,
          sandboxColor: sb?.color || null, sandboxNumber: sb ? (sb.id === 'shared' ? 0 : sb.number) : null,
          readerable: !!shown.readerable, reader: !!shown.reader, asleep: !!(strip.slept || strip.sleeping),
          split: other ? { favicon: other.favicon, title: other.title || other.url, side: shown === strip ? 'left' : 'right' } : null,
          audio: this.audioState(strip, other),
          capture: this.captureState(strip),
          popups: this.locked ? 0 : new Set(shown.popups || []).size,
          held: !this.locked && !!shown.held,
          gone: !this.locked && !!shown.gone,
          keep: !!strip.keep,
          floating: !!strip.float,
        };
      }),
      picked: this.pickedStrips().map((s) => s.id),
      split: this.splitGeometry(),
      splitAvailable: this.splitOn(),
      private: !!this.active?.private,
      workspace: this.workspacesOn() ? (({ id, name, color }) => ({ id, name, color }))(workspaces.get(this.workspace)) : null,
    });
  }

  // ---- Sesi ----
  saveSoon() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveSession(), 1000);
  }

  saveSession() {
    clearTimeout(this.saveTimer);
    if (!this.persist) return; // jendela privat / jendela tambahan tidak menyimpan sesi
    const open = this.tabs.filter((t) => !t.private && !isBlank(t.url) && !t.url.startsWith('data:'));
    settings.write('session.json', {
      urls: open.map((t) => t.url),
      active: Math.max(0, open.findIndex((t) => t.id === this.activeId)),
      pinned: open.map((t, i) => (t.pinned ? i : -1)).filter((i) => i >= 0),
      // Belah layar: { posisi tab: { url halaman kanan, rasio } }
      splits: Object.fromEntries(open.map((t, i) => [i, t.pane2]).filter(([, p]) => p && !p.private && !isBlank(p.url) && !p.url.startsWith('data:'))
        .map(([i, p]) => [i, { url: p.url, ratio: open[i].ratio || 0.5 }])),
      names: Object.fromEntries(open.map((t, i) => [i, t.customName]).filter(([, n]) => n)),
      kept: open.map((t, i) => (t.keep ? i : -1)).filter((i) => i >= 0),
      workspace: this.workspace,
      stash: this.stash,
    });
  }

  // crashed: Cell tertutup tidak wajar sebelumnya → pulihkan tab walaupun "buka lagi tab terakhir" mati.
  restoreOrNew({ crashed = false } = {}) {
    const saved = settings.read('session.json');
    const marks = (from, i) => ({ customName: cleanName(from.names?.[i]), keep: !!from.kept?.includes(i) });
    const session = settings.get('restoreSession') || crashed ? saved : null;
    // "Buka lagi tab terakhir" mati: tab yang disematkan tetap dibuka.
    if (!session && saved?.urls?.length && saved.pinned?.length) {
      for (const i of saved.pinned) if (saved.urls[i]) Object.assign(this.create(saved.urls[i], { activate: false }), { pinned: true, trailResume: true, ...marks(saved, i) });
      this.create();
      return;
    }
    if (crashed && session?.urls?.length) {
      new (require('electron').Notification)({
        title: t('Cell tertutup tidak wajar'),
        body: t('{n} tab terakhir sudah dipulihkan.', { n: session.urls.length }),
      }).show();
    }
    // Tab tidur workspace lain ikut dipulihkan (kalau workspace dimatikan, syncWorkspaces menggabungkannya).
    if (session?.stash && typeof session.stash === 'object') {
      this.stash = session.stash;
      if (session.workspace) this.workspace = session.workspace;
    }
    if (session?.urls?.length) {
      session.urls.forEach((url, i) => { const tab = this.create(url, { activate: false }); Object.assign(tab, { trailResume: true, ...marks(session, i) }); if (session.pinned?.includes(i)) tab.pinned = true; });
      if (splitEnabled() && session.splits) {
        const created = this.tabs.slice(-session.urls.length);
        for (const [i, sp] of Object.entries(session.splits)) {
          const strip = created[i];
          if (!strip || !sp?.url) continue;
          strip.ratio = Math.min(0.85, Math.max(0.15, Number(sp.ratio) || 0.5));
          this.attachPane(strip, Object.assign(this.create(String(sp.url), { activate: false, detached: true, private: false }), { trailResume: true }));
          strip.focus = 1;
        }
      }
      this.activate((this.tabs[session.active] || this.tabs[0]).id);
    } else {
      this.create();
    }
    if (Object.keys(this.stash).length || !workspaces.list().some((w) => w.id === this.workspace)) this.syncWorkspaces();
  }

  // ---- IPC dari toolbar ----
  registerIpc() {
    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (e.sender === this.win.webContents) fn(...args);
    });
    const popupAt = (menu, x, y) => menu.popup({ window: this.win, x: Math.round(x), y: Math.round(y) });

    on('tab:new', () => this.create());
    on('tab:close', (id) => this.askClose(id));
    on('tab:activate', (id) => this.activate(id));
    on('tab:move', (id, before) => this.moveTab(Number(id), before == null ? null : Number(before)));
    on('tab:dragStart', (id) => tabDrag.start(this, Number(id)));
    on('tab:dragEnd', (keep) => tabDrag.drop(!!keep));
    on('ui:videos', async (x, y) => { const items = await this.videoMenu(); if (items.length && !this.win.isDestroyed()) popupAt(Menu.buildFromTemplate(items), x, y); });
    on('ui:recStop', () => tabRecord.stop());
    on('tab:navigate', (text) => this.navigate(text));
    on('nav:back', () => this.back());
    on('nav:forward', () => this.forward());
    on('nav:reload', () => this.active?.view.webContents.reload());
    on('nav:stop', () => this.active?.view.webContents.stop());
    on('ui:focusPage', () => this.focusPage());
    on('ui:shield', (right) => { this.downloadsPanel?.hide(); this.panel?.toggle(right); });
    on('ui:downloads', (right) => { this.panel?.hide(); this.downloadsPanel?.toggle(right); });
    on('ui:bookmark', (x, y) => this.toggleBookmark(Number(x) || 0, Number(y) || 0));
    on('ui:reader', () => this.toggleReader());
    on('ui:zoomReset', () => this.zoomActive(0));
    on('ui:workspace', (x, y) => this.workspaceMenu(x, y));
    // Pembatas belah layar digeser (dari celah pembatas di toolbar).
    on('ui:splitDragStart', () => this.startSplitDrag());
    // Tombol belah layar: pilih tab untuk sisi kanan (atau tab baru).
    on('ui:floatEnd', (id) => { const tab = this.tabs.find((x) => x.id === id); if (tab) this.endFloat(tab); });
    on('ui:tabMute', (id) => this.toggleMute(id));
    on('ui:popups', (id, x, y) => { const items = this.popupMenu(this.tabs.find((s) => s.id === id)); if (items.length) popupAt(Menu.buildFromTemplate(items), x, y); });
    on('ui:archive', () => this.openArchive());
    on('ui:tabCapture', (id, x, y) => { const strip = this.tabs.find((s) => s.id === id); const items = strip ? this.captureItems(strip) : []; if (items.length) popupAt(Menu.buildFromTemplate(items), x, y); });
    on('ui:pick', (id) => this.pickTab(id));
    on('ui:pickRange', (id) => this.pickRange(id));
    on('ui:unpick', () => this.unpick());
    on('ui:navHistory', (dir, x, y) => this.navHistoryMenu(dir === 'forward' ? 'forward' : 'back', Number(x) || 0, Number(y) || 0));
    on('ui:dupSwitch', () => this.switchToDuplicate());
    on('ui:siteNote', () => this.toggleSiteNote());
    on('ui:password', (right) => this.togglePasswords(right));
    on('ui:watch', () => privateLock.setWatching(!privateLock.watching()));
    on('ui:macroStop', () => { const m = require('./macros'); if (m.recording(this)) m.stopRecording(); else if (m.isPaused()) m.resume(); else m.stopPlaying(); });
    on('ui:poles', (right) => this.openPoles(Number(right) || undefined));
    on('ui:split', (x, y) => {
      const strip = this.activeStrip;
      if (!strip || strip.pane2 || !this.splitOn()) return;
      const others = this.tabs.filter((o) => o !== strip && !o.pane2 && !this.isSecret(o));
      popupAt(Menu.buildFromTemplate([
        { label: t('Belah dengan Tab Baru'), click: () => this.splitNew() },
        ...(others.length ? [
          { type: 'separator' },
          { label: t('Belah dengan:'), enabled: false },
          ...others.map((o) => ({ label: o.title || o.url || t('Tab Baru'), click: () => this.splitWith(strip.id, o.id) })),
        ] : []),
      ]), x, y);
    });
    on('ui:splitSwap', () => this.activeStrip && this.swapPanes(this.activeStrip.id));
    on('ui:phoneOff', (id) => { const tab = this.panes.find((p) => p.id === id); if (tab?.phone) this.togglePhone(tab); });
    on('ui:phoneMenu', (id, x, y) => this.phoneMenu(id, Number(x) || 0, Number(y) || 0));
    on('ui:phoneSize', (id, w, h) => this.typePhoneSize(id, Number(w), Number(h)));
    on('ui:phoneRotate', (id) => this.rotatePhone(id));
    on('ui:phoneDragStart', (id, edge, x, y) => this.startPhoneDrag(id, edge, Number(x), Number(y)));
    on('ui:phoneDrag', (x, y) => this.phoneDragTo(Number(x), Number(y)));
    on('ui:phoneDragEnd', () => this.endPhoneDrag());
    on('ui:unsplit', () => this.activeStrip && this.unsplit(this.activeStrip.id));
    on('ui:closePane', () => this.closeActive());
    on('ui:splitDrag', (x) => this.splitDragTo(Number(x)));
    on('ui:splitDragEnd', () => this.endSplitDrag());
    // Kontrol di halaman mode baca (lewat preload tab): simpan pengaturan / keluar.
    this.scope.ipc('page:reader', (e, detail) => {
      const tab = this.panes.find((x) => x.view.webContents === e.sender);
      if (!tab || !detail || typeof detail !== 'object') return;
      if (detail.limit) { siteLimits.action(this, tab, detail.limit); return; }
      if (!tab.reader) return;
      if (detail.speak) { this.readAloud(tab); return; }
      if (detail.exit) this.toggleReader(tab);
      else if (detail.prefs) reader.setPrefs({ size: detail.prefs.size, font: detail.prefs.font, theme: detail.prefs.theme });
    });
    this.scope.ipc('page:tool', (e, what, value) => {
      const tab = this.panes.find((x) => x.view.webContents === e.sender);
      if (tab) this.pageTool(what, value, tab, e.senderFrame?.url);
    });
    // Warna atas halaman dari preload tab web (saat dimuat & saat di-scroll).
    this.scope.ipc('page:topColor', (e, color) => {
      const tab = this.panes.find((x) => x.view.webContents === e.sender);
      if (!tab || tab.internal || typeof color !== 'string' || color.length > 64) return;
      if (tab.pageColor === color) return;
      tab.pageColor = color;
      if (this.active === tab && !tab.themeColor) this.emitSoon();
    });
    // Perbaikan iklan YouTube: aktif kalau tingkat pemblokir di situs ini Sedang ke atas.
    this.scope.ipc('page:ytAdFix', (e, url) => {
      const tab = this.panes.find((x) => x.view.webContents === e.sender);
      if (!tab) return; // bukan tab jendela ini (jendela lain yang menjawab)
      const level = adblock.levelFor(String(url), tab.private ? e.sender.session : null);
      e.returnValue = !['off', 'soft'].includes(level);
    });
    // Gestur geser dari preload tab: 'enabled' (sinkron) atau 'back' / 'forward'.
    this.scope.ipc('page:swipe', (e, action) => {
      const tab = this.panes.find((x) => x.view.webContents === e.sender);
      if (!tab) return; // tab jendela lain yang menjawab
      // Gestur opsional: hanya aktif kalau dinyalakan di Pengaturan → Umum → Gestur.
      if (action === 'enabled') { e.returnValue = settings.get('swipeNavigation') === true; return; }
      if (action === 'pullEnabled') { e.returnValue = settings.get('pullRefresh') === true; return; }
      if (action === 'reload') { e.sender.reload(); return; }
      const history = e.sender.navigationHistory;
      if (action === 'back' && history.canGoBack()) history.goBack();
      if (action === 'forward' && history.canGoForward()) history.goForward();
    });
    this.scope.ipc('page:pipButton', (e) => {
      if (!this.panes.some((x) => x.view.webContents === e.sender)) return; // tab jendela lain yang menjawab
      e.returnValue = settings.get('pipButton') !== false;
    });
    this.scope.ipc('page:scrolled', (e) => {
      if (this.active && this.active.view.webContents === e.sender) this.backdropSoon();
    });
    on('ui:toolbarHover', (inside) => this.setBarHover('toolbar', inside));
    on('ui:editing', (editing) => { this.editingAddress = !!editing; if (this.focusMode()) { if (!editing) this.focusAway = 0; this.syncFocusChrome(); } });
    on('ui:shot', (x, y) => { if (canShot(this)) popupAt(screenshotMenu(this), x, y); });
    on('ui:menu', (x, y) => popupAt(hamburgerMenu(this), x, y));
    on('ui:tabMenu', (id, x, y) => {
      const i = this.tabs.findIndex((t) => t.id === id);
      if (i < 0) return;
      const picked = this.pickedStrips();
      if (picked.some((s) => s.id === id)) { this.pickedMenu(picked, x, y); return; }
      this.unpick();
      const capturing = this.captureItems(this.tabs[i]);
      // Tab yang disematkan tidak ikut ditutup massal.
      const others = this.tabs.filter((t) => t.id !== id && !t.pinned && !t.keep).map((t) => t.id);
      const right = this.tabs.slice(i + 1).filter((t) => !t.pinned && !t.keep).map((t) => t.id);
      popupAt(Menu.buildFromTemplate([
        ...(capturing.length ? [...capturing, { type: 'separator' }] : []),
        ...(!this.tabs[i].private && !this.tabs[i].internal ? [{ label: t(this.tabs[i].pinned ? 'Lepas Sematan' : 'Sematkan Tab'), click: () => this.togglePin(id) }] : []),
        ...(!this.tabs[i].internal ? [
          { label: t(this.tabs[i].keep ? 'Buka Kunci Tab' : 'Kunci Tab'), click: () => this.toggleKeep(id) },
          { label: t('Ganti Nama Tab…'), click: () => this.renameTab(id) },
          { type: 'separator' },
        ] : []),
        ...(settings.get('tabAudio') !== false ? [{ label: t(this.tabs[i].view.webContents.isAudioMuted() ? 'Nyalakan Suara Tab' : 'Bisukan Tab'), click: () => this.toggleMute(id) }, { type: 'separator' }] : []),
        { label: t('Tutup Tab'), enabled: !this.tabs[i].keep, click: () => this.askClose(id) },
        { label: t('Tutup Tab Lain'), enabled: others.length > 0, click: () => this.closeMany(others, id) },
        { label: t('Tutup Tab di Kanan'), enabled: right.length > 0, click: () => this.closeMany(right, id) },
        { type: 'separator' },
        { label: t('Muat Ulang'), click: () => this.tabs[i]?.view.webContents.reload() },
        { label: t('Gandakan Tab'), enabled: this.canDuplicate(this.tabs[i].pane2 && this.tabs[i].focus === 2 ? this.tabs[i].pane2 : this.tabs[i]), click: () => this.duplicateTab(id) },
        ...(siteData.siteOf(this.tabs[i].url) && !this.tabs[i].internal ? [{ label: t('Hapus Data Situs Ini…'), click: () => this.clearSiteData(this.tabs[i]) }] : []),
        { label: t('Buka Kembali Tab Tertutup'), enabled: this.closedTabs.length > 0, click: () => this.reopen() },
        this.closedMenu(),
        { type: 'separator' },
        ...this.moveWindowItems([this.tabs[i]]),
        ...this.splitMenuItems(id),
        ...(this.workspacesOn() && !this.tabs[i].private ? [
          { type: 'separator' },
          { label: t('Pindahkan ke Workspace'), submenu: workspaces.list().filter((w) => w.id !== this.workspace).map((w) => ({ label: w.name, click: () => this.moveTabToWorkspace(id, w.id) })).concat(workspaces.list().length > 1 ? [] : [{ label: t('Belum ada workspace lain'), enabled: false }]) },
        ] : []),
      ]), x, y);
    });
    on('ui:overflow', (x, y) => popupAt(Menu.buildFromTemplate(this.visibleStrips().map((tab) => ({
      label: this.isSecret(tab) ? t('Tab privat terkunci') : tab.customName || tab.title || tab.url || t('Tab Baru'),
      type: 'checkbox',
      checked: tab.id === this.activeId,
      click: () => this.activate(tab.id),
    }))), x, y));
  }
}

Object.assign(TabManager.prototype, linkStatusMethods, tabOrderMethods, tabPickMethods, savePageMethods, splitMethods, tabSleepMethods, closedTabMethods, tabMoveMethods, tabRecord.recordMethods, videoGrab.videoMethods, floatMethods, trailMethods, popups.popupMethods, unlockCopy.copyMethods, archive.archiveMethods, tabKeepMethods, drafts.draftMethods, qrReadMethods, imageSearchMethods, pageToolMethods, grabMethods, phoneMethods, passwordMethods, {
  webPrefs,
  pageBackground: () => pageBackground(),
});

module.exports = { TabManager, TOOLBAR_HEIGHT };
