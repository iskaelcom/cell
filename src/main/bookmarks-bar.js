// Lapisan bilah markah, selalu di atas halaman web (di bawah popup).
const { WebContentsView } = require('electron');
const { windowScope } = require('./window-scope');
const path = require('path');

const TOOLBAR_HEIGHT = 40;
const HEIGHT = 30;

class BookmarksBar {
  constructor(win, handlers) {
    this.win = win;
    this.scope = windowScope(win);
    this.shown = false;
    this.view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, '../preload/bmbar.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    this.view.setBackgroundColor('#00000000');
    this.scope.own(this.view);
    this.view.webContents.loadFile(path.join(__dirname, '../renderer/bmbar.html'));
    this.view.webContents.on('did-finish-load', () => this.send());

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (e.sender === this.view.webContents) fn(...args);
    });
    on('bb:open', (url, newTab) => handlers.open(String(url), newTab));
    on('bb:menu', (id, x, y) => handlers.menu(String(id), x, y + TOOLBAR_HEIGHT));
    on('bb:overflow', (ids, x, y) => handlers.overflow(ids, x, y + TOOLBAR_HEIGHT));
    on('bb:hover', (inside) => handlers.hover?.(!!inside));
    win.on('resize', () => this.layout());
  }

  // visible: tampil atau tidak; floating: mengambang di atas halaman (tidak mendorong halaman).
  update({ visible, floating, list, tint }) {
    this.state = { floating, list, tint, shownAt: this.state?.shownAt || 0 };
    if (visible && !this.shown) { this.shown = true; this.state.shownAt = Date.now(); this.raise(); }
    if (!visible && this.shown) { this.shown = false; this.win.contentView.removeChildView(this.view); }
    this.layout();
    this.send();
  }

  send() {
    if (this.state) this.view.webContents.send('bb:state', this.state);
  }

  // Pastikan bilah di atas tab (dipanggil setelah tab diganti).
  raise() {
    if (!this.shown) return;
    this.win.contentView.removeChildView(this.view);
    this.win.contentView.addChildView(this.view);
    this.layout();
  }

  layout() {
    if (!this.shown) return;
    const { width } = this.win.getContentBounds();
    const shadow = this.state?.floating ? 6 : 0; // ruang untuk bayangan saat mengambang
    this.view.setBounds({ x: 0, y: TOOLBAR_HEIGHT, width, height: HEIGHT + shadow });
  }
}

module.exports = { BookmarksBar };
