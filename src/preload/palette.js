// Jembatan command palette (⌘K).
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
contextBridge.exposeInMainWorld('cellTheme', { color: ipcRenderer.sendSync('theme:get'), onChange: (cb) => ipcRenderer.on('theme', (_e, c) => cb(c)) });
const CHANNELS = new Set(['cp:query', 'cp:run', 'cp:close', 'cp:resize']);
contextBridge.exposeInMainWorld('cp', {
  send: (ch, ...args) => { if (CHANNELS.has(ch)) ipcRenderer.send(ch, ...args); },
  onResults: (cb) => ipcRenderer.on('cp:results', (_e, text, items) => cb(text, items)),
  onOpen: (cb) => ipcRenderer.on('cp:open', (_e, mode) => cb(mode)),
});
