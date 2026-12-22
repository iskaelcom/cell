// Halaman Markah (cell://bookmarks). Hanya tab Markah yang boleh memanggil IPC ini.
const { ipcMain } = require('electron');
const bookmarks = require('./bookmarks');

function registerBookmarksIpc({ isBookmarks, bookmarksContents, openUrl }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isBookmarks(e.sender)) throw new Error('ditolak');
    return fn(...args, e.sender); // pengirim terakhir: untuk tahu jendela asal
  });
  handle('bm:list', (query) => bookmarks.search(String(query || '')));
  handle('bm:remove', (id) => { bookmarks.remove(String(id)); });
  handle('bm:update', (id, patch) => { bookmarks.update(String(id), patch || {}); });
  handle('bm:open', (url, background, sender) => { if (bookmarks.bookmarkable(String(url))) openUrl(String(url), !!background, sender); });

  bookmarks.events.on('changed', () => {
    for (const wc of bookmarksContents()) if (!wc.isDestroyed()) wc.send('bm:changed');
  });
}

module.exports = { registerBookmarksIpc };
