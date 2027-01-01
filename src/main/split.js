// Belah layar (opsional, Pengaturan → Umum): dua halaman kiri-kanan di dalam satu tab.
// Tab di deretan atas tetap satu objek "strip" (tab kiri); halaman kanan disimpan di strip.pane2.
// strip.focus = 1 (kiri) atau 2 (kanan): halaman yang terakhir diklik. Kolom alamat, mundur/maju, perisai,
// zoom, ⌘F, dll. berlaku untuk halaman itu (lihat getter `active` di tabs.js).
const settings = require('./settings');
const { t } = require('./i18n');
const unsaved = require('./unsaved');
const { nodeOf } = require('./trails');

const GAP = 6;          // celah pembatas (px), digambar oleh toolbar di belakang halaman
const MIN_RATIO = 0.15;

const enabled = () => settings.get('splitView') === true;

// Nama, kunci, dan sematan milik tab di deretan, bukan halamannya: ikut pindah kalau halaman kirinya berganti.
// Tab privat tidak bisa disematkan.
const moveMarks = (from, to) => { to.customName = from.customName; to.keep = from.keep; to.pinned = !!from.pinned && !to.private; from.customName = ''; from.keep = false; from.pinned = false; };

const methods = {
  splitOn() { return enabled(); },

  // Halaman yang tampil untuk tab strip ini: [kiri, kanan] atau [satu].
  viewsOf(strip) { return [strip, strip?.pane2].filter(Boolean).map((p) => p.view); },

  // Gabungkan tab `otherId` ke kanan tab `stripId`.
  splitWith(stripId, otherId) {
    if (!enabled()) return;
    const strip = this.tabs.find((x) => x.id === stripId);
    const other = this.tabs.find((x) => x.id === otherId);
    if (!strip || !other || strip === other || strip.pane2 || other.pane2) return;
    this.endFloat(other);
    if (this.activeId === other.id) { this.win.contentView.removeChildView(other.view); this.activeId = null; }
    this.tabs.splice(this.tabs.indexOf(other), 1);
    this.attachPane(strip, other);
    this.activate(strip.id);
  },

  attachPane(strip, pane) {
    strip.pane2 = pane;
    strip.focus = 2;
    strip.ratio = strip.ratio || 0.5;
    if (pane.sleeping) { pane.sleeping = false; pane.view.webContents.loadURL(pane.url).catch(() => {}); }
    if (this.activeStrip === strip) {
      this.win.contentView.addChildView(pane.view);
      this.bar?.raise();
      this.layout();
    }
    this.emit();
    this.saveSoon();
  },

  // "Buka di samping" (klik kanan tautan): di halaman sebelah kalau sudah terbelah, kalau belum buat belahan baru.
  openBeside(fromTab, url) {
    if (!enabled() || !url) return;
    const strip = this.stripOf(fromTab);
    if (!strip) return;
    if (strip.pane2) {
      const target = fromTab === strip ? strip.pane2 : strip;
      target.url = url;
      target.trailFrom = nodeOf(fromTab);
      target.view.webContents.loadURL(url).catch(() => {});
      strip.focus = target === strip ? 1 : 2;
      if (strip.id !== this.activeId) this.activate(strip.id);
      else { this.focusPage(); this.emit(); }
      return;
    }
    const pane = this.create(url, { activate: false, detached: true, private: fromTab.private, opener: fromTab });
    if (strip.id !== this.activeId) this.activate(strip.id);
    this.attachPane(strip, pane);
    this.focusPage();
  },

  // Tombol belah layar di toolbar: tab ini + tab baru di kanan, lalu kolom alamat siap diketik.
  splitNew() {
    const strip = this.activeStrip;
    if (!enabled() || !strip || strip.pane2) return;
    const pane = this.create(undefined, { activate: false, detached: true, private: strip.private, opener: strip });
    this.attachPane(strip, pane);
    this.focusAddress();
  },

  // Kembalikan jadi dua tab biasa (halaman kanan jadi tab di sebelahnya).
  unsplit(stripId) {
    const strip = this.tabs.find((x) => x.id === stripId);
    const pane = strip?.pane2;
    if (!pane) return;
    strip.pane2 = null;
    strip.focus = 1;
    if (this.activeId === strip.id) this.win.contentView.removeChildView(pane.view);
    this.tabs.splice(this.tabs.indexOf(strip) + 1, 0, pane);
    if (this.activeId === strip.id) this.layout();
    this.emit();
    this.saveSoon();
  },

  // Tutup satu halaman dari tab terbelah; halaman yang tersisa jadi tab biasa.
  // Tutup atas permintaan pengguna: tanya dulu kalau ada perubahan belum disimpan (unsaved.js).
  askClosePane(strip, which) {
    const pane = which === 2 ? strip.pane2 : strip;
    if (!pane || this.refuseClose(strip)) return;
    unsaved.closeTabs(this, [pane], () => {
      const now = this.stripOf(pane); // susunan bisa berubah selama bertanya
      if (now?.pane2) this.closePane(now, now.pane2 === pane ? 2 : 1);
      else if (now) this.close(now.id);
    });
  },

  closePane(strip, which) {
    const gone = which === 2 ? strip.pane2 : strip;
    const keep = which === 2 ? strip : strip.pane2;
    if (!gone || !keep) return;
    const shown = this.activeStrip === strip;
    if (shown) this.win.contentView.removeChildView(gone.view);
    if (which === 2) {
      strip.pane2 = null;
    } else {
      // Halaman kanan naik menggantikan strip di deretan tab.
      this.tabs[this.tabs.indexOf(strip)] = keep;
      moveMarks(strip, keep);
      strip.pane2 = null;
      if (shown) this.activeId = keep.id;
    }
    keep.focus = 1;
    keep.pane2 = null;
    this.rememberClosed(gone);
    if (gone.private) this.onPrivateClosed?.(gone.sandbox);
    gone.view.webContents.close();
    if (shown) { this.layout(); this.focusPage(); }
    this.emit();
    this.saveSoon();
  },

  // ⌘W: tutup halaman yang aktif saja kalau tab sedang terbelah.
  closeActive() {
    const strip = this.activeStrip;
    if (!strip) return;
    if (strip.pane2) this.askClosePane(strip, strip.focus === 2 ? 2 : 1);
    else this.askClose(strip.id);
  },

  swapPanes(stripId) {
    const strip = this.tabs.find((x) => x.id === stripId);
    if (!strip?.pane2) return;
    const right = strip.pane2;
    strip.pane2 = null;
    right.pane2 = strip;
    moveMarks(strip, right);
    right.ratio = 1 - (strip.ratio || 0.5);
    right.focus = strip.focus === 2 ? 1 : 2;
    this.tabs[this.tabs.indexOf(strip)] = right;
    if (this.activeId === strip.id) this.activeId = right.id;
    this.layout();
    this.emit();
    this.saveSoon();
  },

  // Ganti satu halaman (misalnya halaman Cell yang diketiki alamat) dengan halaman baru di posisi yang sama.
  replacePane(old, fresh) {
    const strip = this.stripOf(old);
    if (!strip) return;
    const shown = this.activeStrip === strip;
    if (strip === old) {
      fresh.pane2 = old.pane2; fresh.ratio = old.ratio; fresh.focus = old.focus;
      old.pane2 = null;
      moveMarks(old, fresh);
      this.tabs[this.tabs.indexOf(old)] = fresh;
      if (shown) this.activeId = fresh.id;
    } else {
      strip.pane2 = fresh;
    }
    if (shown) { this.win.contentView.removeChildView(old.view); this.win.contentView.addChildView(fresh.view); this.bar?.raise(); this.layout(); }
    old.view.webContents.close();
    this.emit();
    this.saveSoon();
  },

  // Fokus pindah ke salah satu halaman (diklik): halaman itu jadi yang aktif.
  paneFocused(tab) {
    const strip = this.activeStrip;
    if (!strip?.pane2) return;
    const focus = tab === strip.pane2 ? 2 : tab === strip ? 1 : 0;
    if (!focus || strip.focus === focus) return;
    strip.focus = focus;
    this.setWindowTitle(tab.title);
    this.emit();
  },

  // Posisi pembatas & halaman: untuk layout() dan untuk digambar toolbar.
  splitGeometry() {
    const strip = this.activeStrip;
    if (!strip?.pane2) return null;
    const { width, height } = this.win.getContentBounds();
    const y = this.toolbarHeight();
    const left = Math.round((width - GAP) * (strip.ratio || 0.5));
    return { y, height: height - y, left, right: left + GAP, width, gap: GAP, focus: strip.focus === 2 ? 2 : 1 };
  },

  layoutSplit(strip) {
    const full = [strip, strip.pane2].find((p) => p.fullscreen);
    const { width, height } = this.win.getContentBounds();
    if (full) {
      for (const p of [strip, strip.pane2]) p.view.setBounds(p === full ? { x: 0, y: 0, width, height } : { x: 0, y: 0, width: 0, height: 0 });
      return;
    }
    const g = this.splitGeometry();
    this.placePage(strip, { x: 0, y: g.y, width: g.left, height: g.height });
    this.placePage(strip.pane2, { x: g.right, y: g.y, width: width - g.right, height: g.height });
  },

  // ---- Geser pembatas: dimulai dari toolbar (celah pembatas), diteruskan lewat event mouse halaman ----
  startSplitDrag() { if (this.activeStrip?.pane2) this.splitDragging = true; },
  splitDragTo(x) {
    const strip = this.activeStrip;
    if (!this.splitDragging || !strip?.pane2) return;
    const { width } = this.win.getContentBounds();
    strip.ratio = Math.min(1 - MIN_RATIO, Math.max(MIN_RATIO, (x - GAP / 2) / (width - GAP)));
    this.layout();
    this.win.webContents.send('split', this.splitGeometry());
  },
  endSplitDrag() {
    if (!this.splitDragging) return;
    this.splitDragging = false;
    this.saveSoon();
  },

  // Fitur dimatikan di Pengaturan: semua tab terbelah dikembalikan jadi tab biasa.
  syncSplit() {
    if (enabled()) return;
    for (const strip of [...this.tabs]) if (strip.pane2) this.unsplit(strip.id);
  },

  splitMenuItems(id) {
    if (!enabled()) return [];
    const strip = this.tabs.find((x) => x.id === id);
    if (!strip) return [];
    if (strip.pane2) {
      return [
        { type: 'separator' },
        { label: t('Pisahkan Belahan'), click: () => this.unsplit(id) },
        { label: t('Tukar Kiri-Kanan'), click: () => this.swapPanes(id) },
        { label: t('Tutup Halaman Kiri'), click: () => this.askClosePane(strip, 1) },
        { label: t('Tutup Halaman Kanan'), click: () => this.askClosePane(strip, 2) },
      ];
    }
    const others = this.tabs.filter((x) => x !== strip && !x.pane2 && !this.isSecret(x));
    return [
      { type: 'separator' },
      {
        label: t('Belah dengan Tab'),
        enabled: others.length > 0,
        submenu: others.length ? others.map((o) => ({ label: o.title || o.url || t('Tab Baru'), click: () => this.splitWith(id, o.id) })) : [{ label: '—', enabled: false }],
      },
    ];
  },
};

const isBlankUrl = (url) => !url || url === 'about:blank' || String(url).startsWith('cell://newtab');

module.exports = { splitMethods: methods, splitEnabled: enabled, SPLIT_GAP: GAP };
