// Jembatan untuk bilah markah.
const { contextBridge, ipcRenderer } = require('electron');

// Bahasa antarmuka: kamus diambil sekali saat halaman dimuat.
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });

const CHANNELS = new Set(['bb:open', 'bb:menu', 'bb:overflow', 'bb:hover', 'bb:folder', 'bb:place', 'bb:drag']);
contextBridge.exposeInMainWorld('bb', {
  send: (channel, ...args) => { if (CHANNELS.has(channel)) ipcRenderer.send(channel, ...args); },
  onState: (cb) => ipcRenderer.on('bb:state', (_e, data) => cb(data)),
  onBackdrop: (cb) => ipcRenderer.on('backdrop', (_e, url) => cb(url)),
});
