// Jembatan untuk popup perisai.
const { contextBridge, ipcRenderer } = require('electron');

// Bahasa antarmuka: kamus diambil sekali saat halaman dimuat.
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });

const CHANNELS = new Set(['panel:resize', 'panel:close', 'panel:toggleSite', 'panel:pick', 'panel:settings', 'panel:setLevel', 'panel:setSiteLevel']);

contextBridge.exposeInMainWorld('panel', {
  send: (channel, ...args) => { if (CHANNELS.has(channel)) ipcRenderer.send(channel, ...args); },
  onState: (cb) => ipcRenderer.on('panel:state', (_e, state) => cb(state)),
});
