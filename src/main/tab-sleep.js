// Tidurkan tab otomatis (opsional, Pengaturan → Umum): tab yang tidak dibuka selama N menit dilepas
// dari memori (proses halamannya ditutup). Tab tetap di deretan; saat diklik, halaman & riwayat
// mundur/majunya dipulihkan. Tidak pernah: tab aktif, tab bersuara, tab yang memakai kamera/mikrofon, tab privat, halaman Cell.
const { WebContentsView } = require('electron');
const settings = require('./settings');
const mediaUse = require('./media-use');
const unsaved = require('./unsaved');
const tabRecord = require('./tab-record');

const CHOICES = [0, 5, 15, 30, 60, 120]; // menit; 0 = mati
const minutes = () => (CHOICES.includes(Number(settings.get('tabSleep'))) ? Number(settings.get('tabSleep')) : 0);

const methods = {
  // Dipanggil berkala dan saat pengaturan berubah.
  async sleepIdleTabs() {
    const limit = minutes() * 60_000;
    if (!limit) return;
    const now = Date.now();
    const idle = (strip) => strip.id !== this.activeId && now - (strip.lastActive || strip.createdAt || now) >= limit;
    const panesOf = (strip) => [strip, strip.pane2].filter((p) => p && this.canSleep(p));
    const waiting = this.tabs.filter(idle);
    if (!waiting.some((s) => panesOf(s).length)) return;
    // Ada perubahan yang belum disimpan: tidak ditidurkan, diperiksa lagi setelah batas waktu berikutnya.
    const dirty = new Set(await unsaved.unsavedOf(waiting.flatMap(panesOf)));
    if (this.win.isDestroyed()) return;
    let changed = false;
    for (const strip of waiting) {
      if (!this.tabs.includes(strip) || !idle(strip)) continue; // ditutup atau dibuka selama diperiksa
      if (dirty.has(strip) || dirty.has(strip.pane2)) { strip.lastActive = now; continue; }
      for (const pane of panesOf(strip)) { this.sleepTab(pane); changed = true; }
    }
    if (changed) this.emit();
  },

  canSleep(tab) {
    if (tab.private || tab.internal || tab.sleeping || tab.slept) return false;
    if (!/^https?:/.test(tab.url || '')) return false;
    const wc = tab.view.webContents;
    if (wc.isDestroyed() || wc.isCurrentlyAudible() || tab.fullscreen || tab.phone || tab.float || mediaUse.holds(wc) || tabRecord.isTab(tab)) return false;
    return true;
  },

  // Simpan riwayat mundur/maju, ganti view dengan yang kosong (tanpa proses halaman), tutup yang lama.
  sleepTab(tab) {
    const old = tab.view;
    const wc = old.webContents;
    let entries = [];
    let index = 0;
    try { entries = wc.navigationHistory.getAllEntries(); index = wc.navigationHistory.getActiveIndex(); } catch { /* tanpa riwayat */ }
    tab.slept = { entries, index, zoom: wc.getZoomFactor() };
    tab.loading = false;
    // Hanya tab biasa (bukan privat/halaman Cell) yang ditidurkan, jadi preferensinya selalu webPrefs().
    const view = new WebContentsView({ webPreferences: this.webPrefs() });
    view.setBackgroundColor(this.pageBackground());
    tab.view = view;
    this.wire(tab);
    if (!wc.isDestroyed()) wc.close();
  },

  // Tab tidur dibuka lagi: pulihkan riwayat (halaman terakhir ikut dimuat).
  wakeTab(tab) {
    const s = tab.slept;
    if (!s) return;
    tab.slept = null;
    const nav = tab.view.webContents.navigationHistory;
    if (s.entries.length) nav.restore({ entries: s.entries, index: s.index }).catch(() => tab.view.webContents?.loadURL(tab.url).catch(() => {})); // ?.: tabnya bisa sudah ditutup
    else tab.view.webContents.loadURL(tab.url).catch(() => {});
  },
};

module.exports = { tabSleepMethods: methods, TAB_SLEEP_CHOICES: CHOICES };
