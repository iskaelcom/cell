// Popup riwayat download: muncul di bawah ikon download di toolbar.
const { WebContentsView } = require('electron');
const { windowScope } = require('./window-scope');
const path = require('path');
const downloads = require('./downloads');

const WIDTH = 360;
const TOOLBAR_HEIGHT = 40;

class DownloadsPanel {
  constructor(win) {
    this.win = win;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 160;
    this.right = 0;
    this.hiddenAt = 0;
    this.keepOpenUntil = 0;
    this.view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, '../preload/downloads.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    this.view.setBackgroundColor('#00000000');
    this.view.setBorderRadius?.(12);
    this.scope.own(this.view);
    this.view.webContents.loadFile(path.join(__dirname, '../renderer/downloads.html'));
    // Tutup saat klik di luar, kecuali sesaat setelah aksi di panel (membuka file/Finder mencuri fokus).
    this.view.webContents.on('blur', () => {
      if (Date.now() < this.keepOpenUntil) return;
      this.hide();
    });

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (e.sender === this.view.webContents) fn(...args);
    });
    const action = (fn) => (...args) => { this.keepOpenUntil = Date.now() + 1500; fn(...args); };
    on('dlp:resize', (h) => { this.height = Math.max(100, Math.ceil(h)); this.layout(); });
    on('dlp:close', () => this.hide());
    on('dlp:open', action((id) => downloads.open(id)));
    on('dlp:reveal', action((id) => downloads.reveal(id)));
    on('dlp:cancel', action((id) => downloads.cancel(id)));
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
    this.win.contentView.removeChildView(this.view);
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const x = Math.max(8, Math.min(Math.round(this.right) - WIDTH + 6, width - WIDTH - 8));
    const maxHeight = height - TOOLBAR_HEIGHT - 10;
    this.view.setBounds({ x, y: TOOLBAR_HEIGHT + 2, width: WIDTH, height: Math.min(this.height, maxHeight) });
  }

  update() {
    if (this.visible) this.view.webContents.send('dlp:list', downloads.list());
  }
}

module.exports = { DownloadsPanel };
