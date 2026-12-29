// Alat untuk mengambil sesuatu dari halaman: teks di area, warna, tabel; dan Tempel & Buka. Dipasang ke TabManager (tabs.js).
const { app, clipboard, dialog, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const areaShot = require('./area-shot');
const colorPick = require('./color-pick');
const tableCsv = require('./table-csv');
const ocr = require('./ocr');
const { run } = require('./page-tools');
const { t } = require('./i18n');

const usable = (tab) => !!tab && !tab.internal && !tab.view.webContents.isDestroyed() && /^(https?|data|file):/.test(tab.view.webContents.getURL());

const grabMethods = {
  // Seret area di halaman, tulisannya disalin (juga tulisan di dalam gambar atau video).
  async copyAreaText(tab = this.active) {
    if (!ocr.available()) return;
    if (!usable(tab)) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    const wc = tab.view.webContents;
    const rect = await areaShot.pick(tab, run, t('Seret area yang tulisannya mau disalin · Esc untuk batal'));
    if (!rect || wc.isDestroyed()) return;
    try {
      const png = (await wc.capturePage(rect)).toPNG();
      this.flash(t('Membaca tulisan…'));
      const text = await ocr.read(png);
      if (text) await clipboard.writeText(text);
      if (!this.win.isDestroyed()) this.flash(text ? t('Teks tersalin') : t('Tidak ada tulisan di area itu'), !text);
    } catch (e) {
      console.error('[ocr]', e.message);
      if (!this.win.isDestroyed()) this.flash(t('Tulisannya tidak bisa dibaca'), true);
    }
  },

  async pickColor(tab = this.active) {
    if (!usable(tab)) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    const color = await colorPick.pick(tab, run);
    if (!color || this.win.isDestroyed()) return;
    await clipboard.writeText(color);
    this.flash(t('Warna {color} tersalin', { color }));
  },

  // Ada tabel di titik (x, y)? Untuk menu klik kanan.
  tableAt(tab, x, y) {
    if (!usable(tab)) return false;
    const wc = tab.view.webContents;
    const z = wc.getZoomFactor() || 1;
    return Promise.race([run(wc, tableCsv.find(x / z, y / z)), new Promise((r) => setTimeout(() => r(false), 300))]);
  },

  async saveTable(tab) {
    const data = await run(tab.view.webContents, tableCsv.EXTRACT);
    if (this.win.isDestroyed()) return;
    if (!data?.rows.length) { this.flash(t('Tabelnya sudah tidak ada'), true); return; }
    const name = (data.name || t('Tabel')).replace(/[\\/:*?"<>|\r\n]+/g, '-').slice(0, 80).trim();
    const { canceled, filePath } = await dialog.showSaveDialog(this.win, {
      title: t('Simpan tabel'), defaultPath: path.join(settings.get('downloadDir') || app.getPath('downloads'), `${name}.csv`), filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return;
    try { fs.writeFileSync(filePath, tableCsv.toCsv(data.rows)); } catch (e) { this.flash(t('Gagal menyimpan: {error}', { error: e.message }), true); return; }
    this.flash(t('Tabel tersimpan: {n} baris', { n: data.rows.length }));
  },

  // ---- Tempel & Buka ----
  // Isi clipboard dibuka (alamat) atau dicari (teks lain), seperti mengetiknya di kolom alamat.
  async pasteAndGo(text) {
    text = this.pasteText(text ?? await clipboard.readText());
    if (this.win.isDestroyed()) return;
    if (!text) { this.flash(t('Tidak ada teks di clipboard'), true); return; }
    this.suggest?.hide();
    if (!this.active) this.create();
    this.navigate(text);
  },

  // Alamat yang terpotong baris disambung lagi; beberapa alamat: yang pertama; teks lain jadi satu baris.
  pasteText(raw) {
    const lines = String(raw || '').trim().split(/\s*[\r\n]+\s*/);
    const isUrl = /^https?:\/\/\S+$/i;
    if (isUrl.test(lines[0]) && lines.slice(1).some((l) => /^https?:/i.test(l))) return lines[0];
    return (isUrl.test(lines.join('')) ? lines.join('') : lines.join(' ')).slice(0, 4000);
  },

  // Klik kanan di kolom alamat.
  async addressMenu(p) {
    const text = this.pasteText(await clipboard.readText().catch(() => ''));
    if (this.win.isDestroyed()) return;
    const isSearch = !!text && (settings.toUrl(text) || '').startsWith(settings.searchUrl(''));
    Menu.buildFromTemplate([
      { role: 'cut', label: t('Potong'), enabled: p.editFlags.canCut },
      { role: 'copy', label: t('Salin'), enabled: p.editFlags.canCopy },
      { role: 'paste', label: t('Tempel'), enabled: p.editFlags.canPaste },
      { label: t(isSearch ? 'Tempel & Cari' : 'Tempel & Buka'), enabled: !!text, click: () => this.pasteAndGo(text) },
      { type: 'separator' },
      { role: 'selectAll', label: t('Pilih Semua') },
    ]).popup({ window: this.win });
  },
};

module.exports = { grabMethods };
