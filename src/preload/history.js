// Jembatan untuk halaman Riwayat (cell://history).
const { contextBridge, ipcRenderer } = require('electron');

// Bahasa antarmuka: kamus diambil sekali saat halaman dimuat.
const I18N = ipcRenderer.sendSync('i18n:get');
const translate = (text, vars) => {
  let s = I18N.dict[text] ?? text;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
};
contextBridge.exposeInMainWorld('i18n', { lang: I18N.lang, t: translate });
// Warna tema (sama dengan warna toolbar pilihan); null = bawaan.
contextBridge.exposeInMainWorld('cellTheme', {
  color: ipcRenderer.sendSync('theme:get'),
  onChange: (cb) => ipcRenderer.on('theme', (_e, color) => cb(color)),
});

contextBridge.exposeInMainWorld('ch', {
  list: (query) => ipcRenderer.invoke('ch:list', query),
  remove: (ids, query) => ipcRenderer.invoke('ch:remove', ids, query),
  clear: () => ipcRenderer.invoke('ch:clear'),
  open: (url, background) => ipcRenderer.invoke('ch:open', url, background),
  onChanged: (cb) => ipcRenderer.on('ch:changed', () => cb()),
});
