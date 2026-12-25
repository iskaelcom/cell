// Jembatan jendela tanya (login HTTP Jembatan layar kunci jendela privat pilih layar).
const { contextBridge, ipcRenderer } = require('electron');

const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
contextBridge.exposeInMainWorld('cellTheme', { color: ipcRenderer.sendSync('theme:get'), onChange: () => {} });
contextBridge.exposeInMainWorld('ask', {
  get: () => ipcRenderer.invoke('ask:get'),
  done: (answer) => ipcRenderer.send('ask:done', answer),
});
