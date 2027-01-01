// Command palette (⌘K): satu kotak untuk mencari tab terbuka, perintah, markah, dan riwayat.
// Muncul di tengah atas jendela; ↑/↓ pilih, Enter jalankan, Esc tutup.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const settings = require('./settings');
const tabRecord = require('./tab-record');
const bookmarks = require('./bookmarks');
const history = require('./history');
const searchKeywords = require('./search-keywords');
const shortcuts = require('./shortcuts');
const ocr = require('./ocr');
const { t } = require('./i18n');
const { run: runIn } = require('./page-tools');

const WIDTH = 600;

// Perintah: label (dicari), run(tabs). Petunjuk shortcut diambil dari shortcuts.js lewat id (keys: yang tidak bisa diubah). `when` = hanya tampil kalau tersedia.
const imageSearch = require('./image-search');
const COMMANDS = [
  { id: 'newTab', label: 'Tab Baru', run: (x) => x.create() },
  { id: 'newWindow', label: 'Jendela Baru', run: (x) => x.newWindow() },
  { id: 'private', label: 'Jendela Privat Baru', run: (x) => x.newPrivateTab() },
  { id: 'reopen', label: 'Buka Kembali Tab Tertutup', run: (x) => x.reopen() },
  { id: 'duplicate', label: 'Gandakan Tab', page: true, run: (x) => x.duplicateTab() },
  { id: 'moveWindow', label: 'Pindahkan Tab ke Jendela Baru', page: true, when: (x) => x.tabs.length > 1 && !!x.activeStrip, run: (x) => x.moveToWindow([x.activeStrip]) },
  { id: 'close', label: 'Tutup Tab', run: (x) => x.closeActive() },
  { id: 'clearSite', label: 'Hapus Data Situs Ini', page: true, run: (x) => x.clearSiteData() },
  { id: 'copyLink', label: 'Salin Tautan Bersih', page: true, run: (x) => x.copyCleanLink() },
  { id: 'reload', label: 'Muat Ulang', page: true, run: (x) => x.active?.view.webContents.reload() },
  { id: 'find', label: 'Cari di Halaman', page: true, run: (x) => x.find?.open() },
  { id: 'findAll', label: 'Cari di Semua Tab', run: (x) => x.palette.show('text') },
  { id: 'rename', label: 'Ganti Nama Tab', when: (x) => !!x.activeStrip && !x.activeStrip.internal, run: (x) => x.renameTab(x.activeId) },
  { id: 'keep', label: 'Kunci Tab / Buka Kunci', when: (x) => !!x.activeStrip && !x.activeStrip.internal, run: (x) => x.toggleKeep(x.activeId) },
  { id: 'archive', label: 'Lihat Versi Arsip', page: true, when: (x) => x.canArchive(), run: (x) => x.openArchive() },
  { id: 'images', label: 'Unduh Semua Gambar', page: true, run: (x) => x.imagesPanel?.show() },
  { id: 'searchArea', label: 'Cari Area dengan Google Lens', page: true, when: (x) => x.canSearchArea() && imageSearch.chosen().includes('google'), run: (x) => x.searchArea(undefined, null, 'google') },
  { id: 'searchAreaYandex', label: 'Cari Area dengan Yandex', page: true, when: (x) => x.canSearchArea() && imageSearch.chosen().includes('yandex'), run: (x) => x.searchArea(undefined, null, 'yandex') },
  { id: 'qrRead', label: 'Baca Kode QR di Halaman', page: true, when: (x) => x.canReadQr(), run: (x) => x.readQr() },
  { id: 'copyUnlock', label: 'Izinkan Klik Kanan & Salin di Situs Ini', page: true, run: (x) => x.toggleCopy() },
  { id: 'bookmark', label: 'Simpan ke Markah', page: true, run: (x) => x.toggleBookmark() },
  { id: 'readLater', label: 'Simpan ke Daftar Baca', page: true, when: (x) => require('./reading-list').enabled() && !x.active?.private, run: (x) => x.saveToReadingList() },
  { id: 'poles', label: 'Poles Situs Ini', page: true, when: () => require('./poles').enabled(), run: (x) => x.openPoles() },
  { id: 'reader', label: 'Mode Baca', page: true, run: (x) => x.toggleReader() },
  { id: 'speak', label: 'Bacakan Halaman / Berhenti', page: true, when: () => settings.get('readAloud') === true, run: (x) => x.readAloud() },
  { id: 'pip', label: 'Picture-in-Picture', page: true, run: (x) => x.togglePictureInPicture() },
  { id: 'shot', label: 'Screenshot Bagian Terlihat', page: true, run: (x) => x.screenshot(false) },
  { id: 'shotArea', label: 'Screenshot Area', page: true, run: (x) => x.screenshotArea() },
  { id: 'shotFull', label: 'Screenshot Seluruh Halaman', page: true, run: (x) => x.screenshot(true) },
  { id: 'videoGrab', label: 'Unduh Video dari Halaman Ini', when: (x) => require('./video-grab').count(x.active) > 0, run: (x) => x.popVideoMenu() },
  { id: 'record', label: 'Rekam Tab Jadi Video / Berhenti', when: (x) => tabRecord.active() || x.canRecord(), run: (x) => x.toggleRecord() },
  { id: 'float', label: 'Lepas Bagian Halaman Jadi Jendela Kecil', when: (x) => x.canFloat(), run: (x) => x.floatArea() },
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
  { id: 'bookmarkUndo', label: 'Urungkan Hapus Markah', when: () => bookmarks.canUndo(), run: (x) => x.undoBookmark() },
  { id: 'history', label: 'Riwayat', run: (x) => x.openHistory() },
  { id: 'recall', label: 'Cari dari Isi Halaman yang Pernah Dibaca', when: (x) => !x.privateWindow && require('./recall').enabled(), run: (x) => x.openRecall() },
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

// Jumlah kemunculan teks di halaman yang terlihat, dan potongan kalimat di sekitar yang pertama.
const SEARCH = (q) => `(() => {
  const text = (document.body?.innerText || '').slice(0, 3e6);
  const re = new RegExp(${JSON.stringify(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))}, 'gi');
  let n = 0, first = null;
  for (let m; n < 999 && (m = re.exec(text)); n++) first ||= m;
  if (!first) return { n: 0 };
  const one = (s) => s.replace(/\\s+/g, ' ');
  const before = one(text.slice(Math.max(0, first.index - 30), first.index)).trimStart(), hit = one(first[0]);
  return { n, text: before + hit + one(text.slice(first.index + first[0].length, first.index + first[0].length + 90)), at: [before.length, before.length + hit.length] };
})()`;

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
      onLoad: () => { if (this.visible) { this.lv.send('cp:open', this.mode); this.query(''); } },
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('cp:query', (text) => this.query(String(text || '')));
    on('cp:run', (i) => this.run(Number(i)));
    on('cp:close', () => { this.hide(); this.tabs.focusPage(); });
    on('cp:resize', (h) => { this.height = Math.max(64, Math.ceil(h)); this.layout(); });
    win.on('resize', () => this.layout());
  }

  toggle() { this.visible ? this.hide() : this.show(); }

  // mode 'text': cari teks di isi semua tab yang terbuka.
  show(mode = 'all') {
    this.mode = mode;
    if (this.visible) this.win.contentView.removeChildView(this.view);
    this.visible = true;
    this.win.contentView.addChildView(this.view);
    this.layout();
    this.view.webContents.focus();
    this.lv.send('cp:open', mode);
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
    if (this.mode === 'text') { this.searchPages(text); return; }
    const x = this.tabs;
    const q = text.trim();
    const ws = words(q);
    const page = x.active && !x.active.internal && /^https?:/.test(x.active.url || '');
    const priv = !!x.active?.private || x.privateWindow;
    const items = [];
    if (q) {
      const keyword = searchKeywords.match(q);
      const url = keyword?.url || settings.toUrl(q);
      const isSearch = !!keyword || settings.isSearch(q);
      const engine = keyword?.name || settings.engine().label;
      items.push({ kind: isSearch ? 'search' : 'open', title: q, sub: isSearch ? t('Cari di {engine}', { engine }) : t('Buka alamat'), url });
    }
    const tabs = x.panes.filter((p) => !x.isSecret(p)).filter((p) => !ws.length || matches(`${p.customName || ''} ${p.title} ${p.url}`, ws)).slice(0, q ? 6 : 8);
    for (const p of tabs) items.push({ kind: 'tab', title: p.customName || p.title || p.url || t('Tab Baru'), sub: p.url, favicon: p.favicon, pane: p, active: p === x.active });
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
    this.sendItems(text, items);
  }

  // text ikut dikirim: halaman mengabaikan hasil untuk ketikan yang sudah berubah.
  sendItems(text, items) {
    this.items = items;
    this.lv.send('cp:results', text, items.map(({ kind, title, sub, favicon, keys, active, at }) => ({ kind, title, sub, favicon, keys, active, at })));
  }

  // Tab yang tertidur tidak dibangunkan, jadi isinya tidak ikut dicari.
  async searchPages(text) {
    const x = this.tabs;
    const q = text.trim();
    const turn = (this.turn = (this.turn || 0) + 1);
    if (q.length < 2) { this.sendItems(text, []); return; }
    const panes = x.panes.filter((p) => !p.internal && /^(https?|file):/.test(p.url || '') && !x.isSecret(p));
    const awake = panes.filter((p) => !p.sleeping && !p.slept);
    const found = await Promise.all(awake.map((p) => Promise.race([runIn(p.view.webContents, SEARCH(q)), new Promise((r) => setTimeout(r, 2000, null))])));
    if (turn !== this.turn || !this.visible || this.mode !== 'text') return;
    const items = awake.map((p, i) => found[i]?.n > 0 && { kind: 'found', title: `${p.title || p.url} (${found[i].n >= 999 ? '999+' : found[i].n})`, sub: String(found[i].text), at: found[i].at, favicon: p.favicon, pane: p, active: p === x.active, n: found[i].n, text: q })
      .filter(Boolean).sort((a, b) => b.n - a.n);
    const asleep = panes.length - awake.length;
    if (!items.length) items.push({ kind: 'info', title: t('Tidak ditemukan') });
    if (asleep) items.push({ kind: 'info', title: t('{n} tab yang tertidur tidak ikut dicari.', { n: asleep }) });
    this.sendItems(text, items);
  }

  run(i) {
    const item = this.items[i];
    if (!item || item.kind === 'info') return;
    const x = this.tabs;
    this.hide();
    if (item.kind === 'tab' || item.kind === 'found') {
      const strip = x.stripOf(item.pane);
      if (strip) {
        if (strip.pane2) strip.focus = item.pane === strip.pane2 ? 2 : 1;
        x.activate(strip.id);
        if (item.kind === 'found') x.find?.show(item.text);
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
