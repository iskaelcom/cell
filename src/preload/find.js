// Jembatan untuk bar "Cari di halaman".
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

const CHANNELS = new Set(['find:query', 'find:next', 'find:close']);
contextBridge.exposeInMainWorld('finder', {
  send: (channel, ...args) => { if (CHANNELS.has(channel)) ipcRenderer.send(channel, ...args); },
  onOpen: (cb) => ipcRenderer.on('find:open', (_e, text, force) => cb(text, force)),
  onResult: (cb) => ipcRenderer.on('find:result', (_e, r) => cb(r)),
});
