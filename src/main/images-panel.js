// Unduh semua gambar di halaman: panel berisi gambar yang ditemukan, pilih, lalu simpan ke satu folder.
// Gambar diambil lewat session tab asalnya (login & mode privat tetap berlaku), bukan session Cell.
const { nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const downloads = require('./downloads');
const { t } = require('./i18n');

const MAX = 300;
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif', 'image/bmp': '.bmp', 'image/x-icon': '.ico', 'image/vnd.microsoft.icon': '.ico' };

// Alamat gambar terbesar dari tiap <img>, <picture>, latar CSS, dan poster video. blob: diubah jadi data: karena hanya ada di halamannya.
const COLLECT = `(async () => {
  const found = new Map();
  const add = (url, w, h) => { try { url = new URL(url, document.baseURI).href; } catch { return; } if (!/^(https?|data:image|blob)/.test(url)) return; const o = found.get(url); if (!o || o.w * o.h < w * h) found.set(url, { url, w: Math.round(w) || 0, h: Math.round(h) || 0 }); };
  const best = (set) => { let top = null; for (const m of String(set || '').matchAll(/(\\S+)\\s+([\\d.]+)[wx](?:,|$)/g)) if (!top || +m[2] > top.n) top = { url: m[1], n: +m[2], wide: m[0].trim().replace(/,$/, '').endsWith('w') }; return top; };
  const walk = (root) => {
    for (const e of root.querySelectorAll('*')) {
      if (e.tagName === 'IMG') {
        const w = Math.max(e.naturalWidth, e.width), h = Math.max(e.naturalHeight, e.height);
        const big = best(e.srcset);
        // Ukuran yang dilaporkan halaman adalah ukuran tampilnya; lebar aslinya tertulis di srcset.
        if (big) add(big.url, big.wide ? big.n : w * big.n, big.wide ? (w ? big.n * h / w : big.n) : h * big.n); else if (e.currentSrc || e.src) add(e.currentSrc || e.src, w, h); else if (e.dataset.src) add(e.dataset.src, w, h);
      } else if (e.tagName === 'VIDEO' && e.poster) add(e.poster, e.videoWidth || e.clientWidth, e.videoHeight || e.clientHeight);
      const bg = getComputedStyle(e).backgroundImage;
      if (bg && bg !== 'none') for (const m of bg.matchAll(/url\\("((?:[^"\\\\]|\\\\.)+)"\\)/g)) add(m[1], e.clientWidth, e.clientHeight);
      if (e.shadowRoot) walk(e.shadowRoot);
    }
  };
  walk(document);
  const list = [...found.values()].slice(0, ${MAX});
  for (const x of list) if (x.url.startsWith('blob:')) {
    try { const b = await (await fetch(x.url)).blob(); if (b.size < 2e7) x.url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); } catch {}
  }
  return list.filter((x) => !x.url.startsWith('blob:'));
})()`;

function fileName(url, type, i) {
  let base = '';
  if (!url.startsWith('data:')) { try { base = decodeURIComponent(new URL(url).pathname.split('/').pop()); } catch { /* alamat aneh */ } }
  base = base.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^\.+/, '').slice(-90);
  const ext = EXT[type] || path.extname(base) || '.jpg';
  const name = path.parse(base).name || `${t('gambar')}-${i + 1}`;
  return name + ext;
}

class ImagesPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.lv = lazyView(this.scope, { preload: 'images.js', file: 'images.html', radius: 14, setup: (view) => view.webContents.on('blur', () => { if (!this.saving) this.hide(); }), onLoad: () => this.send() });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('img:close', () => { this.hide(); this.tabs.focusPage(); });
    on('img:thumb', (i) => this.thumb(this.turn, Number(i)));
    on('img:save', (list) => this.save(Array.isArray(list) ? list.map(Number) : []));
    win.on('resize', () => this.layout());
    this.scope.onClose(() => { this.visible = false; });
  }

  async show(tab = this.tabs.active) {
    if (this.tabs.locked || (this.tabs.privateLocked && tab?.private) || !tab || tab.internal || !/^(https?|file):/.test(tab.url || '')) { this.tabs.flash(t('Buka sebuah situs dulu'), true); return; }
    if (this.saving) return;
    const wc = tab.view.webContents;
    const turn = (this.turn = (this.turn || 0) + 1);
    this.images = null;
    this.source = { wc, ses: wc.session, page: wc.getURL(), title: tab.title, private: tab.private };
    if (!this.visible) { this.visible = true; this.win.contentView.addChildView(this.view); }
    this.layout();
    this.view.webContents.focus();
    this.send();
    const all = new Map();
    const lists = await Promise.all(wc.mainFrame.framesInSubtree.map((f) => Promise.race([f.executeJavaScript(COLLECT).catch(() => []), new Promise((r) => setTimeout(r, 5000, []))])));
    for (const x of lists.flat()) if (typeof x?.url === 'string' && !all.has(x.url)) all.set(x.url, { url: x.url, w: Number(x.w) || 0, h: Number(x.h) || 0 });
    if (turn !== this.turn || !this.visible) return;
    this.images = [...all.values()].slice(0, MAX);
    this.send();
  }

  send() {
    this.lv.send('img:state', this.images && { turn: this.turn, images: this.images.map(({ url, w, h }, i) => ({ i, w, h, name: fileName(url, null, i) })) });
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.turn++;
    this.images = this.source = null;
    this.lv.send('img:state', null);
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const top = this.tabs.toolbarHeight() + 12;
    const w = Math.min(820, width - 32);
    this.view.setBounds({ x: Math.round((width - w) / 2), y: top, width: w, height: Math.max(200, Math.min(620, height - top - 16)) });
  }

  async load({ url }, source = this.source) {
    // Gambar yang tertanam di halamannya sendiri: tidak perlu jaringan.
    if (url.startsWith('data:')) {
      const comma = url.indexOf(',');
      const head = url.slice(5, comma).toLowerCase();
      const body = decodeURIComponent(url.slice(comma + 1));
      return { type: head.split(';')[0], data: head.endsWith(';base64') ? Buffer.from(body, 'base64') : Buffer.from(body) };
    }
    if (/^file:/.test(url)) throw new Error('file');
    const r = await source.ses.fetch(url, { credentials: 'include', cache: 'force-cache', headers: { Referer: source.page }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!type.startsWith('image/')) throw new Error(type || '?');
    return { type, data: Buffer.from(await r.arrayBuffer()) };
  }

  // Gambar kecil untuk panel, diminta saat barisnya terlihat.
  async thumb(turn, i) {
    const x = this.images?.[i];
    if (!x) return;
    let src = null;
    let bad = false;
    try {
      const { type, data } = await this.load(x);
      const img = /png|jpeg/.test(type) ? nativeImage.createFromBuffer(data) : null;
      if (img && !img.isEmpty()) { x.w = img.getSize().width; x.h = img.getSize().height; src = (x.w > 320 ? img.resize({ width: 320 }) : img).toDataURL(); }
      else if (data.length < 3e6) src = `data:${type};base64,${data.toString('base64')}`;
    } catch { bad = true; }
    if (turn === this.turn && this.visible) this.lv.send('img:thumb', { i, src, bad, w: x.w, h: x.h });
  }

  async save(list) {
    const { images, source } = this;
    const chosen = [...new Set(list)].map((i) => images?.[i] && { x: images[i], i }).filter(Boolean);
    if (!chosen.length || this.saving) return;
    this.saving = true;
    let done = 0;
    let dir = downloads.dirFor('x.jpg');
    const files = [];
    let size = 0;
    try {
      if (chosen.length > 1) {
        const name = String(source.title || '').replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^\.+/, '').slice(0, 80).trim() || t('Gambar');
        dir = downloads.freeName(dir, name);
        fs.mkdirSync(dir, { recursive: true });
      }
      const queue = [...chosen];
      await Promise.all(Array.from({ length: 5 }, async () => {
        for (let c = queue.shift(); c; c = queue.shift()) {
          try {
            const { type, data } = await this.load(c.x, source);
            const file = downloads.freeName(dir, fileName(c.x.url, type, c.i));
            fs.writeFileSync(file, data, { flag: 'wx' });
            files.push(file);
            size += data.length;
          } catch { /* dihitung sebagai gagal */ }
          this.lv.send('img:progress', { done: ++done, total: chosen.length });
        }
      }));
      if (files.length) downloads.addSaved({ path: chosen.length > 1 ? dir : files[0], url: source.page, mime: 'image/*', size, ephemeral: source.private, title: t('{n} gambar disimpan', { n: files.length }) });
      else if (chosen.length > 1) fs.rmdirSync(dir);
      const failed = chosen.length - files.length;
      this.tabs.flash(failed ? t('{n} gambar disimpan, {m} gagal', { n: files.length, m: failed }) : t('{n} gambar disimpan', { n: files.length }), failed > 0);
    } catch (e) { this.tabs.flash(t('Gagal menyimpan: {error}', { error: e.message }), true); }
    finally { this.saving = false; this.hide(); }
  }
}

module.exports = { ImagesPanel };
