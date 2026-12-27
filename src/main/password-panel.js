// Panel kata sandi di bawah ikon kunci: daftar akun untuk diisi, atau tawaran menyimpan setelah login.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const passwords = require('./passwords');

const WIDTH = 330;

class PasswordPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.mode = null; // 'list' | 'save'
    this.tab = null;
    this.height = 120;
    this.lv = lazyView(this.scope, {
      preload: 'pw.js', file: 'pw.html', radius: 12,
      // Daftar menutup saat klik di tempat lain; tawaran menyimpan menunggu jawaban.
      setup: (view) => view.webContents.on('blur', () => { if (this.mode === 'list') { this.blurredAt = Date.now(); this.hide(); } }),
      onLoad: () => this.send(),
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.visible && this.lv.is(e.sender)) fn(...args); });
    on('pw:close', () => { if (this.mode === 'save') this.tabs.forgetLogin(this.tab); this.hide(true); });
    on('pw:size', (h) => { if (Number.isFinite(h)) { this.height = Math.max(60, Math.min(420, Math.ceil(h))); this.layout(); } });
    on('pw:fill', (id) => { const tab = this.tab; if (this.mode !== 'list' || typeof id !== 'string') return; this.hide(); this.tabs.fillPassword(tab, id); });
    on('pw:generate', () => { const tab = this.tab; if (this.mode !== 'list') return; this.hide(); this.tabs.fillPassword(tab, null); });
    on('pw:manage', () => { this.hide(); this.tabs.openSettings('passwords'); });
    on('pw:save', (user) => { if (this.mode === 'save') this.tabs.saveOffer(this.tab, String(user ?? '').trim().slice(0, 300)); });
    on('pw:never', () => { const o = this.tab?.pw?.offer; if (this.mode !== 'save' || !o) return; passwords.setNever(o.host, true); this.tabs.forgetLogin(this.tab); });
    win.on('resize', () => this.layout());
    this.scope.onClose(() => { this.visible = false; });
  }

  open(mode, tab, right) {
    this.mode = mode;
    this.tab = tab;
    this.right = right;
    this.visible = true;
    this.win.contentView.addChildView(this.view); // juga menaikkannya lagi ke atas halaman
    this.layout();
    this.send();
  }

  toggleList(tab, right) {
    if (this.visible && this.mode === 'list') { this.hide(true); return; }
    if (Date.now() - (this.blurredAt || 0) < 250) return; // klik ikon saat terbuka: baru saja ditutup oleh blur
    this.open('list', tab, right);
    this.view.webContents.focus();
  }
  showSave(tab) { this.open('save', tab, null); } // tidak merebut fokus dari halaman

  hide(refocus = false) {
    if (!this.visible) return;
    this.visible = false;
    this.mode = null;
    this.tab = null;
    this.lv.send('pw:state', null); // nama akun tidak tertinggal di panel
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
    if (refocus) this.tabs.focusPage?.();
  }

  // Kata sandinya sendiri tidak pernah dikirim ke panel.
  async send() {
    const { mode, tab } = this;
    if (!this.visible) return;
    if (mode === 'save') {
      const o = tab.pw?.offer;
      if (o) this.lv.send('pw:state', { mode, host: o.host, user: o.user, update: o.update, length: Math.min(o.password.length, 16) });
      return;
    }
    const url = tab.view.webContents.getURL();
    const accounts = await passwords.accountsFor(url);
    if (!this.visible || this.tab !== tab || this.mode !== mode) return;
    this.lv.send('pw:state', { mode, host: passwords.placeOf(url)?.host || '', accounts, generate: this.tabs.canGenerate(tab), form: !!tab.pw?.kind });
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const top = this.tabs.toolbarHeight() + 6;
    const x = Math.max(8, Math.min(width - WIDTH - 8, Math.round((this.right ?? width - 12) - WIDTH)));
    this.view.setBounds({ x, y: top, width: Math.min(WIDTH, width - 16), height: Math.min(this.height, Math.max(60, height - top - 8)) });
  }
}

module.exports = { PasswordPanel };
