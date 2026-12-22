// Bar "Cari di halaman" (⌘F): mengambang di kanan atas, tepat di bawah toolbar.
const { WebContentsView } = require('electron');
const { windowScope } = require('./window-scope');
const path = require('path');

const WIDTH = 360;
const HEIGHT = 44;

class FindBar {
  constructor(win, tabs) {
    this.win = win;
    this.scope = windowScope(win);
    this.tabs = tabs;
    this.visible = false;
    this.text = '';
    this.view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, '../preload/find.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    this.view.setBackgroundColor('#00000000');
    this.view.setBorderRadius?.(10);
    this.scope.own(this.view);
    this.view.webContents.loadFile(path.join(__dirname, '../renderer/find.html'));

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (e.sender === this.view.webContents) fn(...args);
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
    if (!this.page()) return;
    if (!this.visible) {
      this.visible = true;
      this.win.contentView.addChildView(this.view);
    }
    this.layout();
    this.view.webContents.focus();
    this.view.webContents.send('find:open', this.text);
  }

  close() {
    if (!this.visible) return;
    this.visible = false;
    this.win.contentView.removeChildView(this.view);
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
      this.view.webContents.send('find:result', { matches: 0, active: 0, empty: true });
      return;
    }
    page.findInPage(text, { forward, findNext: newSearch });
  }

  // Dipanggil dari event 'found-in-page' tab.
  result(webContents, r) {
    if (!this.visible || webContents !== this.page() || !r.finalUpdate) return;
    this.view.webContents.send('find:result', { matches: r.matches, active: r.activeMatchOrdinal });
  }

  layout() {
    if (!this.visible) return;
    const { width } = this.win.getContentBounds();
    this.view.setBounds({ x: width - WIDTH - 12, y: this.tabs.toolbarHeight() + 6, width: WIDTH, height: HEIGHT });
  }
}

module.exports = { FindBar };
