// Ganti nama tab dan kunci tab. Keduanya ikut tersimpan di sesi dan workspace.
const { ask } = require('./ask');
const { t } = require('./i18n');

const clean = (name) => String(name || '').replace(/\s+/g, ' ').trim().slice(0, 60);

const tabKeepMethods = {
  // Data tab untuk disimpan (workspace).
  tabData: ({ url, title, favicon, customName, keep, pinned }) => ({ url, title, favicon, ...(customName ? { name: customName } : {}), ...(keep ? { keep: true } : {}), ...(pinned ? { pinned: true } : {}) }),

  async renameTab(id) {
    const strip = this.tabs.find((s) => s.id === id);
    if (!strip || strip.internal) return;
    const answer = await ask(this.win, { kind: 'name', value: strip.customName || '', original: strip.title || strip.url });
    if (answer && this.tabs.includes(strip)) this.nameTab(strip, answer.name);
  },
  nameTab(strip, name) { strip.customName = clean(name); this.emit(); this.saveSoon(); },

  toggleKeep(id) {
    const strip = this.tabs.find((s) => s.id === id);
    if (!strip || strip.internal) return;
    strip.keep = !strip.keep;
    this.emit();
    this.saveSoon();
  },
  // true = tab ini dikunci, jangan ditutup.
  refuseClose(strip) {
    if (!strip?.keep) return false;
    this.flash(t('Tab ini dikunci. Klik kanan tab untuk membuka kuncinya.'), true);
    return true;
  },
};

module.exports = { tabKeepMethods, clean };
