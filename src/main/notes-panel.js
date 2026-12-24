// Panel catatan per situs: kotak teks kecil di bawah toolbar, tersimpan otomatis saat mengetik.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const settings = require('./settings');
const siteNotes = require('./site-notes');

const WIDTH = 240;
const HEIGHT = 170;

class NotesPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.lv = lazyView(this.scope, {
      preload: 'notes.js', file: 'notes.html', radius: 12,
      setup: (view) => view.webContents.on('blur', () => this.hide()),
      onLoad: () => this.send(),
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('nt:close', () => this.hide());
    // Geser lewat kepala panel: posisi disimpan sebagai jarak dari kanan & atas, jadi tetap menempel saat jendela diubah ukurannya.
    on('nt:dragStart', () => { this.dragFrom = this.view.getBounds(); });
    on('nt:drag', (dx, dy) => {
      if (!this.dragFrom || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
      const { width } = this.win.getContentBounds();
      this.pos = { right: width - (this.dragFrom.x + dx) - WIDTH, top: this.dragFrom.y + dy - this.tabs.toolbarHeight() };
      this.layout();
    });
    on('nt:dragEnd', () => { this.dragFrom = null; if (this.pos) settings.set('siteNotePos', this.pos); });
    on('nt:save', (text) => { if (this.site && typeof text === 'string') siteNotes.set(this.site, text); });
    win.on('resize', () => this.layout());
  }

  show(site) {
    if (!site) return;
    this.site = site;
    if (!this.visible) { this.visible = true; this.win.contentView.addChildView(this.view); }
    this.layout();
    this.send();
    this.view.webContents.focus();
  }

  toggle(site) {
    if (this.visible && this.site === site) this.hide();
    else this.show(site);
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
    this.tabs.focusPage?.();
  }

  send() {
    if (!this.visible || !this.site) return;
    this.lv.send('nt:state', { site: this.site, text: siteNotes.get(this.site) });
  }

  layout() {
    if (!this.visible) return;
    // Pertama kali: kanan atas, di bawah toolbar. Setelah digeser: posisi terakhir (tetap di dalam jendela).
    const { width, height } = this.win.getContentBounds();
    const top = this.tabs.toolbarHeight();
    const pos = this.pos ??= settings.get('siteNotePos') || { right: 12, top: 12 };
    const x = Math.max(0, Math.min(width - WIDTH, Math.round(width - WIDTH - (Number(pos.right) || 0))));
    const y = Math.max(top, Math.min(Math.max(top, height - HEIGHT), Math.round(top + (Number(pos.top) || 0))));
    this.view.setBounds({ x, y, width: WIDTH, height: HEIGHT });
  }
}

module.exports = { NotesPanel };
