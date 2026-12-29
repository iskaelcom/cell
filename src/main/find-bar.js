// Bar "Cari di halaman" (⌘F): mengambang di kanan atas, tepat di bawah toolbar.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const path = require('path');

const WIDTH = 360;
const HEIGHT = 44;

class FindBar {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.scope = windowScope(win);
    this.tabs = tabs;
    this.visible = false;
    this.text = '';
    // Lapisan dibuat saat pertama dipakai dan dilepas setelah lama tersembunyi (lihat lazy-view.js).
    this.lv = lazyView(this.scope, {
      preload: 'find.js', file: 'find.html', radius: 10,
    });

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (this.lv.is(e.sender)) fn(...args);
    });
    on('find:query', (text) => this.find(String(text), { newSearch: true }));
    on('find:next', (back) => this.find(this.text, { forward: !back }));
    on('find:close', () => this.close());
    win.on('resize', () => this.layout());
  }

  page() {
    const tab = this.tabs.active;
    return tab && !tab.internal ? tab.view.webContents : null;
  }

  open() {
    // Di halaman Pengaturan, ⌘F memakai kotak "Cari pengaturan" miliknya sendiri.
    const tab = this.tabs.active;
    if (tab?.internal === 'settings') {
      tab.view.webContents.focus();
      tab.view.webContents.executeJavaScript(`(() => { const s = document.getElementById('search'); s.focus(); s.select(); })()`).catch(() => {});
      return;
    }
    if (!this.page()) return;
    if (!this.visible) {
      this.visible = true;
      this.win.contentView.addChildView(this.view);
    }
    this.layout();
    this.view.webContents.focus();
    this.lv.send('find:open', this.text);
  }

  // Dari "Cari di semua tab": buka bar dengan teks ini dan langsung tandai hasilnya.
  show(text) {
    this.text = text;
    this.open();
    this.lv.send('find:open', text, true);
    this.find(text, { newSearch: true });
  }

  close() {
    if (!this.visible) return;
    this.visible = false;
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
    const page = this.page();
    page?.stopFindInPage('keepSelection');
    page?.focus();
  }

  // ⌘G / ⇧⌘G dari menu: buka bar kalau belum, lalu lompat ke hasil berikutnya/sebelumnya.
  next(back = false) {
    if (!this.visible) this.open();
    if (this.text) this.find(this.text, { forward: !back });
  }

  find(text, { newSearch = false, forward = true } = {}) {
    const page = this.page();
    if (!page) return;
    this.text = text;
    if (!text) {
      page.stopFindInPage('clearSelection');
      this.lv.send('find:result', { matches: 0, active: 0, empty: true });
      return;
    }
    page.findInPage(text, { forward, findNext: newSearch });
  }

  // Dipanggil dari event 'found-in-page' tab.
  result(webContents, r) {
    if (!this.visible || webContents !== this.page() || !r.finalUpdate) return;
    this.lv.send('find:result', { matches: r.matches, active: r.activeMatchOrdinal });
  }

  layout() {
    if (!this.visible) return;
    const { width } = this.win.getContentBounds();
    this.view.setBounds({ x: width - WIDTH - 12, y: this.tabs.toolbarHeight() + 6, width: WIDTH, height: HEIGHT });
  }
}

module.exports = { FindBar };
