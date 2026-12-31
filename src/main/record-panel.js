// Panel kecil sebelum merekam tab: opsi suara tab & mikrofon, lalu Mulai Merekam. Tetap terbuka selama opsinya diatur.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const settings = require('./settings');

const WIDTH = 290;
const OPTIONS = ['recordTabSound', 'recordMic']; // diingat untuk rekaman berikutnya

class RecordPanel {
  get view() { return this.lv.view; }

  constructor(win, tabs) {
    this.win = win;
    this.tabs = tabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 190; // dikirim halamannya setelah digambar
    this.lv = lazyView(this.scope, {
      preload: 'recpanel.js', file: 'recpanel.html', radius: 12,
      setup: (view) => view.webContents.on('blur', () => this.hide()),
      onLoad: () => this.send(),
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('rp:close', () => this.hide());
    on('rp:size', (h) => { if (h > 0 && h < 600) { this.height = Math.ceil(h); this.layout(); } });
    on('rp:set', (key, value) => { if (OPTIONS.includes(key)) { settings.set(key, value === true); this.send(); } });
    on('rp:start', () => { this.hide(); this.tabs.startRecord(); });
    win.on('resize', () => this.layout());
  }

  show() {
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
    if (this.visible) this.lv.send('rp:state', Object.fromEntries(OPTIONS.map((k) => [k, settings.get(k) === true])));
  }

  layout() {
    if (!this.visible) return;
    const { width } = this.win.getContentBounds();
    this.view.setBounds({ x: Math.max(8, width - WIDTH - 12), y: this.tabs.toolbarHeight() + 6, width: WIDTH, height: this.height });
  }
}

module.exports = { RecordPanel };
