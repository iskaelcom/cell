// Lapisan bilah markah, selalu di atas halaman web (di bawah popup).
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const path = require('path');

const TOOLBAR_HEIGHT = 40;
const HEIGHT = 30;

class BookmarksBar {
  get view() { return this.lv.view; }

  constructor(win, handlers) {
    this.win = win;
    this.scope = windowScope(win);
    this.shown = false;
    // Lapisan dibuat saat pertama dipakai dan dilepas setelah lama tersembunyi (lihat lazy-view.js).
    this.lv = lazyView(this.scope, {
      preload: 'bmbar.js', file: 'bmbar.html',
      onLoad: () => this.send(),
    });

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (this.lv.is(e.sender)) fn(...args);
    });
    on('bb:open', (url, newTab) => handlers.open(String(url), newTab));
    on('bb:menu', (id, x, y) => handlers.menu(String(id), x, y + TOOLBAR_HEIGHT));
    on('bb:overflow', (ids, x, y) => handlers.overflow(ids, x, y + TOOLBAR_HEIGHT));
    on('bb:folder', (id, x, y) => handlers.folder?.(String(id), x, y + TOOLBAR_HEIGHT));
    // Seret di bilah: atur urutan (sebelum/sesudah item lain) atau masukkan ke folder.
    on('bb:place', (id, targetId, side) => {
      const bookmarks = require('./bookmarks');
      if (side === 'into') bookmarks.move(String(id), String(targetId));
      else bookmarks.place(String(id), String(targetId), side === 'after' ? 'after' : 'before');
    });
    on('bb:hover', (inside) => handlers.hover?.(!!inside));
    // Sedang menyeret di bilah: bilah auto-hide jangan disembunyikan (kursor bisa keluar-masuk saat menyeret).
    on('bb:drag', (dragging) => handlers.drag?.(!!dragging));
    win.on('resize', () => this.layout());
  }

  // visible: tampil atau tidak; floating: mengambang di atas halaman (tidak mendorong halaman).
  update({ visible, floating, list, tint }) {
    this.state = { floating, list, tint, shownAt: this.state?.shownAt || 0 };
    if (visible && !this.shown) { this.shown = true; this.state.shownAt = Date.now(); this.raise(); }
    if (!visible && this.shown) { this.shown = false; this.win.contentView.removeChildView(this.view); this.lv.release(() => !this.shown); }
    this.layout();
    this.send();
  }

  send() {
    if (this.state) this.lv.send('bb:state', this.state);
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
