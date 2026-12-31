// Jembatan untuk halaman Markah (cell://bookmarks).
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

contextBridge.exposeInMainWorld('bm', {
  list: (query, folderId) => ipcRenderer.invoke('bm:list', query, folderId),
  addFolder: (title, parentId) => ipcRenderer.invoke('bm:addFolder', title, parentId),
  move: (id, folderId) => ipcRenderer.invoke('bm:move', id, folderId),
  moveMenu: (id, x, y) => ipcRenderer.invoke('bm:moveMenu', id, x, y),
  remove: (id) => ipcRenderer.invoke('bm:remove', id),
  undo: () => ipcRenderer.invoke('bm:undo'),
  update: (id, patch) => ipcRenderer.invoke('bm:update', id, patch),
  open: (url, background) => ipcRenderer.invoke('bm:open', url, background),
  onChanged: (cb) => ipcRenderer.on('bm:changed', () => cb()),
});
