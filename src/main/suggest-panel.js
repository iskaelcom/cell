// Dropdown saran di bawah address bar (dari riwayat + baris pencarian).
// Fokus tetap di address bar; panel ini hanya menampilkan dan menerima klik.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const path = require('path');
const settings = require('./settings');
const history = require('./history');
const bookmarks = require('./bookmarks');
const { t } = require('./i18n');

const TOOLBAR_HEIGHT = 40;
const MIN_WIDTH = 420;

const looksLikeUrl = (text) => {
  const url = settings.toUrl(text);
  return !!url && !url.startsWith(settings.searchUrl(''));
};

class SuggestPanel {
  get view() { return this.lv.view; }

  // context(): { private, sandbox } tab aktif — tab privat hanya melihat riwayat privatnya sendiri.
  constructor(win, { navigate, context }) {
    this.win = win;
    this.scope = windowScope(win);
    this.navigate = navigate;
    this.context = context || (() => ({}));
    this.visible = false;
    this.items = [];
    this.selected = 0;
    this.anchor = { left: 0, width: MIN_WIDTH };
    this.height = 0;
    this.hideTimer = null;
    // Lapisan dibuat saat pertama dipakai dan dilepas setelah lama tersembunyi (lihat lazy-view.js).
    this.lv = lazyView(this.scope, {
      preload: 'suggest.js', file: 'suggest.html', radius: 12,
      // Panel saran tidak pernah butuh fokus: kembalikan ke kolom alamat supaya ketikan tidak terlempar ke sini.
      setup: (view) => view.webContents.on('focus', () => { if (!this.win.isDestroyed()) this.win.webContents.focus(); }),
      onLoad: () => this.send(),
    });

    const on = (channel, fn, sender) => this.scope.ipc(channel, (e, ...args) => {
      if (sender === 'panel' ? this.lv.is(e.sender) : e.sender === this.win.webContents) fn(...args);
    });
    // Dari toolbar
    on('ui:suggest', (text, deleting, anchor) => this.query(String(text), !!deleting, anchor));
    on('ui:suggestMove', (step) => this.move(step));
    on('ui:suggestHide', (delayed) => this.hide(!!delayed));
    // Dari panel
    on('sg:resize', (h) => { this.height = Math.ceil(h); this.layout(); }, 'panel');
    on('sg:pick', (i) => this.pick(i), 'panel');
    on('sg:hover', (i) => { this.selected = i; this.send(); }, 'panel');

    win.on('resize', () => this.hide());
  }

  query(text, deleting, anchor) {
    if (anchor) this.anchor = anchor;
    const typed = text.trim();
    this.lastTyped = typed;
    if (!typed) { this.hide(); return; }

    // Pelengkap otomatis (tidak saat menghapus, supaya Backspace tidak "melawan").
    const ctx = this.context();
    // Ada spasi (juga di akhir: "google ") berarti sedang mengetik kata pencarian, bukan alamat.
    const words = /\s/.test(text.trimStart());
    const completion = deleting || words ? null : history.complete(typed, ctx);
    if (completion) this.win.webContents.send('suggest:inline', { typed: text, completion });

    const engine = settings.SEARCH_ENGINES[settings.get('searchEngine')]?.label || 'search engine';
    const items = [];
    const target = completion || typed;
    const matches = history.suggest(typed, 6, ctx);
    if (looksLikeUrl(target)) {
      items.push({ kind: 'url', title: target, url: settings.toUrl(target), fill: target });
    } else if (matches[0]?.prefix && !words) {
      // Ketikan cocok dengan nama situs di riwayat: situs itu jadi pilihan utama (Enter membukanya).
      const h = matches[0];
      items.push({ kind: 'history', title: h.title || h.url, url: h.url, favicon: h.favicon, fill: h.url, top: true });
    } else {
      items.push({ kind: 'search', title: typed, sub: t('Cari di {engine}', { engine }), url: settings.searchUrl(typed), fill: typed });
    }

    for (const b of bookmarks.search(typed).slice(0, 3)) {
      if (items.some((i) => i.url === b.url)) continue;
      items.push({ kind: 'bookmark', title: b.title || b.url, url: b.url, favicon: b.favicon, fill: b.url });
    }
    for (const h of matches) {
      if (items.some((i) => i.url === h.url)) continue;
      items.push({ kind: 'history', title: h.title || h.url, url: h.url, favicon: h.favicon, fill: h.url });
    }
    if (items[0].kind !== 'search' && /[a-z]/i.test(typed)) {
      items.push({ kind: 'search', title: typed, sub: t('Cari di {engine}', { engine }), url: settings.searchUrl(typed), fill: typed });
    }

    this.items = items.slice(0, 8);
    this.selected = 0;
    this.show();
  }

  move(step) {
    if (!this.visible || !this.items.length) return;
    this.selected = (this.selected + step + this.items.length) % this.items.length;
    this.win.webContents.send('suggest:fill', this.items[this.selected].fill);
    this.send();
  }

  // Dipanggil saat Enter di address bar. Mengembalikan URL saran terpilih kalau teks di
  // address bar memang berasal dari saran itu; kalau tidak, null (pakai teks apa adanya).
  resolve(text) {
    const item = this.visible ? this.items[this.selected] : null;
    this.hide();
    if (!item) return null;
    const t = String(text).trim();
    if (t === String(item.fill).trim()) return item.url;
    // Pilihan utama dari riwayat dipakai juga saat teks masih berupa ketikan (belum diisi saran).
    if (item.top && t === this.lastTyped) return item.url;
    return null;
  }

  pick(i) {
    const item = this.items[i];
    this.hide();
    if (item) this.navigate(item.url);
  }

  show() {
    clearTimeout(this.hideTimer);
    if (!this.visible) {
      this.visible = true;
      this.win.contentView.addChildView(this.view); // paling atas
    }
    this.send();
    this.layout();
  }

  // delayed: dari blur address bar; beri waktu agar klik di panel sempat diterima.
  hide(delayed = false) {
    clearTimeout(this.hideTimer);
    if (delayed) { this.hideTimer = setTimeout(() => this.hide(), 200); return; }
    if (!this.visible) return;
    this.visible = false;
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  send() {
    this.lv.send('sg:items', { items: this.items, selected: this.selected });
  }

  layout() {
    if (!this.visible) return;
    const { width } = this.win.getContentBounds();
    const w = Math.min(Math.max(this.anchor.width, MIN_WIDTH), width - 16);
    const x = Math.max(8, Math.min(Math.round(this.anchor.left), width - w - 8));
    this.view.setBounds({ x, y: TOOLBAR_HEIGHT - 2, width: Math.round(w), height: Math.max(this.height, 10) });
  }
}

module.exports = { SuggestPanel };
