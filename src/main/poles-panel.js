// Panel Poles: atur tampilan situs aktif (gelap paksa, warna tautan, font, sembunyikan elemen, CSS sendiri).
// Perubahan langsung terlihat di semua tab situs itu.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const poles = require('./poles');
const { pickElement } = require('./picker');

const WIDTH = 330;

class PolesPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 300;
    this.lv = lazyView(this.scope, {
      preload: 'poles.js', file: 'poles.html', radius: 12,
      setup: (view) => view.webContents.on('blur', () => { if (!this.picking) this.hide(); }),
      onLoad: () => this.send(),
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('pl:resize', (h) => { this.height = Math.max(120, Math.ceil(h)); this.layout(); });
    on('pl:update', (patch) => { if (this.site && !this.isPrivate()) poles.update(this.site, patch || {}); });
    on('pl:reset', () => { if (this.site && !this.isPrivate()) poles.reset(this.site); this.send(); });
    on('pl:pick', () => this.pick());
    on('pl:close', () => this.hide());
    this.scope.listen(poles.events, 'changed', () => { if (this.visible) this.send(); });
    win.on('resize', () => this.layout());
  }

  isPrivate() { return !!this.tabs.active?.private; }

  toggle(right) {
    if (this.visible) return this.hide();
    if (Date.now() - (this.hiddenAt || 0) < 250) return; // klik tombol yang baru saja menutup panel
    this.right = right;
    this.show();
  }

  show() {
    const tab = this.tabs.active;
    this.site = tab && !tab.internal ? poles.siteOf(tab.url) : null;
    if (!this.site) return;
    this.visible = true;
    this.win.contentView.addChildView(this.view);
    this.layout();
    this.send();
    this.view.webContents.focus();
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.hiddenAt = Date.now();
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  send() {
    if (!this.visible) return;
    this.lv.send('pl:state', { site: this.site, poles: poles.get(this.site), private: this.isPrivate(), enabled: poles.enabled() });
  }

  // Sembunyikan elemen: tutup panel, pilih elemen di halaman, simpan, buka panel lagi.
  async pick() {
    const wc = this.tabs.active?.view.webContents;
    if (!wc || this.isPrivate()) return;
    this.picking = true;
    this.hide();
    const selector = await pickElement(wc, { action: 'Sembunyikan' });
    this.picking = false;
    if (selector && this.site) poles.update(this.site, { addHide: selector });
    this.show();
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const top = this.tabs.toolbarHeight() + 6;
    // Di bawah tombol Poles (kalau dibuka dari toolbar), selain itu di kanan atas.
    const x = this.right ? Math.max(8, Math.min(Math.round(this.right) - WIDTH + 6, width - WIDTH - 8)) : width - WIDTH - 12;
    this.view.setBounds({ x, y: top, width: WIDTH, height: Math.min(this.height, height - top - 12) });
  }
}

module.exports = { PolesPanel };
