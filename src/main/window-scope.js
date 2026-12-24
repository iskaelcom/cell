// Pendengar (IPC & event) milik satu jendela: dicatat, lalu dilepas otomatis saat jendela ditutup.
// Mencegah error "Object has been destroyed" dan kebocoran memori saat jendela (misalnya privat) ditutup.
const { ipcMain } = require('electron');

function windowScope(win) {
  const cleanups = [];
  let closed = false;
  win.once('closed', () => {
    closed = true;
    for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* abaikan */ } }
  });
  return {
    get closed() { return closed; },
    // ipcMain.on yang dilepas saat jendela ditutup
    ipc(channel, listener) {
      const wrapped = (...args) => { if (!closed) listener(...args); };
      ipcMain.on(channel, wrapped);
      cleanups.push(() => ipcMain.removeListener(channel, wrapped));
    },
    // emitter.on (adblock.events, downloads.events, nativeTheme, …) yang dilepas saat jendela ditutup
    listen(emitter, event, listener) {
      emitter.on(event, listener);
      cleanups.push(() => emitter.removeListener(event, listener));
    },
    // tutup webContents milik popup/lapisan saat jendela ditutup
    own(view) {
      cleanups.push(() => { if (view.webContents && !view.webContents.isDestroyed()) view.webContents.close(); });
    },
    // fungsi bebas yang dijalankan saat jendela ditutup (misalnya membatalkan timer)
    onClose(fn) {
      if (closed) fn(); else cleanups.push(fn);
    },
  };
}

module.exports = { windowScope };
