// Memindahkan tab: diseret di deretan tab, atau dipindah ke jendela lain dari klik kanan tab.
// Ke jendela lain, halamannya sendiri yang dipindahkan, tidak dimuat ulang: video tetap jalan dan isian formulir tetap ada.
const tabRecord = require('./tab-record');
const { t } = require('./i18n');

// Tab yang sedang dipakai macro tetap di jendelanya.
const canMove = (strip) => ![strip, strip.pane2].some((p) => p && require('./macros').uses(p));
const isPrivate = (strip) => !!(strip.private || strip.pane2?.private);
const short = (text) => { const s = String(text).replace(/\s+/g, ' ').trim(); return (s.length > 40 ? `${s.slice(0, 39)}…` : s).replace(/&/g, '&&'); };

const tabMoveMethods = {
  // Taruh tab sebelum tab `beforeId` (null = paling kanan). Tab yang disematkan tetap berkumpul di kiri.
  moveTab(id, beforeId = null) {
    const strip = this.tabs.find((s) => s.id === id);
    if (!strip || id === beforeId) return;
    const rest = this.tabs.filter((s) => s !== strip);
    const pinned = rest.filter((s) => s.pinned).length;
    const at = rest.findIndex((s) => s.id === beforeId);
    const want = at < 0 ? rest.length : at;
    rest.splice(strip.pinned ? Math.min(want, pinned) : Math.max(want, pinned), 0, strip);
    this.tabs = rest;
    this.emit();
    this.saveSoon();
  },

  canMoveStrips(strips) { return !this.locked && strips.length > 0 && strips.every((s) => canMove(s) && !this.isSecret(s)); },

  // Jendela yang boleh menerima tab ini: tab biasa tidak masuk jendela privat; jendela terkunci atau tersembunyi dilewati.
  moveTargets(strips) {
    const normal = strips.some((s) => !isPrivate(s));
    return (this.otherWindows?.() || []).filter((w) => !w.win.isDestroyed() && w.win.isVisible() && !w.locked && !w.privateLocked && !(normal && w.privateWindow));
  },

  // Bagian menu klik kanan tab.
  moveWindowItems(strips) {
    const n = strips.length;
    const ok = this.canMoveStrips(strips);
    const targets = ok ? this.moveTargets(strips) : [];
    const fresh = { enabled: ok && n < this.tabs.length, click: () => this.moveToWindow(strips) };
    if (!targets.length) return [{ label: n > 1 ? t('Pindahkan {n} Tab ke Jendela Baru', { n }) : t('Pindahkan ke Jendela Baru'), ...fresh }];
    return [{
      label: n > 1 ? t('Pindahkan {n} Tab ke Jendela', { n }) : t('Pindahkan ke Jendela'),
      submenu: [
        { label: t('Jendela Baru'), ...fresh },
        { type: 'separator' },
        ...targets.map((w) => {
          const more = w.tabs.length - 1;
          const name = short(w.activeStrip?.customName || w.active?.title || w.active?.url || t('Tab Baru'));
          return { label: more > 0 ? t('{name} (+{n} tab)', { name, n: more }) : name, click: () => this.moveToWindow(strips, w) };
        }),
      ],
    }];
  },

  // target: TabManager jendela tujuan; kosong = jendela baru. before: id tab di kanannya nanti; at: letak jendela baru.
  moveToWindow(strips, target = null, { before = null, at = null } = {}) {
    const list = strips.filter((s) => this.tabs.includes(s));
    if (!this.canMoveStrips(list) || target?.win.isDestroyed() || (!target && list.length >= this.tabs.length)) return;
    const active = list.find((s) => s.id === this.activeId) || list[0];
    const to = target || this.openEmptyWindow(list.every(isPrivate), at);
    const left = Math.min(...list.map((s) => this.tabs.indexOf(s)));
    for (const s of list) this.release(s);
    for (const s of list) to.adopt(s, before);
    to.activate(active.id);
    // Jendela ini mengaktifkan tab sebelahnya, tapi tidak meminta fokus: di macOS itu menariknya ke depan jendela tujuan.
    this.keepBehind = true;
    try {
      if (!this.tabs.length) setImmediate(() => !this.win.isDestroyed() && this.win.close());
      else if (this.activeId === null) this.activate(this.tabs[Math.min(left, this.tabs.length - 1)].id);
      else this.emit();
    } finally { this.keepBehind = false; }
    this.saveSoon();
    if (to.win.isMinimized()) to.win.restore();
    to.win.focus();
  },

  // Lepas tab dari jendela ini tanpa menutup halamannya.
  release(strip) {
    this.endFloat(strip);
    if (strip.id === this.activeId) {
      this.viewsOf(strip).forEach((v) => this.win.contentView.removeChildView(v));
      this.activeId = null;
    }
    this.tabs.splice(this.tabs.indexOf(strip), 1);
    this.picked = null;
    for (const pane of [strip, strip.pane2]) pane?.unwire?.();
  },

  // Terima tab yang dilepas jendela lain: halaman yang sama, disambungkan ke jendela ini.
  adopt(strip, before = null) {
    for (const pane of [strip, strip.pane2].filter(Boolean)) {
      pane.id = this.nextId++; // nomor tab berlaku per jendela
      this.wire(pane, true);
      tabRecord.moved(pane, this);
      if (pane.private) this.hadPrivate = true;
    }
    this.tabs.push(strip);
    this.moveTab(strip.id, before); // sekaligus merapikan letak tab yang disematkan
  },
};

module.exports = { tabMoveMethods };
