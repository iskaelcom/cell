// Kirim ke HP lewat QR (opsional, Pengaturan → Tab & Jendela): panel kecil berisi kode QR alamat halaman.
// QR dibuat di perangkat ini (qrcode-generator), tidak ada yang dikirim ke internet.
const { clipboard } = require('electron');
const qrcode = require('qrcode-generator');
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const urlCleaner = require('./url-cleaner');

const WIDTH = 300;
const HEIGHT = 380;

// Matriks QR: daftar baris berisi '1' (hitam) / '0' (putih).
function matrix(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const rows = [];
  for (let r = 0; r < n; r++) { let s = ''; for (let c = 0; c < n; c++) s += qr.isDark(r, c) ? '1' : '0'; rows.push(s); }
  return rows;
}

class QrPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.lv = lazyView(this.scope, {
      preload: 'qr.js', file: 'qr.html', radius: 14,
      setup: (view) => view.webContents.on('blur', () => this.hide()),
      onLoad: () => this.send(),
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('qr:close', () => this.hide());
    on('qr:copy', () => { if (this.url) clipboard.writeText(this.url); });
    win.on('resize', () => this.layout());
  }

  show(url, title) {
    if (!/^https?:/.test(url || '')) return;
    this.url = (urlCleaner.enabled() && urlCleaner.clean(url)) || url; // tanpa parameter pelacak kalau dinyalakan
    this.title = title || '';
    if (!this.visible) { this.visible = true; this.win.contentView.addChildView(this.view); }
    this.layout();
    this.send();
    this.view.webContents.focus();
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
    this.tabs.focusPage?.();
  }

  send() {
    if (!this.visible || !this.url) return;
    let rows;
    try { rows = matrix(this.url); } catch { rows = null; } // alamat terlalu panjang untuk QR
    this.lv.send('qr:state', { url: this.url, title: this.title, rows });
  }

  layout() {
    if (!this.visible) return;
    const { width } = this.win.getContentBounds();
    this.view.setBounds({ x: Math.round((width - WIDTH) / 2), y: this.tabs.toolbarHeight() + 12, width: WIDTH, height: HEIGHT });
  }
}

module.exports = { QrPanel };
