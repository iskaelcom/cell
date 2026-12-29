// Intip tautan (opsional, Pengaturan → Tab & Jendela): ⇧+klik tautan membuka halamannya di jendela mengambang
// di atas halaman sekarang. Esc / klik di luar / × untuk menutup, "Buka di tab" untuk memindahkannya ke tab biasa.
// Halaman intip memakai session tab asalnya (tab privat tetap privat).
const { WebContentsView } = require('electron');
const autoplay = require('./autoplay');
const popups = require('./popups');
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const sandboxes = require('./sandboxes');
const { t } = require('./i18n');

const SAFE_PREFS = { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: true };
const BAR = 44; // bilah atas jendela intip (judul + tombol)

class Peek {
  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.page = null; // WebContentsView halaman intip
    this.source = null; // tab asal
    // Lapisan belakang: gelap tembus pandang + bilah judul. Klik di luar jendela intip = tutup.
    this.lv = lazyView(this.scope, { preload: 'peek.js', file: 'peek.html', onLoad: () => this.send() });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('pk:close', () => this.close());
    on('pk:openTab', () => this.openInTab());
    win.on('resize', () => this.layout());
    this.scope.onClose(() => this.destroyPage());
  }

  get open() { return !!this.page; }

  show(url, source) {
    this.close();
    const limit = require('./site-limits').state(url);
    if (limit) { this.tabs.flash(t('Waktu untuk {site} habis', { site: limit.rule.site }), true); return; }
    this.source = source;
    const prefs = { ...SAFE_PREFS, ...autoplay.prefs(), ...(source?.private ? { partition: sandboxes.partition(source.sandbox) } : {}) };
    const page = new WebContentsView({ webPreferences: prefs });
    page.setBorderRadius?.(12);
    page.setBackgroundColor('#ffffff');
    this.page = page;
    const wc = page.webContents;
    autoplay.watch(wc);
    // Esc di dalam halaman intip menutupnya.
    wc.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'Escape') { e.preventDefault(); this.close(); } });
    wc.on('page-title-updated', () => this.send());
    wc.on('did-navigate', () => this.send());
    wc.on('did-start-loading', () => this.send());
    wc.on('did-stop-loading', () => this.send());
    // Tautan tab baru dari dalam halaman intip: jadi tab biasa.
    popups.watch(wc);
    wc.setWindowOpenHandler(({ url: u }) => { if (/^https?:/.test(u) && popups.check(wc, u).ok) this.tabs.create(u, { private: !!source?.private, opener: source }); return { action: 'deny' }; });
    this.win.contentView.addChildView(this.lv.view);
    this.win.contentView.addChildView(page);
    this.layout();
    wc.loadURL(url).catch(() => {});
    wc.focus();
    this.send();
  }

  // Ukuran: hampir selebar halaman, dengan bilah judul di atasnya.
  layout() {
    if (!this.page) return;
    const { width, height } = this.win.getContentBounds();
    const top = this.tabs.toolbarHeight();
    this.lv.view.setBounds({ x: 0, y: top, width, height: height - top });
    const w = Math.min(width - 80, Math.max(480, Math.round(width * 0.86)));
    const x = Math.round((width - w) / 2);
    const y = top + 18 + BAR;
    this.page.setBounds({ x, y, width: w, height: Math.max(200, height - y - 18) });
    this.lv.send('pk:frame', { x, width: w, top: 18 }); // posisi bilah judul di lapisan belakang
  }

  send() {
    if (!this.page) return;
    const wc = this.page.webContents;
    if (wc.isDestroyed()) return;
    this.lv.send('pk:state', { title: wc.getTitle(), url: wc.getURL(), loading: wc.isLoading(), private: !!this.source?.private });
    this.layout();
  }

  openInTab() {
    if (!this.page) return;
    const url = this.page.webContents.getURL();
    const source = this.source;
    this.close();
    if (/^https?:/.test(url)) this.tabs.create(url, { private: !!source?.private, opener: source });
  }

  destroyPage() {
    const page = this.page;
    this.page = null;
    if (!page) return;
    if (!this.win.isDestroyed() && this.win.contentView.children.includes(page)) this.win.contentView.removeChildView(page);
    if (page.webContents && !page.webContents.isDestroyed()) page.webContents.close();
  }

  close() {
    if (!this.page) return;
    this.destroyPage();
    this.source = null;
    if (!this.win.isDestroyed() && this.lv.created && this.win.contentView.children.includes(this.lv.view)) this.win.contentView.removeChildView(this.lv.view);
    this.lv.release(() => !this.page);
    this.tabs.focusPage?.();
  }
}

module.exports = { Peek };
