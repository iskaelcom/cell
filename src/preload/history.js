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
  trails: (query, limit) => ipcRenderer.invoke('ch:trails', query, limit),
  setTrails: () => ipcRenderer.invoke('ch:setTrails'),
  setView: (view) => ipcRenderer.invoke('ch:setView', view),
  openNode: (id, background) => ipcRenderer.invoke('ch:openNode', id, background),
  openMany: (ids) => ipcRenderer.invoke('ch:openMany', ids),
  mark: (id, patch) => ipcRenderer.invoke('ch:mark', id, patch),
  removeNodes: (ids) => ipcRenderer.invoke('ch:removeNodes', ids),
  recall: (query) => ipcRenderer.invoke('ch:recall', query),
  setRecall: () => ipcRenderer.invoke('ch:setRecall'),
  recallRemove: (id) => ipcRenderer.invoke('ch:recallRemove', id),
  recallSkip: (site, on) => ipcRenderer.invoke('ch:recallSkip', site, on),
  recallClear: () => ipcRenderer.invoke('ch:recallClear'),
  onRecallChanged: (cb) => ipcRenderer.on('ch:recall-changed', () => cb()),
  onHash: (cb) => ipcRenderer.on('page:hash', (_e, hash) => cb(hash)),
  onOpenChanged: (cb) => ipcRenderer.on('ch:open-changed', () => cb()),
  onChanged: (cb) => ipcRenderer.on('ch:changed', () => cb()),
});
