// Command palette (⌘K): satu kotak untuk mencari tab terbuka, perintah, markah, dan riwayat.
// Muncul di tengah atas jendela; ↑/↓ pilih, Enter jalankan, Esc tutup.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const settings = require('./settings');
const bookmarks = require('./bookmarks');
const history = require('./history');
const searchKeywords = require('./search-keywords');
const shortcuts = require('./shortcuts');
const ocr = require('./ocr');
const { t } = require('./i18n');

const WIDTH = 600;

// Perintah: label (dicari), run(tabs). Petunjuk shortcut diambil dari shortcuts.js lewat id (keys: yang tidak bisa diubah). `when` = hanya tampil kalau tersedia.
const COMMANDS = [
  { id: 'newTab', label: 'Tab Baru', run: (x) => x.create() },
  { id: 'newWindow', label: 'Jendela Baru', run: (x) => x.newWindow() },
  { id: 'private', label: 'Jendela Privat Baru', run: (x) => x.newPrivateTab() },
  { id: 'reopen', label: 'Buka Kembali Tab Tertutup', run: (x) => x.reopen() },
  { id: 'duplicate', label: 'Gandakan Tab', page: true, run: (x) => x.duplicateTab() },
  { id: 'close', label: 'Tutup Tab', run: (x) => x.closeActive() },
  { id: 'clearSite', label: 'Hapus Data Situs Ini', page: true, run: (x) => x.clearSiteData() },
  { id: 'copyLink', label: 'Salin Tautan Bersih', page: true, run: (x) => x.copyCleanLink() },
  { id: 'reload', label: 'Muat Ulang', page: true, run: (x) => x.active?.view.webContents.reload() },
  { id: 'find', label: 'Cari di Halaman', page: true, run: (x) => x.find?.open() },
  { id: 'bookmark', label: 'Simpan ke Markah', page: true, run: (x) => x.toggleBookmark() },
  { id: 'readLater', label: 'Simpan ke Daftar Baca', page: true, when: () => require('./reading-list').enabled(), run: (x) => x.saveToReadingList() },
  { id: 'poles', label: 'Poles Situs Ini', page: true, when: () => require('./poles').enabled(), run: (x) => x.openPoles() },
  { id: 'reader', label: 'Mode Baca', page: true, run: (x) => x.toggleReader() },
  { id: 'speak', label: 'Bacakan Halaman / Berhenti', page: true, when: () => settings.get('readAloud') === true, run: (x) => x.readAloud() },
  { id: 'pip', label: 'Picture-in-Picture', page: true, run: (x) => x.togglePictureInPicture() },
  { id: 'shot', label: 'Screenshot Bagian Terlihat', page: true, run: (x) => x.screenshot(false) },
  { id: 'shotArea', label: 'Screenshot Area', page: true, run: (x) => x.screenshotArea() },
  { id: 'shotFull', label: 'Screenshot Seluruh Halaman', page: true, run: (x) => x.screenshot(true) },
  { id: 'ocr', label: 'Salin Teks dari Area', page: true, when: () => ocr.available(), run: (x) => x.copyAreaText() },
  { id: 'color', label: 'Ambil Warna', page: true, run: (x) => x.pickColor() },
  { id: 'pasteGo', label: 'Tempel & Buka', run: (x) => x.pasteAndGo() },
  { id: 'savePage', label: 'Simpan Halaman untuk Offline', page: true, run: (x) => x.savePage() },
  { id: 'print', label: 'Cetak', page: true, run: (x) => x.printPage() },
  { id: 'split', label: 'Belah Layar dengan Tab Baru', when: (x) => x.splitOn() && !x.activeStrip?.pane2, run: (x) => x.splitNew() },
  { id: 'unsplit', label: 'Pisahkan Belahan', when: (x) => !!x.activeStrip?.pane2, run: (x) => x.unsplit(x.activeStrip.id) },
  { id: 'zoomIn', label: 'Perbesar', keys: '⌘+', page: true, run: (x) => x.zoomActive(1) },
  { id: 'zoomOut', label: 'Perkecil', keys: '⌘−', page: true, run: (x) => x.zoomActive(-1) },
  { id: 'zoomReset', label: 'Ukuran Asli', keys: '⌘0', page: true, run: (x) => x.zoomActive(0) },
  { id: 'block', label: 'Blokir Elemen di Halaman', page: true, run: (x) => x.pickElement() },
  { id: 'bar', label: 'Tampilkan/Sembunyikan Bilah Markah', run: (x) => x.toggleBookmarksBar() },
  { id: 'bookmarks', label: 'Kelola Markah', run: (x) => x.openBookmarks() },
  { id: 'history', label: 'Riwayat', run: (x) => x.openHistory() },
  { id: 'downloads', label: 'Download', run: (x) => x.showDownloads() },
  { id: 'macroRec', label: 'Rekam Macro', page: true, when: () => settings.get('macros') === true && !require('./macros').recording(), run: (x) => require('./macros').startRecording(x) },
  { id: 'macroStop', label: 'Berhenti Merekam Macro', when: () => settings.get('macros') === true && require('./macros').recording(), run: () => require('./macros').stopRecording() },
  { id: 'macroResume', label: 'Lanjutkan Macro', when: () => settings.get('macros') === true && require('./macros').isPaused(), run: () => require('./macros').resume() },
  { id: 'macroHalt', label: 'Hentikan Macro', when: () => settings.get('macros') === true && require('./macros').isPlaying(), run: () => require('./macros').stopPlaying() },
  { id: 'textLink', label: 'Salin Tautan ke Teks Ini', page: true, run: (x) => x.copyTextLink() },
  { id: 'phone', label: 'Tampilan HP / Biasa', page: true, when: () => settings.get('phoneView') === true, run: (x) => x.togglePhone() },
  { id: 'qr', label: 'Kirim ke HP (QR)', page: true, when: () => settings.get('qrShare') !== false, run: (x) => x.showQr() },
  { id: 'siteNote', label: 'Catatan Situs Ini', page: true, when: () => settings.get('siteNotes') === true, run: (x) => x.toggleSiteNote() },
  { id: 'password', label: 'Isi Kata Sandi', page: true, when: () => settings.get('passwords') === true, run: (x) => x.togglePasswords() },
  { id: 'lockNow', label: 'Kunci Jendela Privat Sekarang', run: (x) => x.lockPrivateNow() },
  { id: 'watch', label: 'Sedang Menonton (tahan kunci saat diam)', when: (x) => !!require('./private-lock').watchState(x), run: () => { const l = require('./private-lock'); l.setWatching(!l.watching()); } },
  { id: 'focus', label: 'Mode Fokus', run: (x) => x.toggleFocusMode() },
  { id: 'memory', label: 'Pemakaian Memori', run: (x) => x.memoryPanel?.show() },
  { id: 'settings', label: 'Pengaturan', run: (x) => x.openSettings('general') },
  { id: 'import', label: 'Impor dari Browser Lain', run: (x) => x.openSettings('data') },
  { id: 'backup', label: 'Backup & Pulihkan', run: (x) => x.openSettings('data') },
];

const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (text, ws) => { const s = String(text || '').toLowerCase(); return ws.every((w) => s.includes(w)); };

class CommandPalette {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 64;
    this.items = [];
    this.lv = lazyView(this.scope, {
      preload: 'palette.js', file: 'palette.html', radius: 14,
      setup: (view) => view.webContents.on('blur', () => this.hide()),
      onLoad: () => { if (this.visible) { this.lv.send('cp:open'); this.query(''); } },
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('cp:query', (text) => this.query(String(text || '')));
    on('cp:run', (i) => this.run(Number(i)));
    on('cp:close', () => { this.hide(); this.tabs.focusPage(); });
    on('cp:resize', (h) => { this.height = Math.max(64, Math.ceil(h)); this.layout(); });
    win.on('resize', () => this.layout());
  }

  toggle() { this.visible ? this.hide() : this.show(); }

  show() {
    this.visible = true;
    this.win.contentView.addChildView(this.view);
    this.layout();
    this.view.webContents.focus();
    this.lv.send('cp:open');
    this.query('');
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const w = Math.min(WIDTH, width - 32);
    this.view.setBounds({ x: Math.round((width - w) / 2), y: this.tabs.toolbarHeight() + 48, width: w, height: Math.min(this.height, height - 120) });
  }

  // Susun hasil: (alamat/cari) → tab → perintah → markah → riwayat.
  query(text) {
    const x = this.tabs;
    const q = text.trim();
    const ws = words(q);
    const page = x.active && !x.active.internal && /^https?:/.test(x.active.url || '');
    const priv = !!x.active?.private || x.privateWindow;
    const items = [];
    if (q) {
      const keyword = searchKeywords.match(q);
      const url = keyword?.url || settings.toUrl(q);
      const isSearch = !!keyword || (url && url.startsWith(settings.searchUrl('')));
      const engine = keyword?.name || settings.SEARCH_ENGINES[settings.get('searchEngine')]?.label || 'web';
      items.push({ kind: isSearch ? 'search' : 'open', title: q, sub: isSearch ? t('Cari di {engine}', { engine }) : t('Buka alamat'), url });
    }
    const tabs = x.panes.filter((p) => !ws.length || matches(`${p.title} ${p.url}`, ws)).slice(0, q ? 6 : 8);
    for (const p of tabs) items.push({ kind: 'tab', title: p.title || p.url || t('Tab Baru'), sub: p.url, favicon: p.favicon, pane: p, active: p === x.active });
    const cmds = COMMANDS.filter((c) => (!c.page || page) && (!c.when || c.when(x)) && (!ws.length || matches(t(c.label) + ' ' + c.label, ws)));
    for (const c of cmds.slice(0, q ? 8 : 6)) items.push({ kind: 'command', title: t(c.label), keys: shortcuts.has(c.id) ? shortcuts.symbols(shortcuts.get(c.id)) : c.keys, cmd: c });
    // Macro tersimpan: "Jalankan macro: <nama>" (hanya kalau fiturnya aktif & sedang mencari).
    const macros = settings.get('macros') === true ? require('./macros') : null;
    if (macros && q && !macros.recording()) {
      for (const m of macros.list().filter((m) => matches(`${t('Jalankan macro')} macro ${m.name}`, ws)).slice(0, 5)) {
        items.push({ kind: 'command', title: t('Jalankan macro: {name}', { name: m.name }), cmd: { run: (x) => macros.play(x, m.id) } });
      }
    }
    if (q) {
      const seen = new Set(items.map((i) => i.url || i.pane?.url));
      for (const b of bookmarks.search(q).slice(0, 5)) if (!seen.has(b.url)) { seen.add(b.url); items.push({ kind: 'bookmark', title: b.title || b.url, sub: b.url, favicon: b.favicon, url: b.url }); }
      // Mode privat: riwayat biasa tidak ditampilkan.
      const hist = priv
        ? history.search(q, { limit: 20, private: true, sandboxes: [x.active?.sandbox].filter(Boolean) })
        : history.search(q, { limit: 40 });
      let n = 0;
      for (const h of hist) { if (n >= 5) break; if (seen.has(h.url)) continue; seen.add(h.url); n++; items.push({ kind: 'history', title: h.title || h.url, sub: h.url, favicon: h.favicon, url: h.url }); }
    }
    this.items = items;
    // text ikut dikirim: halaman mengabaikan hasil untuk ketikan yang sudah berubah.
    this.lv.send('cp:results', text, items.map(({ kind, title, sub, favicon, keys, active }) => ({ kind, title, sub, favicon, keys, active })));
  }

  run(i) {
    const item = this.items[i];
    if (!item) return;
    const x = this.tabs;
    this.hide();
    if (item.kind === 'tab') {
      const strip = x.stripOf(item.pane);
      if (strip) {
        if (strip.pane2) strip.focus = item.pane === strip.pane2 ? 2 : 1;
        x.activate(strip.id);
      }
    } else if (item.kind === 'command') {
      x.focusPage();
      item.cmd.run(x);
    } else if (item.url) {
      // Tab kosong/halaman Cell: buka di tab itu; selain itu tab baru (seperti mengetik di tab baru).
      if (!x.active || x.active.internal || /^about:blank$|^$/.test(x.active.url || '')) x.navigate(item.url);
      else x.create(item.url, { private: !!x.active?.private, opener: x.active }).trailRoot = true; // dipilih sendiri, bukan dari tautan
    }
  }
}

module.exports = { CommandPalette };
