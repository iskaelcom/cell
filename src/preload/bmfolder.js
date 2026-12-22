// Jembatan popup isi folder markah.
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
contextBridge.exposeInMainWorld('cellTheme', { color: ipcRenderer.sendSync('theme:get'), onChange: (cb) => ipcRenderer.on('theme', (_e, c) => cb(c)) });
const CHANNELS = new Set(['bf:resize', 'bf:open', 'bf:enter', 'bf:back', 'bf:place', 'bf:close', 'bf:drag', 'bf:rename']);
contextBridge.exposeInMainWorld('bf', {
  send: (ch, ...args) => { if (CHANNELS.has(ch)) ipcRenderer.send(ch, ...args); },
  onList: (cb) => ipcRenderer.on('bf:list', (_e, d) => cb(d)),
});
