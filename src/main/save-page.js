// Simpan halaman untuk offline: satu file .html berisi halaman seperti yang sedang tampil, lengkap dengan gambarnya.
const { app, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const downloads = require('./downloads');
const adblock = require('./adblock');
const poles = require('./poles');
const mhtml = require('./mhtml');
const { withFullPage } = require('./screenshot');
const { run } = require('./page-tools');
const linkStatus = require('./link-status');
const { t } = require('./i18n');

const canSave = (tab) => !!tab && !tab.internal && !tab.limitBlocked && !tab.view.webContents.isDestroyed()
  && (/^(https?|file):/.test(tab.view.webContents.getURL()) || !!tab.reader);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Gambar yang baru terlihat setelah halamannya diperpanjang: tunggu sampai termuat, paling lama 6 detik,
// atau sampai 1 detik tidak ada kemajuan (gambar yang memang tidak pernah dimuat).
const PENDING = '[...document.images].filter((i) => !i.complete).length';
async function imagesReady(wc) {
  let last = -1;
  let still = 0;
  for (let i = 0; i < 24; i++) {
    const n = await run(wc, PENDING);
    if (!n) return;
    still = n === last ? still + 1 : 0;
    if (still >= 4) return;
    last = n;
    await wait(250);
  }
}

// Yang tidak ikut di MHTML: gaya di dalam shadow DOM. Kelas & id dipakai mencari aturan pemblokir iklan yang berlaku.
const PREPARE = `(() => {
  const shadow = [], classes = new Set(), ids = new Set(), hrefs = new Set();
  const cssOf = (s) => { try { return [...s.cssRules].map((r) => r.cssText).join('\\n'); } catch { return ''; } };
  const walk = (root) => {
    for (const e of root.querySelectorAll('*')) {
      if (e.id) ids.add(e.id);
      for (const c of e.classList) classes.add(c);
      if (e.tagName === 'A' && e.href && hrefs.size < 3000) hrefs.add(String(e.href));
      const r = e.shadowRoot;
      if (!r) continue;
      e.setAttribute('data-cell-shadow', shadow.length);
      shadow.push([...r.styleSheets, ...r.adoptedStyleSheets].map(cssOf).join('\\n'));
      walk(r);
    }
  };
  walk(document);
  // Alat Cell sendiri (tombol PiP, pesan): elemen kosong dengan shadow DOM tertutup di luar <body>.
  for (const e of document.documentElement.children) if (e.tagName === 'DIV' && !e.childNodes.length && !e.shadowRoot) e.setAttribute('data-cell-own', '');
  return { shadow, classes: [...classes], ids: [...ids], hrefs: [...hrefs] };
})()`;
const CLEANUP = `(() => {
  const walk = (root) => { for (const e of root.querySelectorAll('[data-cell-shadow],[data-cell-own]')) { const r = e.shadowRoot; e.removeAttribute('data-cell-shadow'); e.removeAttribute('data-cell-own'); if (r) walk(r); } };
  walk(document);
})()`;

async function capture(tab) {
  const wc = tab.view.webContents;
  const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'cell-simpan-'));
  const file = path.join(dir, 'halaman.mhtml');
  try {
    const store = async () => {
      await imagesReady(wc);
      const info = await run(wc, PREPARE) || { shadow: [], classes: [], ids: [], hrefs: [] };
      try { await wc.savePage(file, 'MHTML'); } finally { await run(wc, CLEANUP); }
      return info;
    };
    // DevTools sedang terbuka: halamannya tidak bisa diperpanjang, simpan seperti apa adanya.
    let info;
    try { info = await withFullPage(wc, store); } catch { info = await store(); }
    const css = [
      '[data-cell-own]{display:none!important}',
      await adblock.hiddenCss(tab.url, info, wc.session),
      (poles.enabled() && poles.cssFor(poles.siteOf(tab.url))) || '',
    ].filter(Boolean).join('\n');
    return mhtml.toHtml(fs.readFileSync(file, 'latin1'), { url: tab.url, shadow: info.shadow, css });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const savePageMethods = {
  canSavePage: canSave,

  async savePage(tab = this.active) {
    if (!canSave(tab)) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    if (tab.savingPage) return;
    const wc = tab.view.webContents;
    await run(wc, linkStatus.HIDE);
    // PDF, gambar, video: filenya sendiri yang disimpan.
    const type = await run(wc, 'document.contentType');
    if (type && !/html|xml/.test(type)) { wc.downloadURL(wc.getURL()); return; }
    const name = `${(tab.title || t('Halaman')).replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^\.+/, '').slice(0, 100).trim() || t('Halaman')}.html`;
    let target = downloads.freeName(downloads.downloadDir(), name);
    if (settings.get('askWhereToSave')) {
      const { canceled, filePath } = await dialog.showSaveDialog(this.win, { title: t('Simpan'), defaultPath: target, filters: [{ name: 'HTML', extensions: ['html'] }] });
      if (canceled || !filePath) return;
      target = filePath;
    }
    tab.savingPage = true;
    this.flash(t('Menyimpan halaman…'));
    try {
      const html = await capture(tab);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, html);
      downloads.addSaved({ path: target, url: tab.url, mime: 'text/html', ephemeral: tab.private, title: t('Halaman disimpan') });
      this.flash(t('Halaman tersimpan untuk offline'));
      return target;
    } catch (e) {
      console.error('[simpan halaman]', e.message);
      this.flash(t('Gagal menyimpan: {error}', { error: e.message }), true);
    } finally {
      tab.savingPage = false;
      if (tab.phone && !wc.isDestroyed()) this.applyPhone(tab);
    }
  },
};

module.exports = { savePageMethods };
