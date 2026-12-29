// Izinkan klik kanan & salin: untuk situs yang mematikannya. Dinyalakan per situs (izin 'copy'), berlaku juga di iframe.
const { webFrameMain } = require('electron');
const permissions = require('./permissions');
const { t } = require('./i18n');

const originOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.origin : null; } catch { return null; } };
const isOn = (url, ses) => { const o = originOf(url); return !!o && permissions.get(o, 'copy', ses) === 'allow'; };

// Penghalangnya biasanya pendengar di document atau <body>; yang di window dengan capture jalan lebih dulu.
const UNLOCK = `(() => {
  if (window.__cellCopy) return;
  Object.defineProperty(window, '__cellCopy', { value: true });
  const stop = (e) => e.stopImmediatePropagation();
  for (const type of ['contextmenu', 'copy', 'cut', 'selectstart', 'dragstart']) window.addEventListener(type, stop, true);
  for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick']) window.addEventListener(type, (e) => { if (e.button === 2) stop(e); }, true);
  window.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && /^[cxa]$/i.test(e.key)) stop(e); }, true);
  const s = new CSSStyleSheet();
  s.replaceSync('*{-webkit-user-select:text!important;user-select:text!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
})()`;

function watch(wc) {
  wc.on('did-frame-navigate', (_e, url, _code, _status, isMain, processId, routingId) => {
    if (isOn(isMain ? url : wc.getURL(), wc.session)) webFrameMain.fromId(processId, routingId)?.executeJavaScript(UNLOCK).catch(() => {});
  });
}

const copyMethods = {
  canUnlockCopy(tab = this.active) { return !!tab && !tab.internal && !!originOf(tab.url); },
  copyUnlocked(tab = this.active) { return this.canUnlockCopy(tab) && isOn(tab.url, tab.view.webContents.session); },
  toggleCopy(tab = this.active) {
    if (!this.canUnlockCopy(tab)) { this.flash(t('Buka sebuah situs dulu'), true); return; }
    const wc = tab.view.webContents;
    const on = !this.copyUnlocked(tab);
    permissions.set(originOf(tab.url), 'copy', on ? 'allow' : 'ask', wc.session);
    if (on) for (const f of wc.mainFrame.framesInSubtree) f.executeJavaScript(UNLOCK).catch(() => {});
    this.flash(t(on ? 'Klik kanan dan salin diizinkan di situs ini' : 'Dikembalikan. Berlaku setelah halaman dimuat ulang.'));
  },
};

module.exports = { copyMethods, watch };
