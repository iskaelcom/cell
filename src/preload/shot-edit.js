// Jembatan jendela coret screenshot.
const { contextBridge, ipcRenderer } = require('electron');
const I18N = ipcRenderer.sendSync('i18n:get');
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: (text) => I18N.dict[text] ?? text });
contextBridge.exposeInMainWorld('cellTheme', { color: ipcRenderer.sendSync('theme:get'), onChange: (cb) => ipcRenderer.on('theme', (_e, c) => cb(c)) });
contextBridge.exposeInMainWorld('shot', {
  load: () => ipcRenderer.invoke('se:load'),
  save: (bytes, frame) => ipcRenderer.invoke('se:save', bytes, frame),
  dirty: (on) => ipcRenderer.send('se:dirty', on),
  close: () => ipcRenderer.send('se:close'),
});
