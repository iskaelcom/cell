// Jembatan untuk halaman tab baru.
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

contextBridge.exposeInMainWorld('nt', {
  sites: () => ipcRenderer.invoke('nt:sites'),
  prayer: () => ipcRenderer.invoke('nt:prayer'),
  widgets: () => ipcRenderer.invoke('nt:widgets'),
  saveWidgets: (data) => ipcRenderer.invoke('nt:saveWidgets', data),
  onRefresh: (cb) => ipcRenderer.on('nt:refresh', () => cb()),
  open: (url, background) => ipcRenderer.invoke('nt:open', url, background),
  hide: (host) => ipcRenderer.invoke('nt:hide', host),
});
