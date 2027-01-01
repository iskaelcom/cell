// Jembatan aman antara UI toolbar dan proses utama.
const { contextBridge, ipcRenderer } = require('electron');

// Bahasa antarmuka: kamus diambil sekali saat halaman dimuat.
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });

const CHANNELS = new Set([
  'tab:new', 'tab:close', 'tab:activate', 'tab:navigate', 'tab:move', 'tab:dragStart', 'tab:dragEnd',
  'nav:back', 'nav:forward', 'nav:reload', 'nav:stop',
  'ui:focusPage', 'ui:menu', 'ui:overflow', 'ui:tabMenu', 'ui:popups', 'ui:archive', 'ui:editing', 'ui:shield', 'ui:downloads', 'ui:suggest', 'ui:suggestMove', 'ui:suggestHide', 'ui:bookmark', 'ui:toolbarHover', 'ui:reader', 'ui:zoomReset', 'ui:workspace', 'ui:splitDragStart', 'ui:split', 'ui:poles', 'ui:shot', 'ui:macroStop', 'ui:recStop', 'ui:videos', 'ui:watch', 'ui:tabMute', 'ui:floatEnd', 'ui:tabCapture', 'ui:pick', 'ui:pickRange', 'ui:unpick', 'ui:navHistory', 'ui:dupSwitch', 'ui:siteNote', 'ui:password', 'ui:splitSwap', 'ui:unsplit', 'ui:closePane', 'ui:splitDrag', 'ui:splitDragEnd', 'ui:phoneOff', 'ui:phoneMenu', 'ui:phoneSize', 'ui:phoneRotate', 'ui:phoneDragStart', 'ui:phoneDrag', 'ui:phoneDragEnd',
]);

contextBridge.exposeInMainWorld('cell', {
  send: (channel, ...args) => { if (CHANNELS.has(channel)) ipcRenderer.send(channel, ...args); },
  onState: (cb) => ipcRenderer.on('state', (_e, state) => cb(state)),
  onFocusAddress: (cb) => ipcRenderer.on('focus-address', () => cb()),
  onClickStar: (cb) => ipcRenderer.on('click-star', () => cb()),
  onFlash: (cb) => ipcRenderer.on('flash', (_e, text) => cb(text)),
  onTypeAddress: (cb) => ipcRenderer.on('type-address', (_e, text) => cb(text)),
  onBlurAddress: (cb) => ipcRenderer.on('blur-address', () => cb()),
  onOpenDownloads: (cb) => ipcRenderer.on('open-downloads', () => cb()),
  onInline: (cb) => ipcRenderer.on('suggest:inline', (_e, data) => cb(data)),
  onFill: (cb) => ipcRenderer.on('suggest:fill', (_e, text) => cb(text)),
  onBackdrop: (cb) => ipcRenderer.on('backdrop', (_e, url) => cb(url)),
  onPhones: (cb) => ipcRenderer.on('phones', (_e, list) => cb(list)),
  onTabDrag: (cb) => ipcRenderer.on('tab-drag', (_e, what) => cb(what)),
  onSplit: (cb) => ipcRenderer.on('split', (_e, g) => cb(g)),
});
