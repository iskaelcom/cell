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

// Data awal diambil sinkron sebelum halaman digambar (tanpa kedip). Panggilan pertama tiap jenis
// memakai data ini; panggilan berikutnya (setelah pengaturan berubah) mengambil yang terbaru.
const initial = ipcRenderer.sendSync('nt:initial') || {};
const first = (key, channel) => () => {
  if (key in initial && !first.used[key]) { first.used[key] = true; return Promise.resolve(initial[key]); }
  return ipcRenderer.invoke(channel);
};
first.used = {};
contextBridge.exposeInMainWorld('nt', {
  sites: first('sites', 'nt:sites'),
  prayer: first('prayer', 'nt:prayer'),
  widgets: first('widgets', 'nt:widgets'),
  config: first('config', 'nt:config'),
  set: (key, value) => ipcRenderer.invoke('nt:set', key, value),
  bg: {
    set: (patch) => ipcRenderer.invoke('nt:bgSet', patch),
    pick: () => ipcRenderer.invoke('nt:bgPick'),
    save: (result) => ipcRenderer.invoke('nt:bgSave', result),
    remove: () => ipcRenderer.invoke('nt:bgRemove'),
  },
  saveWidgets: (data) => ipcRenderer.invoke('nt:saveWidgets', data),
  reading: (id, action) => ipcRenderer.invoke('nt:reading', id, action),
  onRefresh: (cb) => ipcRenderer.on('nt:refresh', () => cb()),
  open: (url, background) => ipcRenderer.invoke('nt:open', url, background),
  typeToAddress: (text) => ipcRenderer.send('nt:type', text),
  hide: (host) => ipcRenderer.invoke('nt:hide', host),
});
