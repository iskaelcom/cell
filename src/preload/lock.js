// Jembatan layar kunci jendela privat.
const { contextBridge, ipcRenderer } = require('electron');

const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
contextBridge.exposeInMainWorld('cellTheme', { color: ipcRenderer.sendSync('theme:get'), onChange: () => {} });
contextBridge.exposeInMainWorld('lock', {
  unlock: (password) => ipcRenderer.invoke('lock:try', password),
  closeWindow: () => ipcRenderer.invoke('lock:close'),
});
