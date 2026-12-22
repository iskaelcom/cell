// Popup perisai: panel kecil di bawah tombol perisai, di atas halaman web.
const { WebContentsView } = require('electron');
const { windowScope } = require('./window-scope');
const path = require('path');
const adblock = require('./adblock');

const WIDTH = 320;
const TOOLBAR_HEIGHT = 40;

class ShieldPanel {
  constructor(win, tabs, { openSettings, pickElement }) {
    this.win = win;
    this.scope = windowScope(win);
    this.tabs = tabs;
    this.visible = false;
    this.height = 300;
    this.right = 0;
    this.hiddenAt = 0;
    this.view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, '../preload/panel.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    this.view.setBackgroundColor('#00000000');
    this.view.setBorderRadius?.(12);
    this.scope.own(this.view);
    this.view.webContents.loadFile(path.join(__dirname, '../renderer/shield.html'));
    // Tutup saat pengguna mengklik di luar panel. Kecuali sesaat setelah aksi dari panel
    // (ganti tingkat / saklar situs): reload halaman sempat mencuri fokus dan menutup panel.
    this.keepOpenUntil = 0;
    this.view.webContents.on('blur', () => {
      if (Date.now() < this.keepOpenUntil) setTimeout(() => this.visible && this.view.webContents.focus(), 0);
      else this.hide();
    });

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (e.sender === this.view.webContents) fn(...args);
    });
    on('panel:resize', (h) => { this.height = Math.max(120, Math.ceil(h)); this.layout(); });
    on('panel:close', () => this.hide());
    const afterChange = async (promise) => {
      this.keepOpen();
      await promise;
      this.keepOpen();
      const tab = this.tabs.active;
      if (tab) tab.view.webContents.reload();
      this.tabs.emit();
      this.update();
    };
    on('panel:toggleSite', () => {
      const tab = this.tabs.active;
      if (tab) afterChange(adblock.toggleSite(tab.url, tab.private ? tab.view.webContents.session : null));
    });
    // Tingkat khusus untuk situs ini (null = ikuti global).
    on('panel:setSiteLevel', (level) => {
      const tab = this.tabs.active;
      if (!tab || (level !== null && !['soft', 'medium', 'hard'].includes(level))) return;
      afterChange(adblock.setSiteLevel(tab.url, level, tab.private ? tab.view.webContents.session : null));
    });
    on('panel:setLevel', async (level) => {
      if (!['soft', 'medium', 'hard'].includes(level)) return;
      afterChange(adblock.setLevel(level));
    });
    on('panel:pick', () => { this.hide(); pickElement(); });
    on('panel:settings', () => { this.hide(); openSettings(); });

    win.on('resize', () => this.layout());
  }

  keepOpen() {
    this.keepOpenUntil = Date.now() + 2000;
  }

  // Dipanggil dari toolbar; `right` = posisi tepi kanan tombol perisai.
  toggle(right) {
    if (this.visible) return this.hide();
    if (Date.now() - this.hiddenAt < 250) return; // klik perisai yang baru saja menutup panel
    this.right = right;
    this.visible = true;
    this.win.contentView.addChildView(this.view); // paling atas
    this.layout();
    this.update();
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
    const maxHeight = height - TOOLBAR_HEIGHT - 10; // jangan melebihi jendela
    this.view.setBounds({ x, y: TOOLBAR_HEIGHT + 2, width: WIDTH, height: Math.min(this.height, maxHeight) });
  }

  update() {
    if (!this.visible) return;
    const tab = this.tabs.active;
    const id = tab?.view.webContents.id;
    this.view.webContents.send('panel:state', {
      ...adblock.shieldState(tab?.url, id, tab?.private ? tab.view.webContents.session : null),
      host: (() => { try { return new URL(tab.url).hostname; } catch { return null; } })(),
      stats: adblock.statsFor(id),
      status: adblock.statusOf(),
    });
  }
}

module.exports = { ShieldPanel };
