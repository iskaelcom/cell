// Halaman Riwayat (cell://history). Hanya tab Riwayat yang boleh memanggil IPC ini.
const { ipcMain } = require('electron');
const history = require('./history');

// isPrivate(webContents): apakah halaman Riwayat ini ada di jendela privat (tampilkan riwayat privat).
// sandboxesOf(webContents): sandbox privat di jendela halaman Riwayat ini.
function registerHistoryIpc({ isHistory, historyContents, openUrl, isPrivate = () => false, sandboxesOf = () => null }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isHistory(e.sender)) throw new Error('ditolak');
    return fn(...args, e.sender); // pengirim terakhir: untuk tahu jendela asal
  });
  const snapshot = (query, sender) => {
    const priv = isPrivate(sender);
    const sandboxes = priv ? sandboxesOf(sender) : null;
    return { entries: history.search(query, { private: priv, sandboxes }), enabled: priv || history.enabled(), total: history.count({ private: priv, sandboxes }), private: priv };
  };

  handle('ch:list', (query, sender) => snapshot(String(query || ''), sender));
  handle('ch:remove', (ids, query, sender) => { history.remove(Array.isArray(ids) ? ids : [], { private: isPrivate(sender) }); return snapshot(query, sender); });
  handle('ch:clear', (sender) => {
    const priv = isPrivate(sender);
    history.clear({ private: priv, sandboxes: priv ? sandboxesOf(sender) : null });
    return snapshot('', sender);
  });
  handle('ch:open', (url, background, sender) => { if (/^https?:\/\//i.test(String(url))) openUrl(String(url), !!background, sender); });

  history.events.on('changed', () => {
    for (const wc of historyContents()) if (!wc.isDestroyed()) wc.send('ch:changed');
  });
}

module.exports = { registerHistoryIpc };
