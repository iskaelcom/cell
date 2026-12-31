// Pilih beberapa tab sekaligus: ⌘+klik satu per satu (Ctrl di Windows), ⇧+klik untuk rentang; lalu klik kanan untuk
// menutup, menyematkan, atau memindahkannya bersama. Tab aktif selalu ikut terpilih, seperti di Chrome.
const { Menu } = require('electron');
const workspaces = require('./workspaces');
const { t } = require('./i18n');

const tabPickMethods = {
  // Tab yang terpilih, urut seperti di deretan (kosong kalau kurang dari dua).
  pickedStrips() {
    if (!this.picked?.size) return [];
    const list = this.visibleStrips().filter((s) => this.picked.has(s.id));
    return list.length > 1 ? list : [];
  },

  pickTab(id) {
    if (id === this.activeId || !this.visibleStrips().some((s) => s.id === id)) return;
    const next = new Set(this.pickedStrips().map((s) => s.id));
    if (next.has(id)) next.delete(id); else next.add(id);
    this.picked = next.size ? next.add(this.activeId) : null;
    this.emit();
  },

  // Dari tab aktif sampai tab ini.
  pickRange(id) {
    const ids = this.visibleStrips().map((s) => s.id);
    const [a, b] = [ids.indexOf(this.activeId), ids.indexOf(id)].sort((x, y) => x - y);
    if (a < 0) return;
    this.picked = new Set(ids.slice(a, b + 1));
    this.emit();
  },

  unpick() {
    if (!this.picked) return;
    this.picked = null;
    this.emit();
  },

  closePicked(strips) {
    const ids = strips.filter((s) => !s.keep).map((s) => s.id);
    // Yang tetap terbuka dan jadi aktif: tab terdekat yang tidak ikut ditutup.
    const list = this.visibleStrips();
    const at = list.findIndex((s) => s.id === this.activeId);
    const keep = [...list.slice(at + 1), ...list.slice(0, at).reverse()].find((s) => !ids.includes(s.id));
    this.closeMany([...ids.filter((id) => id !== this.activeId), ...ids.filter((id) => id === this.activeId)], keep?.id);
  },

  pinPicked(strips, pin) {
    const list = strips.filter((s) => !!s.pinned !== pin);
    for (const s of pin ? list : list.reverse()) this.togglePin(s.id); // urutannya tetap
  },

  pickedMenu(strips, x, y) {
    const n = strips.filter((s) => !s.keep).length;
    const web = strips.filter((s) => !s.private && !s.internal);
    const allPinned = web.length > 0 && web.every((s) => s.pinned);
    const others = this.workspacesOn() ? workspaces.list().filter((w) => w.id !== this.workspace) : [];
    Menu.buildFromTemplate([
      { label: t('Tutup {n} Tab', { n }), enabled: n > 0, click: () => this.closePicked(strips) },
      ...(web.length ? [{ label: t(allPinned ? 'Lepas Sematan {n} Tab' : 'Sematkan {n} Tab', { n: web.length }), click: () => this.pinPicked(web, !allPinned) }] : []),
      ...(web.length && others.length ? [{
        label: t('Pindahkan {n} Tab ke Workspace', { n: web.length }),
        submenu: others.map((w) => ({ label: w.name, click: () => this.stashTabs(web, w.id) })),
      }] : []),
      ...this.moveWindowItems(strips),
      { type: 'separator' },
      { label: t('Batal Pilih'), click: () => this.unpick() },
    ]).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  },
};

module.exports = { tabPickMethods };
