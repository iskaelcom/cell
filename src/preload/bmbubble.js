// Jembatan popup markah (bintang).
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
contextBridge.exposeInMainWorld('cellTheme', { color: ipcRenderer.sendSync('theme:get'), onChange: (cb) => ipcRenderer.on('theme', (_e, c) => cb(c)) });
const CHANNELS = new Set(['bk:resize', 'bk:save', 'bk:newFolder', 'bk:remove', 'bk:close']);
contextBridge.exposeInMainWorld('bk', {
  send: (ch, ...args) => { if (CHANNELS.has(ch)) ipcRenderer.send(ch, ...args); },
  onState: (cb) => ipcRenderer.on('bk:state', (_e, s) => cb(s)),
});
