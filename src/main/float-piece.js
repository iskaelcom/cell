// Potongan melayang (opsional, Pengaturan → Tab & Jendela): satu bagian halaman dilepas ke jendela kecil yang selalu
// di atas aplikasi lain. Yang dipindahkan halaman aslinya, bukan salinan atau gambar: tidak dimuat ulang, dan tetap
// bisa diklik dan diketik. Tabnya tetap di deretan; membukanya mengembalikan halaman ke tab.
const { BaseWindow, View, WebContentsView, Menu, screen } = require('electron');
const path = require('path');
const settings = require('./settings');
const areaShot = require('./area-shot');
const { t } = require('./i18n');

const BAR = 26;       // bilah judul di atas potongan
const MIN_WIDTH = 150; // supaya tombol di bilah tetap muat
const MIN_AREA = 30;
const MARGIN = 20;
const PRELOAD_WORLD = 999;
const mac = process.platform === 'darwin';
const enabled = () => settings.get('floatPiece') === true;
const run = (wc, code) => (wc.isDestroyed() ? Promise.resolve(null) : wc.executeJavaScriptInIsolatedWorld(PRELOAD_WORLD, [{ code }]).catch(() => null));

// Di dalam halaman: menahan bagian yang dipilih tetap di tempatnya. Kotak yang punya gulir sendiri (misalnya chat) tetap
// bisa digulir; halamannya tidak. Kalau isi di atasnya bertambah, halaman digeser supaya potongannya tidak lari.
function hold(box, spot) {
  window.__cellHold?.();
  if (spot) scrollTo({ left: spot.x, top: spot.y, behavior: 'instant' });
  const root = document.scrollingElement || document.documentElement;
  const middle = [box.x + box.width / 2, box.y + box.height / 2];
  let el = null, at = null;
  // Elemen yang ukurannya paling mirip dengan kotak pilihan.
  const choose = () => {
    let best = -1;
    el = null;
    for (const e of document.elementsFromPoint(...middle)) {
      if (e === root || e === document.body) continue;
      const r = e.getBoundingClientRect();
      const w = Math.min(r.right, box.x + box.width) - Math.max(r.left, box.x);
      const h = Math.min(r.bottom, box.y + box.height) - Math.max(r.top, box.y);
      if (w <= 0 || h <= 0) continue;
      const fit = (w * h) / (r.width * r.height + box.width * box.height - w * h);
      if (fit > best) { best = fit; el = e; at = [r.left, r.top]; }
    }
  };
  const home = { x: scrollX, y: scrollY };
  const keep = () => {
    if (el && !el.isConnected) choose();
    if (!el) { if (scrollX !== home.x || scrollY !== home.y) scrollTo({ left: home.x, top: home.y, behavior: 'instant' }); return; }
    const r = el.getBoundingClientRect();
    const dx = r.left - at[0], dy = r.top - at[1];
    if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) scrollBy({ left: dx, top: dy, behavior: 'instant' });
  };
  const wheel = (e) => {
    if (e.ctrlKey) return;
    const side = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    for (const n of e.composedPath()) {
      if (!(n instanceof Element) || n === root || n === document.body) continue;
      const room = side ? n.scrollWidth - n.clientWidth : n.scrollHeight - n.clientHeight;
      if (room < 1 || !/auto|scroll/.test(getComputedStyle(n)[side ? 'overflowX' : 'overflowY'])) continue;
      const now = side ? n.scrollLeft : n.scrollTop;
      if ((side ? e.deltaX : e.deltaY) < 0 ? now > 0 : now < room - 1) return;
    }
    e.preventDefault();
  };
  choose();
  addEventListener('wheel', wheel, { passive: false });
  addEventListener('scroll', keep);
  const timer = setInterval(keep, 500);
  window.__cellHold = () => { removeEventListener('wheel', wheel); removeEventListener('scroll', keep); clearInterval(timer); delete window.__cellHold; };
}
const holdScript = (f, spot = null) => {
  const wc = f.view.webContents;
  const z = wc.getZoomFactor() || 1;
  const box = Object.fromEntries(Object.entries(f.box).map(([k, v]) => [k, v / z]));
  return run(wc, `(${hold})(${JSON.stringify(box)}, ${JSON.stringify(spot)})`);
};

const methods = {
  canFloat(tab = this.active) {
    return enabled() && !!tab && !tab.internal && !tab.float && !tab.fullscreen && !tab.slept && !tab.sleeping && !this.stripOf(tab)?.pane2
      && !this.locked && !(this.privateLocked && tab.private) && /^(https?|file):/.test(tab.view.webContents.getURL());
  },

  async floatArea(tab = this.active) {
    if (!enabled()) return;
    if (this.stripOf(tab)?.pane2) { this.flash(t('Pisahkan dulu tab yang terbelah'), true); return; }
    if (!this.canFloat(tab)) return;
    const box = await areaShot.pick(tab, run, t('Pilih bagian yang mau dilepas · klik gambar atau video, atau seret · Esc untuk batal'), { snap: true });
    if (!box || this.win.isDestroyed() || !this.canFloat(tab) || tab !== this.active) return;
    if (box.width < MIN_AREA || box.height < MIN_AREA) { this.flash(t('Bagian itu terlalu kecil'), true); return; }
    this.floatPiece(tab, box);
  },

  // box: bagian halaman dalam koordinat view.
  floatPiece(tab, box) {
    const view = tab.view;
    const page = view.getBounds();
    const room = screen.getDisplayMatching(this.win.getBounds()).workArea;
    // Halaman bertampilan HP memakai emulasi sendiri, jadi ukurannya tidak bisa diubah.
    const fixed = !!tab.phone;
    const min = Math.max(0.3, MIN_WIDTH / box.width);
    const scale = fixed ? 1 : Math.max(min, Math.min(1, (room.width * 0.5) / box.width, (room.height * 0.6) / box.height));
    const width = Math.max(MIN_WIDTH, Math.round(box.width * scale));
    const height = Math.round(box.height * scale) + BAR;
    const shift = this.tabs.filter((x) => x.float).length * 28;
    const win = new BaseWindow({
      width, height, x: room.x + room.width - width - MARGIN - shift, y: room.y + room.height - height - MARGIN - shift,
      show: false, frame: false, resizable: !fixed, maximizable: false, minimizable: false, fullscreenable: false, skipTaskbar: true,
      alwaysOnTop: true, backgroundColor: '#1e1e1e', minWidth: MIN_WIDTH, minHeight: BAR + 30,
      ...(mac ? { type: 'panel' } : {}), // mengekliknya tidak menarik jendela Cell lain ke depan
    });
    win.setAlwaysOnTop(true, 'floating');
    if (mac) win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    if (!fixed) win.setAspectRatio(box.width / box.height, { width: 0, height: BAR });

    const frame = new View(); // bingkai potongan; halamannya lebih besar dan digeser di dalamnya
    const bar = new WebContentsView({ webPreferences: { preload: path.join(__dirname, '../preload/float.js'), sandbox: true, contextIsolation: true, nodeIntegration: false } });
    const f = { win, frame, bar, view, box, page: { width: page.width, height: page.height }, fixed, off: [] };

    // Tab lain dibuka dulu: halaman ini dilepas dari jendela lewat jalur pindah tab yang biasa.
    if (tab.id === this.activeId) {
      const next = this.visibleStrips().filter((x) => x !== tab && !x.float).sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0))[0];
      if (next) this.activate(next.id); else this.create();
    }
    tab.float = f;
    win.contentView.addChildView(frame);
    frame.addChildView(view);
    win.contentView.addChildView(bar); // paling atas: menutupi halaman yang meluber ke atas
    this.placeFloat(f);

    const listen = (emitter, event, fn) => { emitter.on(event, fn); f.off.push(() => emitter.removeListener(event, fn)); };
    const wc = view.webContents;
    const title = () => { if (!bar.webContents.isDestroyed()) bar.webContents.send('fl:title', this.isSecret(tab) ? '' : tab.customName || wc.getTitle()); };
    bar.webContents.on('did-finish-load', title);
    bar.webContents.loadFile(path.join(__dirname, '../renderer/float.html'));
    listen(wc, 'page-title-updated', () => setImmediate(title));
    // Halaman berganti atau dimuat ulang: skala dan penahannya dipasang lagi, di posisi gulir yang sama.
    listen(wc, 'did-navigate', () => this.placeFloat(f));
    listen(wc, 'dom-ready', () => { this.placeFloat(f); holdScript(f, f.spot); });
    listen(wc, 'enter-html-full-screen', () => { wc.executeJavaScript('document.exitFullscreen()').catch(() => {}); });
    listen(wc, 'destroyed', () => this.endFloat(tab));
    // ⌘W di jendela ini menutup potongannya, ⌘R memuat ulang halamannya; bukan tab di jendela utama.
    const keys = (e, input) => {
      if (input.type !== 'keyDown' || !(mac ? input.meta : input.control) || input.alt || input.shift) return;
      const key = input.key.toLowerCase();
      if (key !== 'w' && key !== 'r') return;
      e.preventDefault();
      if (key === 'w') setImmediate(() => this.endFloat(tab)); else wc.reload();
    };
    listen(wc, 'before-input-event', keys);
    bar.webContents.on('before-input-event', keys);

    let grab = null;
    const ipc = bar.webContents.ipc;
    ipc.on('fl:grab', () => { const p = screen.getCursorScreenPoint(); const [x, y] = win.getPosition(); grab = { dx: p.x - x, dy: p.y - y }; });
    ipc.on('fl:move', () => { if (!grab || win.isDestroyed()) return; const p = screen.getCursorScreenPoint(); win.setPosition(p.x - grab.dx, p.y - grab.dy); });
    ipc.on('fl:drop', () => { grab = null; });
    ipc.on('fl:close', () => this.endFloat(tab));
    ipc.on('fl:dock', () => this.dockFloat(tab));

    win.on('resize', () => this.placeFloat(f));
    win.on('close', (e) => { if (tab.float === f) { e.preventDefault(); this.endFloat(tab); } });
    run(wc, '({ x: scrollX, y: scrollY })').then((spot) => { f.spot = spot; if (tab.float === f) holdScript(f); });
    win.showInactive();
    this.syncFloats();
    this.emit();
  },

  // Klik kanan di dalam potongan: hanya yang berlaku untuk halaman ini, bukan untuk tab di jendela utama.
  floatMenu(tab, p) {
    const f = tab.float;
    const link = /^https?:/.test(p.linkURL || '') ? p.linkURL : null;
    Menu.buildFromTemplate([
      ...(link ? [{ label: t('Buka di Tab Baru'), click: () => this.create(link, { private: tab.private, opener: tab }) }, { type: 'separator' }] : []),
      ...(p.isEditable ? [{ role: 'cut', label: t('Potong') }, { role: 'copy', label: t('Salin') }, { role: 'paste', label: t('Tempel') }, { type: 'separator' }]
        : p.selectionText.trim() ? [{ role: 'copy', label: t('Salin') }, { type: 'separator' }] : []),
      { label: t('Muat Ulang'), click: () => f.view.webContents.reload() },
      { label: t('Kembali ke Tab'), click: () => this.dockFloat(tab) },
      { label: t('Tutup Potongan'), click: () => this.endFloat(tab) },
    ]).popup({ window: f.win });
  },

  placeFloat(f) {
    if (f.win.isDestroyed() || f.view.webContents?.isDestroyed() !== false) return;
    const { width, height } = f.win.getContentBounds();
    f.bar.setBounds({ x: 0, y: 0, width, height: BAR });
    f.frame.setBounds({ x: 0, y: BAR, width, height: height - BAR });
    const s = f.fixed ? 1 : width / f.box.width;
    f.view.setBounds({ x: -Math.round(f.box.x * s), y: -Math.round(f.box.y * s), width: Math.round(f.page.width * s), height: Math.round(f.page.height * s) });
    if (f.fixed) return;
    // Halaman tetap mengira layarnya seukuran semula, jadi tata letaknya tidak berubah; hanya gambarnya yang diskalakan.
    f.view.webContents.enableDeviceEmulation({ screenPosition: 'desktop', screenSize: f.page, viewPosition: { x: 0, y: 0 }, viewSize: f.page, deviceScaleFactor: 0, scale: s });
  },

  // Tutup jendela potongan; halamannya kembali ke tab, tanpa membuka tab itu.
  endFloat(tab) {
    const f = tab.float;
    if (!f) return;
    tab.float = null;
    for (const off of f.off) off();
    const wc = f.view.webContents;
    if (wc && !wc.isDestroyed()) {
      run(wc, 'window.__cellHold?.()');
      if (!f.fixed) wc.disableDeviceEmulation();
    }
    if (!f.win.isDestroyed()) { f.frame.removeChildView(f.view); f.win.destroy(); }
    if (f.bar.webContents && !f.bar.webContents.isDestroyed()) f.bar.webContents.close();
    tab.lastActive = Date.now(); // jangan langsung ditidurkan
    this.emit();
  },

  // Kembali ke tab: tabnya dibuka dan jendelanya dimunculkan.
  dockFloat(tab) {
    if (!tab.float) return;
    this.activate(tab.id);
    if (this.win.isMinimized()) this.win.restore();
    this.win.show();
    this.win.focus();
  },

  // Fitur dimatikan: semua potongan kembali. Privat terkunci: potongannya disembunyikan sampai dibuka lagi.
  syncFloats() {
    for (const tab of [...this.tabs]) {
      const f = tab.float;
      if (!f) continue;
      if (!enabled()) { this.endFloat(tab); continue; }
      const hide = this.isSecret(tab);
      if (hide && f.win.isVisible()) f.win.hide();
      else if (!hide && !f.win.isVisible()) f.win.showInactive();
    }
  },

  // Jendela Cell ditutup: potongannya ikut ditutup.
  closeFloats() {
    for (const tab of this.tabs) {
      const f = tab.float;
      if (!f) continue;
      tab.float = null;
      for (const off of f.off) off();
      for (const v of [f.view, f.bar]) if (v.webContents && !v.webContents.isDestroyed()) v.webContents.close();
      if (!f.win.isDestroyed()) f.win.destroy();
    }
  },
};

module.exports = { floatMethods: methods, enabled };
