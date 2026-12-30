// Alat di atas isi halaman: bacakan, stabilo, dan pesan kecil. Dipasang ke TabManager (tabs.js).
const { clipboard } = require('electron');
const settings = require('./settings');
const reader = require('./reader');
const highlights = require('./highlights');
const readAloud = require('./read-aloud');
const textLink = require('./text-link');
const readingSpots = require('./reading-spots');
const { t } = require('./i18n');

const PRELOAD_WORLD = 999; // dunia preload/page.js: situs tidak bisa melihat atau mengganggu
// gesture: dianggap klik pengguna. Hanya kalau perlu, karena itu juga membuka blokir putar otomatis (autoplay.js).
const run = (wc, code, gesture = false) => wc.executeJavaScriptInIsolatedWorld(PRELOAD_WORLD, [{ code }], gesture).catch(() => null);

let speaking = null; // webContents yang terakhir membacakan

const pageToolMethods = {
  // Pesan kecil di atas halaman (lebih terlihat daripada pesan di kolom alamat).
  pageToast(wc, text) {
    return run(wc, `(() => {
      const host = document.createElement('div'); const root = host.attachShadow({ mode: 'closed' });
      const s = new CSSStyleSheet(); s.replaceSync('div{position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483647;padding:10px 18px;border-radius:20px;background:rgba(30,30,32,.92);color:#fff;font:500 14px -apple-system,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3);pointer-events:none}');
      root.adoptedStyleSheets = [s]; const d = document.createElement('div'); d.textContent = ${JSON.stringify('⏳ ' + text)}; root.append(d);
      document.documentElement.append(host); setTimeout(() => host.remove(), 6000);
    })()`);
  },

  // ---- Bacakan ----
  // Sedang membacakan di tab ini: berhenti. Ada teks yang diblok: hanya itu yang dibacakan.
  async readAloud(tab = this.active) {
    if (!readAloud.enabled() || !tab || tab.internal) return;
    const wc = tab.view.webContents;
    const now = await run(wc, `(() => { const s = window.__cellSpeak; s?.stop(); return { on: !!s, sel: !!String(getSelection()).trim() }; })()`);
    if (!now || (now.on && !now.sel)) return;
    if (speaking && speaking !== wc && !speaking.isDestroyed()) run(speaking, 'window.__cellSpeak?.stop()');
    let code;
    if (now.sel) code = readAloud.script('selection');
    else if (tab.reader) { code = readAloud.script('reader'); await wc.insertCSS('::highlight(cell-speak) { background-color: #ffd54a; color: #1d1d1f; }').catch(() => {}); }
    else {
      const a = await reader.extract(wc);
      if (!a) { this.flash(t('Tidak ada artikel di halaman ini. Blok teksnya dulu.'), true); return; }
      code = readAloud.script('page', { list: [a.title, ...readAloud.paragraphs(a.content)], lang: a.lang });
    }
    speaking = wc;
    if (await run(wc, code, true) !== 'ok') this.flash(t('Tidak ada teks untuk dibacakan'), true);
  },

  stopReading(tab) {
    if (speaking && speaking === tab.view.webContents && !speaking.isDestroyed()) run(speaking, 'window.__cellSpeak?.stop()');
  },

  // ---- Stabilo ----
  canHighlight(tab) {
    return highlights.enabled() && !!tab && !tab.internal && !tab.private && !!highlights.keyOf(tab.url);
  },

  // Tampilkan tanda milik halaman ini. Halaman tanpa tanda tidak disentuh sama sekali.
  async showHighlights(tab, force = false) {
    if (tab.internal || tab.private || tab.view.webContents.isDestroyed()) return;
    const items = highlights.itemsFor(tab.url);
    if (!items.length && !force) return;
    const wc = tab.view.webContents;
    await run(wc, highlights.SCRIPT);
    // Gaya dipasang sekali per dokumen.
    if (await run(wc, '!window.__cellMark.styled && (window.__cellMark.styled = true)')) await wc.insertCSS(highlights.CSS_TEXT).catch(() => {});
    await run(wc, `window.__cellMark.apply(${JSON.stringify(items)})`);
  },

  async highlightSelection(tab, color) {
    if (!this.canHighlight(tab)) return;
    const wc = tab.view.webContents;
    const url = tab.url;
    await run(wc, highlights.SCRIPT);
    const mark = await run(wc, 'window.__cellMark.capture()');
    if (!mark) { this.flash(t('Teks ini tidak bisa distabilo'), true); return; }
    highlights.add(url, tab.title, mark, color);
  },

  // Salin tautan yang langsung menuju teks yang diblok.
  async copyTextLink(tab = this.active) {
    if (!tab || tab.internal) return;
    const url = tab.reader?.url || tab.url;
    if (!/^https?:/.test(url || '')) return;
    const parts = await run(tab.view.webContents, textLink.SCRIPT);
    if (!parts) { this.flash(t('Blok teksnya dulu'), true); return; }
    clipboard.writeText(textLink.build(url, parts));
    this.flash(t('Tautan ke teks ini tersalin'));
  },

  // Id stabilo di titik (x, y) halaman, untuk menu klik kanan.
  async highlightAt(tab, x, y) {
    if (!this.canHighlight(tab) || !highlights.itemsFor(tab.url).length) return null;
    const wc = tab.view.webContents;
    const z = wc.getZoomFactor() || 1;
    return Promise.race([run(wc, `window.__cellMark?.at(${x / z}, ${y / z}) || null`), new Promise((r) => setTimeout(() => r(null), 300))]);
  },

  // Lanjut dari posisi terakhir. Halaman yang punya catatan posisi: begitu isinya siap; selain itu: setelah terbukti artikel.
  resumeReading(tab, article = false) {
    if (!readingSpots.enabled() || tab.internal || tab.private || tab.reader || !/^https?:/.test(tab.url || '')) return;
    const spot = readingSpots.get(tab.url);
    if (!spot && !article) return;
    run(tab.view.webContents, readingSpots.script(tab.url.includes('#') ? null : spot, { resumed: t('Dilanjutkan dari posisi terakhir'), top: t('Dari awal') }));
  },

  // Pesan dari halaman lewat preload.
  pageTool(what, value, tab, url) {
    if (String(what).startsWith('pw:')) { this.loginMessage(tab, what, value, url); return; }
    if (what === 'draft' || what === 'draftSent') { this.draftMessage(tab, what, value, url); return; }
    if (what === 'spot' && !tab.private && url) readingSpots.set(url, value);
    if (what === 'speakRate' && readAloud.RATES.includes(value)) settings.set('readAloudRate', value);
  },
};

module.exports = { pageToolMethods, run };
