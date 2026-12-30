// Popup riwayat download: muncul di bawah ikon download di toolbar.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const path = require('path');
const downloads = require('./downloads');

const WIDTH = 360;
const TOOLBAR_HEIGHT = 40;

class DownloadsPanel {
  get view() { return this.lv.view; }

  constructor(win) {
    this.win = win;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 160;
    this.right = 0;
    this.hiddenAt = 0;
    this.keepOpenUntil = 0;
    // Lapisan dibuat saat pertama dipakai dan dilepas setelah lama tersembunyi (lihat lazy-view.js).
    this.lv = lazyView(this.scope, {
      preload: 'downloads.js', file: 'downloads.html', radius: 12,
      setup: (view) => {
        // Tutup saat klik di luar, kecuali sesaat setelah aksi di panel (membuka file/Finder mencuri fokus).
        view.webContents.on('blur', () => {
          if (Date.now() < this.keepOpenUntil) return;
          this.hide();
        });
      },
      onLoad: () => this.update(),
    });

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (this.lv.is(e.sender)) fn(...args);
    });
    const action = (fn) => (...args) => { this.keepOpenUntil = Date.now() + 1500; fn(...args); };
    on('dlp:resize', (h) => { this.height = Math.max(100, Math.ceil(h)); this.layout(); });
    on('dlp:close', () => this.hide());
    on('dlp:open', action((id) => downloads.open(id, win)));
    on('dlp:reveal', action((id) => downloads.reveal(id)));
    on('dlp:cancel', action((id) => downloads.cancel(id)));
    on('dlp:pause', action((id) => downloads.pause(id)));
    on('dlp:resume', action((id) => downloads.resume(id)));
    on('dlp:retry', action((id) => downloads.retry(id)));
    on('dlp:remove', action((id) => downloads.remove(id)));
    on('dlp:clear', action(() => downloads.clear()));
    on('dlp:folder', action(() => downloads.openFolder()));

    this.scope.listen(downloads.events, 'changed', () => this.update());
    win.on('resize', () => this.layout());
  }

  toggle(right) {
    if (this.visible) return this.hide();
    if (Date.now() - this.hiddenAt < 250) return; // klik ikon yang baru saja menutup panel
    this.right = right;
    this.visible = true;
    this.win.contentView.addChildView(this.view); // paling atas
    this.layout();
    this.update();
    downloads.markSeen();
    this.view.webContents.focus();
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.hiddenAt = Date.now();
    if (this.win.isDestroyed()) return; // jendelanya baru saja ditutup
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const x = Math.max(8, Math.min(Math.round(this.right) - WIDTH + 6, width - WIDTH - 8));
    const maxHeight = height - TOOLBAR_HEIGHT - 10;
    this.view.setBounds({ x, y: TOOLBAR_HEIGHT + 2, width: WIDTH, height: Math.min(this.height, maxHeight) });
  }

  update() {
    if (this.visible) this.lv.send('dlp:list', downloads.list());
  }
}

module.exports = { DownloadsPanel };
