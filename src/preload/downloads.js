// Jembatan untuk popup riwayat download.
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

const CHANNELS = new Set(['dlp:resize', 'dlp:close', 'dlp:open', 'dlp:reveal', 'dlp:cancel', 'dlp:pause', 'dlp:resume', 'dlp:retry', 'dlp:remove', 'dlp:clear', 'dlp:folder']);

contextBridge.exposeInMainWorld('dl', {
  send: (channel, ...args) => { if (CHANNELS.has(channel)) ipcRenderer.send(channel, ...args); },
  onList: (cb) => ipcRenderer.on('dlp:list', (_e, list) => cb(list)),
});
