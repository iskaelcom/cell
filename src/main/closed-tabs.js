// Tab yang baru ditutup dan gandakan tab. Riwayat mundur/majunya ikut dipulihkan. Hanya di memori, tidak untuk tab privat.
const { t } = require('./i18n');

const MAX = 25;
const isBlank = (url) => !url || url === 'about:blank' || String(url).startsWith('cell://newtab');

// Riwayat mundur/maju sebuah tab, atau null kalau tidak bisa dipakai (belum dimuat, mode baca, halaman peringatan).
function trail(tab) {
  if (tab.slept) return { entries: tab.slept.entries, index: tab.slept.index };
  if (tab.sleeping || tab.internal || tab.view.webContents.isDestroyed()) return null;
  const nav = tab.view.webContents.navigationHistory;
  const entries = nav.getAllEntries();
  const index = nav.getActiveIndex();
  return entries[index]?.url === tab.url ? { entries, index } : null;
}

const label = (x) => {
  const text = String(x.name || x.title || x.url).replace(/\s+/g, ' ').trim();
  return (text.length > 50 ? `${text.slice(0, 49)}…` : text).replace(/&/g, '&&');
};

const closedTabMethods = {
  rememberClosed(tab) {
    if (isBlank(tab.url) || tab.private) return;
    this.closedTabs.push({ url: tab.url, title: tab.title, favicon: tab.favicon, name: tab.customName, trail: trail(tab) });
    if (this.closedTabs.length > MAX) this.closedTabs.shift();
  },

  // Buka tab dari data yang disimpan.
  openSaved({ url, title, favicon, name, trail: saved }, options = {}) {
    const tab = this.create(url, { ...options, activate: false, sleep: { title, favicon, name } });
    if (saved && tab.sleeping) { tab.sleeping = false; tab.slept = { ...saved }; }
    this.activate(tab.id);
    return tab;
  },

  // ⇧⌘T: yang terakhir ditutup; dari daftar: yang dipilih.
  reopen(entry = this.closedTabs.at(-1)) {
    const i = this.closedTabs.indexOf(entry);
    if (i < 0) return;
    this.closedTabs.splice(i, 1);
    this.openSaved(entry);
  },

  // Submenu "Baru Ditutup", terbaru di atas.
  closedMenu() {
    return {
      label: t('Baru Ditutup'), enabled: this.closedTabs.length > 0,
      submenu: [
        ...[...this.closedTabs].reverse().map((x) => ({ label: label(x), click: () => this.reopen(x) })),
        { type: 'separator' },
        { label: t('Kosongkan Daftar'), click: () => { this.closedTabs = []; } },
      ],
    };
  },

  canDuplicate(tab = this.active) { return !!tab && !tab.internal && /^(https?|file):/.test(tab.url || ''); },

  // Tab terbelah: halaman yang aktif saja yang digandakan.
  duplicateTab(id = this.activeId) {
    const strip = this.tabs.find((x) => x.id === id);
    const tab = strip?.pane2 && strip.focus === 2 ? strip.pane2 : strip;
    if (!this.canDuplicate(tab)) return;
    // Salinannya tidak ikut disematkan, jadi ditaruh setelah deretan tab yang disematkan.
    const index = Math.max(this.tabs.indexOf(strip) + 1, this.tabs.filter((x) => x.pinned).length);
    this.openSaved({ url: tab.url, title: tab.title, favicon: tab.favicon, trail: trail(tab) }, { index, private: tab.private, opener: tab });
  },
};

module.exports = { closedTabMethods };
