// Jendela tanya kecil yang menempel di jendela Cell: login HTTP (router, NAS, situs kantor), pilih layar untuk dibagikan, dan nama tab.
// Satu per satu per jendela; dibatalkan otomatis kalau jendelanya ditutup atau dikunci.
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const SIZE = { login: [380, 300], screens: [640, 480], name: [380, 206] };
const open = new Map(); // webContents id → { win, parent, state, finish }
const queues = new WeakMap(); // jendela induk → janji pertanyaan terakhir

// Hasil: jawaban dari halaman, atau null kalau dibatalkan. signal: AbortSignal (misalnya tab-nya ditutup).
function ask(parent, state, signal) {
  const run = () => new Promise((resolve) => {
    if (parent.isDestroyed() || signal?.aborted) { resolve(null); return; }
    const [width, height] = SIZE[state.kind];
    const win = new BrowserWindow({
      parent, modal: true, show: false, width, height, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
      title: 'Cell', autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, '../preload/ask.js'), sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    const id = win.webContents.id;
    let settled = false;
    const finish = (answer) => {
      if (settled) return;
      settled = true;
      open.delete(id);
      signal?.removeEventListener('abort', cancel);
      if (!win.isDestroyed()) win.destroy();
      resolve(answer ?? null);
    };
    const cancel = () => finish(null);
    signal?.addEventListener('abort', cancel);
    open.set(id, { win, parent, state, finish });
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.once('ready-to-show', () => { if (!settled) win.show(); });
    win.on('closed', cancel);
    win.loadFile(path.join(__dirname, '../renderer/ask.html')).catch(cancel);
  });
  const next = (queues.get(parent) || Promise.resolve()).then(run);
  queues.set(parent, next);
  return next;
}

// Tutup pertanyaan milik jendela ini (misalnya saat jendela privat dikunci).
function cancelFor(parent) { for (const q of [...open.values()]) if (q.parent === parent) q.finish(null); }
const isAsk = (win) => !!win && [...open.values()].some((q) => q.win === win);

ipcMain.handle('ask:get', (e) => open.get(e.sender.id)?.state || null);
ipcMain.on('ask:done', (e, answer) => open.get(e.sender.id)?.finish(answer));

module.exports = { ask, cancelFor, isAsk };
