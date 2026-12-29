// Tampilan HP (opsional, Pengaturan → Tab & Jendela): halaman tab ini dibuka seukuran ponsel, dengan identitas
// Chrome Android dan sentuhan. Memakai DevTools Protocol, sama seperti mode perangkat di Developer Tools.
// Berlaku per tab dan tidak disimpan. Ruang di sekeliling halaman digambar toolbar (lihat geometri `phones`).
const { Menu } = require('electron');
const settings = require('./settings');
const privacy = require('./privacy');
const { t } = require('./i18n');

// Ukuran layar dalam piksel CSS, tegak. Yang sama ukurannya digabung satu baris.
const DEVICES = [
  ['iPhone', [
    ['iPhone 17, 17 Pro, 16 Pro', 402, 874],
    ['iPhone 17 Pro Max, 16 Pro Max', 440, 956],
    ['iPhone Air', 420, 912],
    ['iPhone 16, 15, 14 Pro', 393, 852],
    ['iPhone 16 Plus, 15 Plus', 430, 932],
    ['iPhone 16e, 14, 13, 12', 390, 844],
    ['iPhone 13 mini, 12 mini', 375, 812],
    ['iPhone SE', 375, 667],
  ]],
  ['Samsung', [
    ['Galaxy S25, S24, S23', 360, 780],
    ['Galaxy S25 Ultra, S25+', 384, 832],
    ['Galaxy A55, A35', 412, 892],
    ['Galaxy Z Flip', 360, 880],
  ]],
  ['Android Lain', [
    ['Pixel 9', 412, 924],
    ['Pixel 8, 7', 412, 915],
    ['Android umum', 360, 800],
  ]],
  ['Tablet', [
    ['iPad', 820, 1180],
    ['iPad mini', 744, 1133],
    ['iPad Pro 11 inci', 834, 1194],
    ['Tablet Android', 800, 1280],
  ]],
];
const DEFAULT = { width: 390, height: 844 };
const MIN = { width: 240, height: 240 };
const MAX = { width: 1600, height: 2000 };
const TOP = 40;       // ukuran & tombol tutup di atas halaman
const EDGE = 20;      // ruang untuk pegangan di samping dan bawah halaman
const BAR_SPACE = 34; // bilah markah yang mengambang muncul di sini; tombolnya jangan sampai tertutup

const clamp = (n, min, max) => Math.round(Math.min(Math.max(n, min), Math.max(min, max)));
// Nama perangkat untuk ukuran ini (tegak atau mendatar), atau null.
function nameOf({ width, height }) {
  const w = Math.min(width, height);
  const h = Math.max(width, height);
  const hit = DEVICES.flatMap(([, list]) => list).find((d) => d[1] === w && d[2] === h);
  return hit ? t(hit[0]) : null;
}
// Ukuran yang disimpan pengguna: [[lebar, tinggi], …], tegak.
const ownSizes = () => (Array.isArray(settings.get('phoneSizes')) ? settings.get('phoneSizes') : []).filter((s) => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite));
// Ukuran terakhir yang dipilih, dipakai juga untuk tab berikutnya.
function savedSize() {
  const s = settings.get('phoneSize');
  return Number.isFinite(s?.width) && Number.isFinite(s?.height)
    ? { width: clamp(s.width, MIN.width, MAX.width), height: clamp(s.height, MIN.height, MAX.height) } : { ...DEFAULT };
}

const enabled = () => settings.get('phoneView') === true;
const major = process.versions.chrome.split('.')[0];
const UA = `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Mobile Safari/537.36`;
const IDENTITY = {
  userAgent: UA,
  platform: 'Linux armv81',
  userAgentMetadata: {
    brands: [{ brand: 'Chromium', version: major }, { brand: 'Not_A Brand', version: '99' }],
    platform: 'Android', platformVersion: '10.0.0', architecture: '', model: '', mobile: true,
  },
};

const methods = {
  phoneOn() { return enabled(); },
  canPhone(tab = this.active) { return enabled() && !!tab && !tab.internal && /^https?:/.test(tab.url || ''); },

  async togglePhone(tab = this.active) {
    if (!tab || (!tab.phone && !this.canPhone(tab))) return;
    const wc = tab.view.webContents;
    if (tab.phone) this.phoneOff(tab);
    else {
      tab.phone = true;
      tab.phoneSize = savedSize();
      if (!(await this.applyPhone(tab))) { this.phoneOff(tab); return; }
    }
    this.emit();
    if (!wc.isDestroyed()) wc.reload(); // situs memilih versi HP/komputer saat halaman dimuat
  },

  // Dipasang lagi setelah screenshot seluruh halaman, yang mengubah ukuran layar halaman.
  async applyPhone(tab) {
    const wc = tab.view.webContents;
    const dbg = wc.debugger;
    try {
      if (!dbg.isAttached()) {
        dbg.attach('1.3');
        dbg.once('detach', () => { if (tab.phone && tab.view.webContents === wc && !wc.isDestroyed()) { this.phoneOff(tab); this.emit(); } });
      }
      // Lebar & tinggi 0: mengikuti ukuran view.
      await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 0, mobile: true, screenWidth: tab.phoneSize.width, screenHeight: tab.phoneSize.height });
      await dbg.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await dbg.sendCommand('Emulation.setEmitTouchEventsForMouse', { enabled: true, configuration: 'mobile' });
      await this.phoneIdentity(tab, tab.url);
      return true;
    } catch { return false; }
  },

  // Halaman login Google tetap memakai identitas khususnya (privacy.js), supaya loginnya tidak ditolak.
  async phoneIdentity(tab, url) {
    const wc = tab.view.webContents;
    const usual = privacy.uaFor(url, wc.session);
    const id = usual === privacy.uaFor('', wc.session) ? IDENTITY : { userAgent: usual };
    if (wc.getUserAgent() !== id.userAgent) wc.setUserAgent(id.userAgent);
    await wc.debugger.sendCommand('Emulation.setUserAgentOverride', id).catch(() => {});
  },

  phoneOff(tab) {
    tab.phone = false;
    const wc = tab.view.webContents;
    if (wc.isDestroyed()) return;
    try { wc.debugger.detach(); } catch { /* sudah lepas */ }
    wc.setUserAgent(privacy.uaFor(tab.url, wc.session));
  },

  // Fitur dimatikan di Pengaturan: semua tab kembali ke tampilan biasa.
  syncPhones() {
    if (enabled()) return;
    for (const tab of this.panes) if (tab.phone) this.togglePhone(tab);
  },

  // Tempatkan halaman di ruang `area`; yang bertampilan HP ditaruh di tengahnya.
  placePage(tab, area) {
    if (!tab.phone || tab.fullscreen) {
      if (tab.phoneRound) { tab.view.setBorderRadius(0); tab.phoneRound = false; }
      tab.view.setBounds(area);
      return;
    }
    if (!tab.phoneRound) { tab.view.setBorderRadius(14); tab.phoneRound = true; }
    const top = this.bookmarksBarFloating() ? BAR_SPACE : 0;
    const width = Math.max(1, Math.min(tab.phoneSize.width, area.width - EDGE * 2));
    const height = Math.max(1, Math.min(tab.phoneSize.height, area.height - top - TOP - EDGE));
    const page = { x: area.x + Math.round((area.width - width) / 2), y: area.y + top + TOP, width, height };
    tab.view.setBounds(page);
    this.phones.push({ ...area, id: tab.id, top, page, size: tab.phoneSize, name: nameOf(tab.phoneSize) });
  },

  // Ukuran yang diketik di atas halaman; di luar batas dibulatkan ke yang terdekat.
  typePhoneSize(id, width, height) {
    const tab = this.phoneTab(id);
    if (!tab) return;
    const pick = (n, key) => (Number.isFinite(n) && n > 0 ? clamp(n, MIN[key], MAX[key]) : tab.phoneSize[key]);
    this.setPhoneSize(tab, { width: pick(width, 'width'), height: pick(height, 'height') });
  },

  rotatePhone(id) {
    const tab = this.phoneTab(id);
    if (tab) this.setPhoneSize(tab, { width: tab.phoneSize.height, height: tab.phoneSize.width });
  },

  phoneTab(id) { return this.panes.find((p) => p.id === id && p.phone) || null; },

  async setPhoneSize(tab, size) {
    tab.phoneSize = size;
    settings.set('phoneSize', size);
    this.emit();
    await this.applyPhone(tab); // ukuran layar yang dilihat situs ikut berubah
  },

  phoneMenu(id, x, y) {
    const tab = this.phoneTab(id);
    if (!tab) return;
    const { width, height } = tab.phoneSize;
    const same = (w, h) => Math.min(width, height) === w && Math.max(width, height) === h;
    // Layar yang sedang mendatar tetap mendatar saat perangkatnya diganti.
    const item = (name, w, h) => ({
      label: `${name} (${w} × ${h})`, type: 'checkbox', checked: same(w, h),
      click: () => this.setPhoneSize(tab, width > height ? { width: h, height: w } : { width: w, height: h }),
    });
    const own = ownSizes();
    const isOwn = own.some(([w, h]) => same(w, h));
    Menu.buildFromTemplate([
      ...DEVICES.map(([group, list]) => ({ label: t(group), submenu: list.map(([name, w, h]) => item(t(name), w, h)) })),
      { type: 'separator' },
      ...own.map(([w, h]) => item(t('Ukuran Sendiri'), w, h)),
      isOwn
        ? { label: t('Hapus Ukuran Ini dari Daftar'), click: () => settings.set('phoneSizes', own.filter(([w, h]) => !same(w, h))) }
        : { label: t('Simpan Ukuran Ini ke Daftar'), enabled: !nameOf(tab.phoneSize), click: () => settings.set('phoneSizes', [...own, [Math.min(width, height), Math.max(width, height)]].slice(-10)) },
    ]).popup({ window: this.win, x: Math.round(x), y: Math.round(y) });
  },

  // Seret tepi halaman. Halamannya selalu di tengah, jadi sisi seberang ikut bergerak.
  startPhoneDrag(id, edge, x, y) {
    const tab = this.phoneTab(id);
    const page = this.phones.find((p) => p.id === id)?.page;
    if (!tab || !page || !['left', 'right', 'bottom', 'corner'].includes(edge)) return;
    this.phoneDrag = { tab, edge, x, y, page, area: this.phones.find((p) => p.id === id) };
  },

  phoneDragTo(x, y) {
    const d = this.phoneDrag;
    if (!d || !d.tab.phone || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const size = { ...d.tab.phoneSize };
    if (d.edge !== 'bottom') size.width = clamp(d.page.width + (x - d.x) * (d.edge === 'left' ? -2 : 2), MIN.width, d.area.width - EDGE * 2);
    if (d.edge === 'bottom' || d.edge === 'corner') size.height = clamp(d.page.height + y - d.y, MIN.height, d.area.height - d.area.top - TOP - EDGE);
    d.tab.phoneSize = size;
    d.moved = true;
    this.layout();
  },

  endPhoneDrag() {
    const d = this.phoneDrag;
    this.phoneDrag = null;
    if (d?.moved && d.tab.phone) this.setPhoneSize(d.tab, d.tab.phoneSize);
  },

  sendPhones() { if (!this.win.isDestroyed()) this.win.webContents.send('phones', this.phones); },
};

module.exports = { phoneMethods: methods };
