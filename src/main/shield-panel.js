// Popup perisai: panel kecil di bawah tombol perisai, di atas halaman web.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const path = require('path');
const adblock = require('./adblock');
const autoplay = require('./autoplay');
const thirdPartyCookies = require('./third-party-cookies');

const WIDTH = 320;
const TOOLBAR_HEIGHT = 40;

class ShieldPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs, { openSettings, pickElement }) {
    this.win = win;
    this.scope = windowScope(win);
    this.tabs = tabs;
    this.visible = false;
    this.height = 300;
    this.right = 0;
    this.hiddenAt = 0;
    // Lapisan dibuat saat pertama dipakai dan dilepas setelah lama tersembunyi (lihat lazy-view.js).
    this.lv = lazyView(this.scope, {
      preload: 'panel.js', file: 'shield.html', radius: 12,
      setup: (view) => {
        // Tutup saat pengguna mengklik di luar panel. Kecuali sesaat setelah aksi dari panel
        // (ganti tingkat / saklar situs): reload halaman sempat mencuri fokus dan menutup panel.
        view.webContents.on('blur', () => {
          if (Date.now() < this.keepOpenUntil) setTimeout(() => this.visible && view.webContents.focus(), 0);
          else this.hide();
        });
      },
      onLoad: () => this.update(),
    });
    this.keepOpenUntil = 0;

    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => {
      if (this.lv.is(e.sender)) fn(...args);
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
    // JavaScript mati/nyala di situs ini: simpan, lalu muat ulang halaman supaya berlaku.
    on('panel:setJs', (value) => {
      const tab = this.tabs.active;
      if (!tab) return;
      adblock.setJsOff(tab.url, value === 'off', tab.private ? tab.view.webContents.session : null);
      this.keepOpen();
      tab.view.webContents.reload();
      this.update();
    });
    // Putar otomatis di situs ini (hanya tampil kalau pemblokirnya dinyalakan di Pengaturan).
    on('panel:setAutoplay', (value) => {
      const tab = this.tabs.active;
      if (!tab) return;
      autoplay.setAllowed(tab.url, value === 'on', tab.view.webContents.session);
      this.keepOpen();
      tab.view.webContents.reload();
      this.update();
    });
    // Cookie pihak ketiga di situs ini (untuk login atau komentar tertanam).
    on('panel:setCookies', (value) => {
      const tab = this.tabs.active;
      if (!tab) return;
      thirdPartyCookies.setAllowed(tab.url, value === 'on', tab.view.webContents.session);
      this.keepOpen();
      tab.view.webContents.reload();
      this.update();
    });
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
    on('panel:clearSite', () => { this.hide(); this.tabs.clearSiteData?.(); });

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
    this.lv.release(() => !this.visible);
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
    this.lv.send('panel:state', {
      ...adblock.shieldState(tab?.url, id, tab?.private ? tab.view.webContents.session : null),
      host: (() => { try { return new URL(tab.url).hostname; } catch { return null; } })(),
      stats: adblock.statsFor(id),
      status: adblock.statusOf(),
      cookies: thirdPartyCookies.allowed(tab?.url, tab?.view.webContents.session),
      autoplay: autoplay.enabled() ? autoplay.allowed(tab?.url, tab?.view.webContents.session) : null,
    });
  }
}

module.exports = { ShieldPanel };
