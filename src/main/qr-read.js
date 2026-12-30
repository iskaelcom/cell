// Baca kode QR di halaman: alamatnya ditampilkan dulu, baru dibuka kalau disetujui. Dibaca Vision bawaan macOS di perangkat
// ini, dari tampilan halamannya, jadi jalan juga untuk canvas, SVG, dan latar CSS.
const { clipboard, dialog, Menu } = require('electron');
const { execFile } = require('child_process');
const lookalike = require('./lookalike');
const { t } = require('./i18n');

const available = () => process.platform === 'darwin';

const SCRIPT = `
ObjC.import('Foundation'); ObjC.import('Vision');
function run() {
  const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
  const handler = $.VNImageRequestHandler.alloc.initWithDataOptions(data, $());
  const request = $.VNDetectBarcodesRequest.alloc.init;
  request.symbologies = $(['VNBarcodeSymbologyQR']);
  if (!handler.performRequestsError($([request]), $())) throw new Error('Vision gagal');
  const out = [];
  for (let i = 0; i < request.results.count; i++) {
    const r = request.results.objectAtIndex(i), b = r.boundingBox, text = r.payloadStringValue.js;
    if (text) out.push({ text, x: b.origin.x, y: 1 - b.origin.y - b.size.height, w: b.size.width, h: b.size.height });
  }
  return JSON.stringify(out);
}`;

// png → [{ text, x, y, w, h }], posisinya 0–1 dari lebar dan tinggi gambar.
function read(png) {
  return new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', SCRIPT], { timeout: 20_000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
      if (err) { reject(err); return; }
      try { resolve(JSON.parse(out)); } catch (e) { reject(e); }
    });
    child.stdin.on('error', () => {});
    child.stdin.end(png);
  });
}

const webUrl = (text) => { try { const u = new URL(text.trim()); return /^https?:$/.test(u.protocol) ? u : null; } catch { return null; } };

const qrReadMethods = {
  canReadQr(tab = this.active) { return available() && !!tab && !tab.internal && !tab.view.webContents.isDestroyed(); },

  // point: titik klik kanan di halaman (0–1); kode terdekat dari situ yang dipakai.
  async readQr(tab = this.active, point = null) {
    if (!this.canReadQr(tab) || this.readingQr) return;
    this.readingQr = true;
    try {
      const image = await tab.view.webContents.capturePage();
      const codes = image.isEmpty() ? [] : await read(image.toPNG());
      if (this.win.isDestroyed()) return;
      if (!codes.length) { this.flash(t('Tidak ada kode QR yang terbaca di bagian yang terlihat'), true); return; }
      const far = (c) => Math.hypot(Math.max(c.x - point.x, 0, point.x - c.x - c.w), Math.max(c.y - point.y, 0, point.y - c.y - c.h));
      const texts = [...new Set((point ? [...codes].sort((a, b) => far(a) - far(b)).slice(0, 1) : codes).map((c) => c.text))];
      if (texts.length === 1) { await this.showQrText(tab, texts[0]); return; }
      Menu.buildFromTemplate([
        { label: t('{n} kode QR ditemukan', { n: texts.length }), enabled: false },
        ...texts.map((s) => ({ label: (s.length > 60 ? `${s.slice(0, 59)}…` : s).replace(/&/g, '&&'), click: () => this.showQrText(tab, s) })),
      ]).popup({ window: this.win });
    } catch { this.flash(t('Kode QR tidak bisa dibaca'), true); }
    finally { this.readingQr = false; }
  },

  async showQrText(tab, text) {
    const u = webUrl(text);
    const twin = u && lookalike.inspect(u.hostname);
    const { response } = await dialog.showMessageBox(this.win, {
      type: twin ? 'warning' : 'none', noLink: true,
      buttons: u ? [t('Buka'), t('Salin'), t('Batal')] : [t('Salin'), t('Batal')], defaultId: twin ? 2 : 0, cancelId: u ? 2 : 1,
      message: u ? t('Kode QR ini menuju {host}', { host: u.host }) : t('Isi kode QR'),
      detail: [twin && (twin.like ? t('Hati-hati: alamat ini mirip {site}, tapi bukan.', { site: twin.like }) : t('Hati-hati: alamat ini memakai huruf dari beberapa aksara.')), text.length > 600 ? `${text.slice(0, 600)}…` : text].filter(Boolean).join('\n\n'),
    });
    const action = (u ? ['open', 'copy'] : ['copy'])[response];
    if (this.win.isDestroyed()) return;
    if (action === 'copy') { clipboard.writeText(text); this.flash(t('Tersalin')); }
    if (action === 'open') this.create(u.href, { private: tab.private, opener: tab });
  },
};

module.exports = { qrReadMethods, available, read };
