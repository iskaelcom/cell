// Tampilan HP (opsional, Pengaturan → Tab & Jendela): halaman tab ini dibuka seukuran ponsel, dengan identitas
// Chrome Android dan sentuhan. Memakai DevTools Protocol, sama seperti mode perangkat di Developer Tools.
// Berlaku per tab dan tidak disimpan. Ruang di sekeliling halaman digambar toolbar (lihat geometri `phones`).
const settings = require('./settings');
const privacy = require('./privacy');

const SIZE = { width: 390, height: 844 };
const TOP = 40;    // keterangan & tombol kembali di atas halaman
const BOTTOM = 16;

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
      await dbg.sendCommand('Emulation.setDeviceMetricsOverride', { width: 0, height: 0, deviceScaleFactor: 0, mobile: true, screenWidth: SIZE.width, screenHeight: SIZE.height });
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
    const width = Math.min(SIZE.width, area.width);
    const height = Math.max(1, Math.min(SIZE.height, area.height - TOP - BOTTOM));
    tab.view.setBounds({ x: area.x + Math.round((area.width - width) / 2), y: area.y + TOP, width, height });
    this.phones.push({ ...area, id: tab.id, label: `${width} × ${height}` });
  },

  sendPhones() { if (!this.win.isDestroyed()) this.win.webContents.send('phones', this.phones); },
};

module.exports = { phoneMethods: methods };
