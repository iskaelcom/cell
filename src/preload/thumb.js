// Jembatan thumbnail screenshot.
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text) => I18N.dict[text] ?? text;
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
contextBridge.exposeInMainWorld('thumb', {
  onShow: (cb) => ipcRenderer.on('thumb:show', (_e, d) => cb(d)),
  onLeave: (cb) => ipcRenderer.on('thumb:leave', () => cb()),
  onReady: (cb) => ipcRenderer.on('thumb:ready', (_e, name) => cb(name)),
  send: (ch) => { if (['thumb:open', 'thumb:reveal', 'thumb:edit', 'thumb:search', 'thumb:close', 'thumb:hover', 'thumb:unhover', 'thumb:drag'].includes(ch)) ipcRenderer.send(ch); },
});
