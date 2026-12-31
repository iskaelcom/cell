// Jembatan untuk halaman Settings (cell://settings).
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

contextBridge.exposeInMainWorld('cs', {
  get: () => ipcRenderer.invoke('cs:get'),
  setGeneral: (key, value, password) => ipcRenderer.invoke('cs:setGeneral', key, value, password),
  bg: {
    set: (patch) => ipcRenderer.invoke('cs:bgSet', patch),
    pick: () => ipcRenderer.invoke('cs:bgPick'),
    save: (result) => ipcRenderer.invoke('cs:bgSave', result),
    remove: () => ipcRenderer.invoke('cs:bgRemove'),
  },
  shortcut: (id, keys) => ipcRenderer.invoke('cs:shortcut', id, keys),
  shortcutRecord: (on) => ipcRenderer.send('cs:shortcutRecord', on),
  keyword: (action, key, entry) => ipcRenderer.invoke('cs:keyword', action, key, entry),
  engine: (action, id, entry) => ipcRenderer.invoke('cs:engine', action, id, entry),
  limit: (action, site, patch) => ipcRenderer.invoke('cs:limit', action, site, patch),
  pw: {
    enable: (on) => ipcRenderer.invoke('cs:pwEnable', on),
    list: () => ipcRenderer.invoke('cs:pwList'),
    show: (id) => ipcRenderer.invoke('cs:pwShow', id),
    copy: (id) => ipcRenderer.invoke('cs:pwCopy', id),
    save: (entry) => ipcRenderer.invoke('cs:pwSave', entry),
    remove: (id, name) => ipcRenderer.invoke('cs:pwRemove', id, name),
    removeAll: () => ipcRenderer.invoke('cs:pwRemoveAll'),
    neverRemove: (host) => ipcRenderer.invoke('cs:pwNeverRemove', host),
    import: () => ipcRenderer.invoke('cs:pwImport'),
    export: () => ipcRenderer.invoke('cs:pwExport'),
  },
  revealPrivate: () => ipcRenderer.invoke('cs:revealPrivate'),
  macro: (action, id, a, b) => ipcRenderer.invoke('cs:macro', action, id, a, b),
  macroCsv: (id) => ipcRenderer.invoke('cs:macroCsv', id),
  macroPlayCsv: (id, delay) => ipcRenderer.invoke('cs:macroPlayCsv', id, delay),
  macroSaveFailed: (id) => ipcRenderer.invoke('cs:macroSaveFailed', id),
  macroExport: (id, site) => ipcRenderer.invoke('cs:macroExport', id, site),
  macroSaveResults: (id) => ipcRenderer.invoke('cs:macroSaveResults', id),
  macroImport: () => ipcRenderer.invoke('cs:macroImport'),
  openDownloads: () => ipcRenderer.invoke('cs:openDownloads'),
  chooseDownloadDir: () => ipcRenderer.invoke('cs:chooseDownloadDir'),
  chooseTypeDir: (kind) => ipcRenderer.invoke('cs:chooseTypeDir', kind),
  resetTypeDir: (kind) => ipcRenderer.invoke('cs:resetTypeDir', kind),
  resetDownloadDir: () => ipcRenderer.invoke('cs:resetDownloadDir'),
  clearData: (kind) => ipcRenderer.invoke('cs:clearData', kind),
  setLevel: (level, custom) => ipcRenderer.invoke('cs:setLevel', level, custom),
  updateLists: () => ipcRenderer.invoke('cs:updateLists'),
  setCustom: (text) => ipcRenderer.invoke('cs:setCustom', text),
  workspace: (action, id, value) => ipcRenderer.invoke('cs:workspace', action, id, value),
  setPrivateLock: (mode, password) => ipcRenderer.invoke('cs:setPrivateLock', mode, password),
  setLockPassword: (oldPw, newPw) => ipcRenderer.invoke('cs:setLockPassword', oldPw, newPw),
  removeLockPassword: (oldPw) => ipcRenderer.invoke('cs:removeLockPassword', oldPw),
  forgotLockPassword: () => ipcRenderer.invoke('cs:forgotLockPassword'),
  importSources: () => ipcRenderer.invoke('cs:importSources'),
  importFrom: (sourceId, what) => ipcRenderer.invoke('cs:import', sourceId, what),
  exportBookmarks: () => ipcRenderer.invoke('cs:exportBookmarks'),
  backup: (includeHistory) => ipcRenderer.invoke('cs:backup', includeHistory),
  restore: () => ipcRenderer.invoke('cs:restore'),
  removePoles: (site) => ipcRenderer.invoke('cs:removePoles', site),
  clearPoles: () => ipcRenderer.invoke('cs:clearPoles'),
  jsOn: (site) => ipcRenderer.invoke('cs:jsOn', site),
  setDefaultZoom: (p) => ipcRenderer.invoke('cs:setDefaultZoom', p),
  removeSiteZoom: (host) => ipcRenderer.invoke('cs:removeSiteZoom', host),
  setClearOnExit: (kind, value) => ipcRenderer.invoke('cs:setClearOnExit', kind, value),
  setClearOnExitKeep: (sites) => ipcRenderer.invoke('cs:setClearOnExitKeep', sites),
  clearNow: () => ipcRenderer.invoke('cs:clearNow'),
  setPermission: (origin, type, value) => ipcRenderer.invoke('cs:setPermission', origin, type, value),
  removePermissionSite: (origin) => ipcRenderer.invoke('cs:removePermissionSite', origin),
  setPermissionDefault: (type, value) => ipcRenderer.invoke('cs:setPermissionDefault', type, value),
  setSiteLevel: (site, level) => ipcRenderer.invoke('cs:setSiteLevel', site, level),
  onStatus: (cb) => ipcRenderer.on('cs:status', (_e, status) => cb(status)),
  onSection: (cb) => ipcRenderer.on('page:hash', (_e, section) => cb(section)),
  onRefresh: (cb) => ipcRenderer.on('cs:refresh', () => cb()),
});
