// Berpindah tab: ⌃Tab (urutan deretan, atau yang terakhir dipakai), dan riwayat halaman di tombol Kembali/Maju.
const { Menu } = require('electron');
const settings = require('./settings');
const { t } = require('./i18n');

const MAX_PAGES = 15;
const WALK_LIMIT = 10_000; // tombol ⌃ dilepas di luar Cell: jalannya dianggap selesai

const tabOrderMethods = {
  cycle(step) {
    const list = this.visibleStrips().filter((x) => !x.float); // potongan yang melayang tidak ditarik kembali
    const n = list.length;
    if (n < 2) return;
    if (settings.get('tabMru') !== true) {
      const i = list.findIndex((x) => x.id === this.activeId);
      this.activate(list[(i + step + n) % n].id);
      return;
    }
    // Selama ⌃ ditahan urutannya dibekukan, supaya Tab berikutnya maju terus dan tidak bolak-balik di dua tab.
    this.walk ||= { ids: list.map((s, i) => [s, i]).sort(([a, i], [b, j]) => (b.usedAt || 0) - (a.usedAt || 0) || i - j).map(([s]) => s.id) };
    const ids = this.walk.ids.filter((id) => list.some((s) => s.id === id));
    const next = ids[(ids.indexOf(this.activeId) + step + ids.length) % ids.length];
    this.walk.moving = true;
    this.activate(next);
    this.walk.moving = false;
    clearTimeout(this.walk.timer);
    this.walk.timer = setTimeout(() => this.endWalk(), WALK_LIMIT);
  },

  // Dipanggil activate(): pindah tab dengan cara lain mengakhiri ⌃Tab yang sedang berjalan.
  tabUsed(strip) {
    if (this.walk?.moving) return;
    this.endWalk(false);
    strip.usedAt = this.useCount = (this.useCount || 0) + 1;
  },

  endWalk(mark = true) {
    if (!this.walk) return;
    clearTimeout(this.walk.timer);
    this.walk = null;
    if (mark && this.activeStrip) this.tabUsed(this.activeStrip);
  },

  // Tombol ⌃ dilepas (di halaman atau di toolbar).
  watchWalk(wc) {
    wc.on('before-input-event', (_e, input) => { if (this.walk && input.type === 'keyUp' && input.key === 'Control') this.endWalk(); });
  },

  // Klik kanan / tahan tombol Kembali atau Maju: lompat langsung ke halaman tertentu.
  navHistoryMenu(dir, x, y) {
    const tab = this.active;
    if (!tab || this.locked || (this.privateLocked && tab.private)) return;
    const nav = tab.view.webContents.navigationHistory;
    const now = nav.getActiveIndex();
    const pages = nav.getAllEntries().map((e, index) => ({ ...e, index })).filter((e) => (dir === 'back' ? e.index < now : e.index > now));
    if (dir === 'back') pages.reverse(); // yang terdekat di atas
    const items = pages.filter((e) => !/^(data|about):/.test(e.url)).slice(0, MAX_PAGES).map((e) => {
      const label = (e.title || e.url).replace(/\s+/g, ' ').trim();
      return { label: label.length > 60 ? `${label.slice(0, 60)}…` : label, toolTip: e.url, click: () => { if (!tab.view.webContents.isDestroyed()) nav.goToIndex(e.index); } };
    });
    if (!items.length) return;
    Menu.buildFromTemplate([...items, { type: 'separator' }, { label: t('Riwayat'), click: () => this.openHistory() }])
      .popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  },
};

module.exports = { tabOrderMethods };
