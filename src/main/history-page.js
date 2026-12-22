// Halaman Riwayat (cell://history). Hanya tab Riwayat yang boleh memanggil IPC ini.
const { ipcMain } = require('electron');
const history = require('./history');

function registerHistoryIpc({ isHistory, historyContents, openUrl }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isHistory(e.sender)) throw new Error('ditolak');
    return fn(...args);
  });
  const snapshot = (query) => ({ entries: history.search(query), enabled: history.enabled(), total: history.count() });

  handle('ch:list', (query) => snapshot(String(query || '')));
  handle('ch:remove', (ids, query) => { history.remove(Array.isArray(ids) ? ids : []); return snapshot(query); });
  handle('ch:clear', () => { history.clear(); return snapshot(''); });
  handle('ch:open', (url, background) => { if (/^https?:\/\//i.test(String(url))) openUrl(String(url), !!background); });

  history.events.on('changed', () => {
    for (const wc of historyContents()) if (!wc.isDestroyed()) wc.send('ch:changed');
  });
}

module.exports = { registerHistoryIpc };
