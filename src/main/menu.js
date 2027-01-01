// Menu aplikasi (shortcut), menu ☰, dan menu klik kanan halaman.
const { app, Menu, shell, clipboard } = require('electron');
const settings = require('./settings');
const { askWhereToSave } = require('./downloads');
const urlCleaner = require('./url-cleaner');
const highlights = require('./highlights');
const { t } = require('./i18n');
const shotFrame = require('./shot-frame');
const readingList = require('./reading-list');
const poles = require('./poles');
const shortcuts = require('./shortcuts');
const ocr = require('./ocr');
const imageSearch = require('./image-search');
const tabRecord = require('./tab-record');
const floatPiece = require('./float-piece');
const recall = require('./recall');
const bookmarks = require('./bookmarks');

const key = (id) => shortcuts.get(id) || undefined; // kombinasi yang berlaku sekarang

const undoItems = (tabs) => (bookmarks.canUndo() ? [{ label: t('Urungkan Hapus Markah'), click: () => tabs.undoBookmark() }] : []);
// Rekam tab (opsional). Selama merekam, di tab mana pun: Berhenti.
// Potongan melayang (opsional): menu Tampilan dan klik kanan halaman.
const floatItems = (tabs, tab) => (floatPiece.enabled() ? [{ label: t('Lepas Bagian Halaman…'), enabled: !tab || tabs.canFloat(tab), click: () => tabs.floatArea(tab) }] : []);
const recordItems = (tabs, ready = true) => (tabRecord.active() ? [{ label: t('Berhenti Merekam Tab'), click: () => tabRecord.stop() }]
  : tabRecord.enabled() ? [{ label: t('Rekam Tab Jadi Video…'), enabled: ready, click: () => tabs.toggleRecord() }] : []);

// Menu Macro: hanya kalau fiturnya dinyalakan (Pengaturan → Macro).
function macroMenu(tabs) {
  const macros = require('./macros');
  if (!macros.enabled()) return [];
  const rec = macros.recording();
  const list = macros.list();
  const playing = macros.isPlaying();
  return [
    { type: 'separator' },
    ...(playing ? [
      ...(macros.isPaused() ? [{ label: t('Lanjutkan Macro'), click: () => macros.resume() }] : []),
      { label: t('Hentikan Macro'), click: () => macros.stopPlaying() },
    ] : []),
    rec
      ? { label: t('Berhenti Merekam Macro'), click: () => macros.stopRecording() }
      : { label: t('Rekam Macro'), enabled: !macros.isPlaying(), click: () => macros.startRecording(tabs.self()) },
    {
      label: t('Jalankan Macro'),
      enabled: !rec && !playing && list.length > 0,
      submenu: list.length ? list.map((m) => ({ label: m.name, click: () => macros.play(tabs.self(), m.id) })) : [{ label: t('Belum ada'), enabled: false }],
    },
    ...(macros.latestResults() ? [{ label: t('Simpan Hasil Macro ke CSV…'), click: () => tabs.openSettings('macros') }] : []),
    { label: t('Kelola Macro…'), click: () => tabs.openSettings('macros') },
  ];
}

function buildAppMenu(tabs) {
  const wc = () => tabs.active?.view.webContents;
  const zoom = (step) => tabs.zoomActive(step); // per situs, diingat (lihat zoom.js)

  const tabItems = Array.from({ length: 8 }, (_, i) => ({
    label: t('Tab {n}', { n: i + 1 }), accelerator: `CmdOrCtrl+${i + 1}`, click: () => tabs.select(i),
  }));

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'Cell',
      submenu: [
        { role: 'about', label: t('Tentang Cell') },
        { type: 'separator' },
        { label: t('Pengaturan…'), accelerator: key('settings'), click: () => tabs.openSettings() },
        // Layanan & Sembunyikan hanya ada di macOS.
        ...(process.platform === 'darwin' ? [
          { type: 'separator' },
          { role: 'services', label: t('Layanan') },
          { type: 'separator' },
          { role: 'hide', label: t('Sembunyikan Cell') },
          { role: 'hideOthers', label: t('Sembunyikan Lainnya') },
          { role: 'unhide', label: t('Tampilkan Semua') },
        ] : []),
        { type: 'separator' },
        { role: 'quit', label: t('Keluar dari Cell') },
      ],
    },
    {
      label: t('File'),
      submenu: [
        { label: t('Tab Baru'), accelerator: key('newTab'), click: () => tabs.create() },
        { label: t('Jendela Baru'), accelerator: key('newWindow'), click: () => tabs.newWindow() },
        { label: t(settings.get('privateMode') === 'tab' ? 'Tab Privat Baru' : 'Jendela Privat Baru'), accelerator: key('private'), click: () => tabs.newPrivateTab() },
        { label: t('Kunci Jendela Privat Sekarang'), accelerator: key('lockNow'), click: () => tabs.lockPrivateNow() },
        { label: t('Buka Kembali Tab'), accelerator: key('reopen'), click: () => tabs.reopen() },
        { label: t('Gandakan Tab'), accelerator: key('duplicate'), click: () => tabs.duplicateTab() },
        { type: 'separator' },
        { label: t('Tutup Tab'), accelerator: key('close'), click: () => tabs.closeActive() }, // tab terbelah: halaman aktif saja
        { type: 'separator' },
        { label: t('Simpan Halaman untuk Offline'), accelerator: key('savePage'), click: () => tabs.savePage() },
        { label: t('Unduh Semua Gambar…'), click: () => tabs.imagesPanel?.show() },
        { label: t('Cetak…'), accelerator: key('print'), click: () => tabs.printPage() },
      ],
    },
    {
      label: t('Edit'),
      submenu: [
        { role: 'undo', label: t('Urungkan') },
        { role: 'redo', label: t('Ulangi') },
        { type: 'separator' },
        { role: 'cut', label: t('Potong') },
        { role: 'copy', label: t('Salin') },
        { role: 'paste', label: t('Tempel') },
        { role: 'pasteAndMatchStyle', label: t('Tempel dan Samakan Gaya') },
        { role: 'delete', label: t('Hapus') },
        { role: 'selectAll', label: t('Pilih Semua') },
        { type: 'separator' },
        { label: t('Salin Tautan Bersih'), accelerator: key('copyLink'), click: () => tabs.copyCleanLink() },
        { type: 'separator' },
        { label: t('Cari di Halaman…'), accelerator: key('find'), click: () => tabs.find?.open() },
        { label: t('Cari di Semua Tab…'), accelerator: key('findAll'), click: () => tabs.palette?.show('text') },
        { label: t('Cari Berikutnya'), accelerator: key('findNext'), click: () => tabs.find?.next(false) },
        { label: t('Cari Sebelumnya'), accelerator: key('findPrev'), click: () => tabs.find?.next(true) },
      ],
    },
    {
      label: t('Tampilan'),
      submenu: [
        { label: t('Muat Ulang'), accelerator: key('reload'), click: () => wc()?.reload() },
        { label: t('Muat Ulang Tanpa Cache'), accelerator: key('hardReload'), click: () => wc()?.reloadIgnoringCache() },
        { label: t('Tempel & Buka'), accelerator: key('pasteGo'), click: () => tabs.pasteAndGo() },
        { label: t('Fokus ke Address Bar'), accelerator: key('address'), click: () => tabs.focusAddress() },
        { label: t('Command Palette…'), accelerator: key('palette'), click: () => tabs.palette?.toggle() },
        { type: 'separator' },
        { label: t('Perbesar'), accelerator: 'CmdOrCtrl+=', click: () => zoom(1) },
        { label: t('Perbesar'), accelerator: 'CmdOrCtrl+Plus', visible: false, click: () => zoom(1) },
        { label: t('Perkecil'), accelerator: 'CmdOrCtrl+-', click: () => zoom(-1) },
        { label: t('Ukuran Asli'), accelerator: 'CmdOrCtrl+0', click: () => zoom(0) },
        { type: 'separator' },
        { label: t('Simpan ke Markah'), accelerator: key('bookmark'), click: () => tabs.toggleBookmark() },
        ...(readingList.enabled() ? [{ label: t('Simpan ke Daftar Baca'), accelerator: key('readLater'), click: () => tabs.saveToReadingList() }] : []),
        { label: t('Markah'), accelerator: key('bookmarks'), click: () => tabs.openBookmarks() },
        ...undoItems(tabs),
        {
          label: t('Bilah Markah'),
          submenu: [
            { label: t('Selalu'), type: 'radio', checked: tabs.bookmarksBarMode() === 'always', click: () => tabs.setBookmarksBarMode('always') },
            { label: t('Hanya di Tab Baru'), type: 'radio', checked: tabs.bookmarksBarMode() === 'newtab', click: () => tabs.setBookmarksBarMode('newtab') },
            { label: t('Sembunyikan'), type: 'radio', checked: tabs.bookmarksBarMode() === 'never', click: () => tabs.setBookmarksBarMode('never') },
            { type: 'separator' },
            { label: t('Selalu Tampilkan / Kembalikan'), accelerator: key('bar'), click: () => tabs.toggleBookmarksBar() },
          ],
        },
        { label: t('Mode Fokus'), type: 'checkbox', checked: tabs.focusMode(), accelerator: key('focus'), click: () => tabs.toggleFocusMode() },
        { label: t('Riwayat'), accelerator: key('history'), click: () => tabs.openHistory() },
        ...(recall.enabled() ? [{ label: t('Cari dari Isi Halaman…'), click: () => tabs.openRecall() }] : []),
        { label: t('Download'), accelerator: key('downloads'), click: () => tabs.showDownloads() },
        { type: 'separator' },
        { label: t('Mode Baca'), accelerator: key('reader'), click: () => tabs.toggleReader() },
        { label: t('Lihat Versi Arsip'), click: () => tabs.openArchive() },
        { label: t('Izinkan Klik Kanan & Salin').replace(/&/g, '&&'), click: () => tabs.toggleCopy() },
        ...(poles.enabled() ? [{ label: t('Poles Situs Ini…'), accelerator: key('poles'), click: () => tabs.openPoles() }] : []),
        { label: t('Picture-in-Picture'), accelerator: key('pip'), click: () => tabs.togglePictureInPicture() },
        ...floatItems(tabs),
        { type: 'separator' },
        { label: t('Screenshot Bagian Terlihat'), accelerator: key('shot'), click: () => tabs.screenshot(false) },
        { label: t('Screenshot Area…'), accelerator: key('shotArea'), click: () => tabs.screenshotArea() },
        { label: t('Screenshot Seluruh Halaman'), accelerator: key('shotFull'), click: () => tabs.screenshot(true) },
        ...recordItems(tabs),
        ...(ocr.available() ? [{ label: t('Salin Teks dari Area…'), accelerator: key('ocr'), click: () => tabs.copyAreaText() }] : []),
        ...(ocr.available() ? [{ label: t('Baca Kode QR di Halaman'), click: () => tabs.readQr() }] : []),
        ...imageSearch.areaItems(tabs),
        { label: t('Ambil Warna…'), accelerator: key('color'), click: () => tabs.pickColor() },
        ...(tabs.phoneOn() ? [{ label: t('Tampilan HP / Biasa'), click: () => tabs.togglePhone() }] : []),
        ...(settings.get('qrShare') !== false ? [{ label: t('Kirim ke HP (QR)…'), click: () => tabs.showQr() }] : []),
        ...(settings.get('siteNotes') === true ? [{ label: t('Catatan Situs Ini…'), click: () => tabs.toggleSiteNote() }] : []),
        ...macroMenu(tabs),
        { type: 'separator' },
        { label: t('Developer Tools'), accelerator: key('devtools'), click: () => wc()?.toggleDevTools() },
        { role: 'togglefullscreen', label: t('Layar Penuh') },
      ],
    },
    {
      label: t('Navigasi'),
      submenu: [
        { label: t('Kembali'), accelerator: key('back'), click: () => tabs.back() },
        { label: t('Maju'), accelerator: key('forward'), click: () => tabs.forward() },
        { type: 'separator' },
        { label: t('Tab Berikutnya'), accelerator: 'Ctrl+Tab', click: () => tabs.cycle(1) },
        { label: t('Tab Sebelumnya'), accelerator: 'Ctrl+Shift+Tab', click: () => tabs.cycle(-1) },
        { type: 'separator' },
        ...tabItems,
        { label: t('Tab Terakhir'), accelerator: 'CmdOrCtrl+9', click: () => tabs.select(-1) },
        ...(require('./workspaces').enabled() ? [
          { type: 'separator' },
          ...require('./workspaces').list().slice(0, 9).map((w, i) => ({
            label: t('Workspace: {name}', { name: w.name }), accelerator: process.platform === 'darwin' ? `Ctrl+${i + 1}` : `Alt+${i + 1}`, click: () => tabs.switchWorkspaceIndex(i), // Windows: Ctrl+angka dipakai pindah tab
          })),
        ] : []),
      ],
    },
    {
      role: 'windowMenu',
      label: t('Jendela'),
      submenu: [
        { role: 'minimize', label: t('Minimalkan') },
        { role: 'zoom', label: t('Perbesar Jendela') },
        { type: 'separator' },
        { role: 'front', label: t('Bawa Semua ke Depan') },
      ],
    },
  ]));
}

// Pilihan bingkai screenshot; ukuran, bilah, dan warna sendiri diatur di Pengaturan.
function frameMenu(tabs) {
  const now = shotFrame.current();
  const item = (id, label) => ({ label, type: 'radio', checked: now === id, click: () => settings.set('shotFrame', id) });
  return [
    item(null, t('Tanpa Bingkai')),
    ...Object.entries(shotFrame.FRAMES).map(([id, f]) => item(id, t(f.name))),
    ...(now && !shotFrame.FRAMES[now] ? [item(now, t('Warna Sendiri'))] : []),
    { type: 'separator' },
    { label: t('Atur Bingkai…'), click: () => tabs.openSettings('appearance') },
  ];
}

// Halaman yang bisa difoto; halaman privat yang terkunci tidak.
function canShot(tabs) {
  const page = tabs.active;
  return !!page && !page.internal && /^(https?|data|file):/.test(page.url || '') && !tabs.locked && !(tabs.privateLocked && page.private);
}
const shotItems = (tabs) => [
    { label: t('Screenshot Bagian Terlihat'), accelerator: key('shot'), enabled: canShot(tabs), click: () => tabs.screenshot(false) },
    { label: t('Screenshot Area…'), accelerator: key('shotArea'), enabled: canShot(tabs), click: () => tabs.screenshotArea() },
    { label: t('Screenshot Seluruh Halaman'), accelerator: key('shotFull'), enabled: canShot(tabs), click: () => tabs.screenshot(true) },
    { label: t('Bingkai Screenshot'), submenu: frameMenu(tabs) },
    ...recordItems(tabs, tabs.canRecord()),
];
const screenshotMenu = (tabs) => Menu.buildFromTemplate(shotItems(tabs)); // ikon di toolbar

function hamburgerMenu(tabs) {
  const page = tabs.active;
  const canPick = !!page && !page.internal && /^https?:/.test(page.url);
  return Menu.buildFromTemplate([
    { label: t('Tab Baru'), accelerator: key('newTab'), click: () => tabs.create() },
    { label: t('Jendela Baru'), accelerator: key('newWindow'), click: () => tabs.newWindow() },
    { label: t(settings.get('privateMode') === 'tab' ? 'Tab Privat Baru' : 'Jendela Privat Baru'), accelerator: key('private'), click: () => tabs.newPrivateTab() },
    { label: t('Buka Kembali Tab'), accelerator: key('reopen'), enabled: tabs.closedTabs.length > 0, click: () => tabs.reopen() },
    tabs.closedMenu(),
    { type: 'separator' },
    { label: t('Blokir Elemen di Halaman…'), enabled: canPick, click: () => tabs.pickElement() },
    { label: t('Simpan Halaman untuk Offline'), accelerator: key('savePage'), enabled: tabs.canSavePage(page), click: () => tabs.savePage() },
    { label: t('Unduh Semua Gambar…'), enabled: canPick, click: () => tabs.imagesPanel?.show() },
    { label: t('Izinkan Klik Kanan & Salin').replace(/&/g, '&&'), type: 'checkbox', enabled: tabs.canUnlockCopy(page), checked: tabs.copyUnlocked(page), click: () => tabs.toggleCopy() },
    { label: t('Cetak…'), accelerator: key('print'), enabled: !!page && !page.internal, click: () => tabs.printPage() },
    ...shotItems(tabs),
    ...(ocr.available() ? [{ label: t('Salin Teks dari Area…'), accelerator: key('ocr'), enabled: canPick, click: () => tabs.copyAreaText() }] : []),
    ...(ocr.available() ? [{ label: t('Baca Kode QR di Halaman'), enabled: canPick, click: () => tabs.readQr() }] : []),
    ...imageSearch.areaItems(tabs, canPick),
    { label: t('Ambil Warna…'), accelerator: key('color'), enabled: canPick, click: () => tabs.pickColor() },
    { label: t('Markah'), accelerator: key('bookmarks'), click: () => tabs.openBookmarks() },
    ...undoItems(tabs),
    { label: t('Riwayat'), accelerator: key('history'), click: () => tabs.openHistory() },
    { label: t('Download'), accelerator: key('downloads'), click: () => tabs.showDownloads() },
    { type: 'separator' },
    { label: t('Pemakaian Memori'), click: () => tabs.memoryPanel?.show() },
    { label: t('Pengaturan'), accelerator: key('settings'), click: () => tabs.openSettings('general') },
    { label: t('Tentang Cell'), click: () => tabs.openSettings('about') },
  ]);
}

// highlightId: stabilo yang diklik kanan (kalau ada); table: ada tabel di titik itu.
function pageContextMenu(tabs, tab, p, highlightId = null, table = false) {
  const wc = tab.view.webContents;
  const items = [];
  // Sedang merekam macro di tab ini: ambil teks elemen yang diklik kanan ke kolom CSV.
  if (require('./macros').recordingIn(wc)) {
    items.push({ label: t('Macro: Ambil Teks Ini ke CSV'), click: () => require('./macros').addExtract(wc, p.x, p.y) }, { type: 'separator' });
  }

  if (p.misspelledWord) {
    p.dictionarySuggestions.slice(0, 5).forEach((s) =>
      items.push({ label: s, click: () => wc.replaceMisspelling(s) }));
    if (p.dictionarySuggestions.length) items.push({ type: 'separator' });
  }
  if (p.linkURL) {
    items.push(
      { label: t('Buka Link di Tab Baru'), click: () => tabs.create(p.linkURL, { activate: false, private: tab.private, opener: tab }) },
      ...(tabs.splitOn() ? [{ label: t('Buka di Samping'), click: () => tabs.openBeside(tab, p.linkURL) }] : []),
      ...(readingList.enabled() && !tab.private ? [{ label: t('Simpan Tautan ke Daftar Baca'), click: () => tabs.saveToReadingList(p.linkURL, p.linkText) }] : []),
      ...(settings.get('qrShare') !== false && /^https?:/.test(p.linkURL) ? [{ label: t('Kirim Tautan ke HP (QR)…'), click: () => tabs.showQr(p.linkURL, p.linkText || '') }] : []),
      { label: t('Download File dari Link'), click: () => wc.downloadURL(p.linkURL) },
      { label: t('Salin Alamat Link'), click: () => clipboard.writeText(urlCleaner.forCopy(p.linkURL)) },
      { type: 'separator' },
    );
  }
  if (p.mediaType === 'video') {
    items.push(
      { label: t('Picture-in-Picture'), accelerator: key('pip'), registerAccelerator: false, click: () => tabs.togglePictureInPicture(p.x, p.y) },
      { type: 'separator' },
    );
  }
  if (p.mediaType === 'image' && p.srcURL) {
    items.push(
      { label: t('Simpan Gambar'), click: () => wc.downloadURL(p.srcURL) },
      { label: t('Simpan Gambar Sebagai…'), click: () => { askWhereToSave(p.srcURL); wc.downloadURL(p.srcURL); } },
      { label: t('Salin Gambar'), click: () => wc.copyImageAt(p.x, p.y) },
      ...imageSearch.contextItems(tabs, tab, p),
      { label: t('Salin Alamat Gambar'), click: () => clipboard.writeText(p.srcURL) },
      { label: t('Unduh Semua Gambar…'), click: () => tabs.imagesPanel?.show(tab) },
      { label: t('Buka Gambar di Tab Baru'), click: () => tabs.create(p.srcURL, { activate: false, private: tab.private, opener: tab }) },
      { type: 'separator' },
    );
  }
  // Kode QR bisa berupa gambar, canvas, atau SVG: dibaca dari tampilan halamannya.
  if ((p.mediaType === 'image' || p.mediaType === 'canvas') && tabs.canReadQr(tab)) {
    const { width, height } = tab.view.getBounds();
    items.push({ label: t('Baca Kode QR'), click: () => tabs.readQr(tab, { x: p.x / width, y: p.y / height }) }, { type: 'separator' });
  }
  if (p.isEditable) {
    items.push({ role: 'cut', label: t('Potong') }, { role: 'copy', label: t('Salin') }, { role: 'paste', label: t('Tempel') }, { type: 'separator' });
    if (settings.get('passwords') === true && tab.pw?.kind) items.push({ label: t('Isi Kata Sandi…'), click: () => tabs.togglePasswords() }, { type: 'separator' });
  } else if (p.selectionText.trim()) {
    const q = p.selectionText.trim();
    const short = q.length > 24 ? q.slice(0, 24) + '…' : q;
    items.push(
      { role: 'copy', label: t('Salin') },
      ...(!tab.internal && /^https?:/.test(tab.reader?.url || tab.url || '') ? [{ label: t('Salin Tautan ke Teks Ini'), click: () => tabs.copyTextLink(tab) }] : []),
      { label: t('Cari "{q}" di {engine}', { q: short, engine: settings.engine().label }), click: () => tabs.create(settings.searchUrl(q), { private: tab.private, opener: tab }) },
      ...(settings.get('readAloud') === true ? [{ label: t('Bacakan Teks Ini'), click: () => tabs.readAloud(tab) }] : []),
      ...(tabs.canHighlight(tab) ? [{ label: t('Stabilo'), submenu: Object.entries(highlights.COLORS).map(([color, name]) => ({ label: t(name), click: () => tabs.highlightSelection(tab, color) })) }] : []),
      { type: 'separator' },
    );
  }
  if (table) items.push({ label: t('Simpan Tabel ke CSV…'), click: () => tabs.saveTable(tab) }, { type: 'separator' });
  if (highlightId) items.push({ label: t('Hapus Stabilo Ini'), click: () => highlights.remove(highlightId) }, { type: 'separator' });
  items.push(
    // accelerator di sini hanya petunjuk (registerAccelerator: false); shortcut aslinya ada di menu aplikasi.
    { label: t('Kembali'), accelerator: key('back'), registerAccelerator: false, enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
    { label: t('Maju'), accelerator: key('forward'), registerAccelerator: false, enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
    { label: t('Muat Ulang'), accelerator: key('reload'), registerAccelerator: false, click: () => wc.reload() },
    { type: 'separator' },
    { label: t('Salin Tautan Bersih'), accelerator: key('copyLink'), registerAccelerator: false, click: () => tabs.copyCleanLink() },
    ...(/^https?:/.test(tab.url || '') && !tab.internal ? [{ label: t('Hapus Data Situs Ini…'), click: () => tabs.clearSiteData() }] : []),
    ...(readingList.enabled() && !tab.private ? [{ label: t('Simpan ke Daftar Baca'), accelerator: key('readLater'), registerAccelerator: false, click: () => tabs.saveToReadingList(tab.url, tab.title, tab.favicon) }] : []),
    ...floatItems(tabs, tab),
    ...(tab.phone || tabs.canPhone(tab) ? [{ label: t(tab.phone ? 'Kembali ke Tampilan Biasa' : 'Tampilan HP'), click: () => tabs.togglePhone(tab) }] : []),
    ...(settings.get('qrShare') !== false ? [{ label: t('Kirim ke HP (QR)…'), click: () => tabs.showQr(tab.url, tab.title) }] : []),
    ...(settings.get('readAloud') === true && !tab.internal && !p.selectionText.trim() ? [{ label: t('Bacakan Halaman / Berhenti'), click: () => tabs.readAloud(tab) }] : []),
    ...(settings.get('siteNotes') === true && !tab.private ? [{ label: t('Catatan Situs Ini…'), click: () => tabs.toggleSiteNote() }] : []),
    ...(poles.enabled() ? [{ label: t('Poles Situs Ini…'), accelerator: key('poles'), registerAccelerator: false, click: () => tabs.openPoles() }] : []),
    ...(tabs.copyUnlocked(tab) ? [{ label: t('Izinkan Klik Kanan & Salin').replace(/&/g, '&&'), type: 'checkbox', checked: true, click: () => tabs.toggleCopy(tab) }] : []),
    ...(tab.gone ? [{ label: t('Lihat Versi Arsip'), click: () => tabs.openArchive(tab) }] : []),
    ...(tabs.canSavePage(tab) ? [{ label: t('Simpan Halaman untuk Offline'), accelerator: key('savePage'), registerAccelerator: false, click: () => tabs.savePage(tab) }] : []),
    { label: t('Cetak…'), accelerator: key('print'), registerAccelerator: false, click: () => wc.print({}, () => {}) },
    { label: t('Screenshot Bagian Terlihat'), accelerator: key('shot'), registerAccelerator: false, click: () => tabs.screenshotTab(tab, false) },
    { label: t('Screenshot Area…'), accelerator: key('shotArea'), registerAccelerator: false, click: () => tabs.screenshotArea(tab) },
    { label: t('Screenshot Seluruh Halaman'), accelerator: key('shotFull'), registerAccelerator: false, click: () => tabs.screenshotTab(tab, true) },
    { type: 'separator' },
    { label: t('Blokir Elemen…'), click: () => tabs.pickElement() },
    { label: t('Inspect'), click: () => wc.inspectElement(p.x, p.y) },
  );
  Menu.buildFromTemplate(items).popup({ window: tabs.win });
}

module.exports = { buildAppMenu, hamburgerMenu, screenshotMenu, canShot, pageContextMenu };
