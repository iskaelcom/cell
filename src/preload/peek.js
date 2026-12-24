// Jembatan lapisan "intip tautan".
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
const CHANNELS = new Set(['pk:close', 'pk:openTab']);
contextBridge.exposeInMainWorld('peek', {
  send: (ch) => { if (CHANNELS.has(ch)) ipcRenderer.send(ch); },
  onState: (cb) => ipcRenderer.on('pk:state', (_e, s) => cb(s)),
  onFrame: (cb) => ipcRenderer.on('pk:frame', (_e, f) => cb(f)),
});
