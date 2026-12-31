// Halaman Markah (cell://bookmarks). Hanya tab Markah yang boleh memanggil IPC ini.
const { ipcMain, Menu, BrowserWindow } = require('electron');
const { t } = require('./i18n');
const bookmarks = require('./bookmarks');

// Posisi menu: koordinat dari halaman (di dalam view tab) → koordinat jendela.
function popupAt(sender, x, y) {
  const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.some((v) => v.webContents === sender));
  const b = win?.contentView.children.find((v) => v.webContents === sender)?.getBounds() || { x: 0, y: 0 };
  return { window: win, x: Math.round(x + b.x), y: Math.round(y + b.y) };
}

function registerBookmarksIpc({ isBookmarks, bookmarksContents, openUrl }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isBookmarks(e.sender)) throw new Error('ditolak');
    return fn(...args, e.sender); // pengirim terakhir: untuk tahu jendela asal
  });
  // Isi halaman: hasil cari (semua folder, dengan nama foldernya), atau isi satu folder / di luar folder.
  handle('bm:list', (query, folderId) => {
    const q = String(query || '').trim();
    const items = q
      ? bookmarks.search(q).map((b) => ({ ...b, folderTitle: bookmarks.folderTitle(b.folderId) }))
      : bookmarks.list(folderId || null).map((x) => (x.type === 'folder' ? { ...x, count: bookmarks.list(x.id).length } : x));
    const trail = folderId ? bookmarks.path(folderId) : [];
    return { items, trail, missing: !!folderId && !trail.length };
  });
  handle('bm:addFolder', (title, parentId) => bookmarks.addFolder(String(title || ''), parentId ? String(parentId) : null));
  handle('bm:move', (id, folderId) => { bookmarks.move(String(id), folderId ? String(folderId) : null); });
  // Tombol pindah: menu pilihan folder.
  // Tombol pindah: menu pohon folder (menjorok sesuai tingkatnya). Folder sendiri & subfoldernya tidak bisa dipilih.
  handle('bm:moveMenu', (id, x, y, sender) => {
    const item = [...bookmarks.search(), ...bookmarks.folders()].find((m) => m.id === id);
    if (!item) return;
    const blocked = new Set(item.type === 'folder' ? [item.id, ...bookmarks.descendants(item.id)] : []);
    const tree = [];
    const walk = (parent, depth) => {
      for (const f of bookmarks.folders().filter((x) => (x.folderId || null) === parent).reverse()) {
        tree.push({ label: `${'    '.repeat(depth)}${f.title}`, type: 'radio', checked: item.folderId === f.id, enabled: !blocked.has(f.id), click: () => bookmarks.move(item.id, f.id) });
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    Menu.buildFromTemplate([
      { label: t('Paling luar (tanpa folder)'), type: 'radio', checked: !item.folderId, click: () => bookmarks.move(item.id, null) },
      ...(tree.length ? [{ type: 'separator' }, ...tree] : []),
    ]).popup(popupAt(sender, x, y));
  });
  handle('bm:remove', (id) => { bookmarks.remove(String(id)); });
  handle('bm:undo', () => bookmarks.undo());
  handle('bm:update', (id, patch) => bookmarks.update(String(id), patch || {}));
  handle('bm:open', (url, background, sender) => { if (bookmarks.bookmarkable(String(url))) openUrl(String(url), !!background, sender); });

  bookmarks.events.on('changed', () => {
    for (const wc of bookmarksContents()) if (!wc.isDestroyed()) wc.send('bm:changed');
  });
}

module.exports = { registerBookmarksIpc };
