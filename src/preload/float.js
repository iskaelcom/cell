// Jembatan bilah jendela potongan melayang.
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: (text) => I18N.dict[text] ?? text });
const CHANNELS = new Set(['fl:grab', 'fl:move', 'fl:drop', 'fl:dock', 'fl:close']);
contextBridge.exposeInMainWorld('floatBar', {
  send: (ch) => { if (CHANNELS.has(ch)) ipcRenderer.send(ch); },
  onTitle: (cb) => ipcRenderer.on('fl:title', (_e, title) => cb(title)),
});
