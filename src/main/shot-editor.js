// Coret, samarkan & beri bingkai screenshot: jendela kecil di atas jendela Cell, dibuka dari thumbnail screenshot.
// Hasilnya menggantikan file screenshot itu (bagian yang disamarkan tidak tertinggal di file lama) dan disalin.
const { BrowserWindow, ClipboardItem, clipboard, dialog, ipcMain, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const shotFrame = require('./shot-frame');
const { t } = require('./i18n');

const editors = new Map(); // webContents id → { win, file, original, dirty }

// original: { png, scale } tanpa bingkai. Coretan digambar di sini, bingkainya dipasang saat disimpan.
function open(parent, file, original) {
  const area = screen.getDisplayMatching(parent.getBounds()).workArea;
  const win = new BrowserWindow({
    parent, show: false, width: Math.min(1040, area.width - 60), height: Math.min(800, area.height - 60), minWidth: 640, minHeight: 400,
    title: t('Coret screenshot'), autoHideMenuBar: true, fullscreenable: false, minimizable: false, backgroundColor: '#2b2b2e',
    webPreferences: { preload: path.join(__dirname, '../preload/shot-edit.js'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  const wc = win.webContents;
  const id = wc.id;
  const ed = { win, file, original, dirty: false };
  editors.set(id, ed);
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  // Coretan yang belum disimpan: tanya dulu. Berlaku juga kalau jendela Cell-nya yang ditutup.
  const guard = (e) => {
    if (e.defaultPrevented || !ed.dirty || win.isDestroyed()) return;
    const answer = dialog.showMessageBoxSync(win, {
      type: 'warning', buttons: [t('Buang'), t('Batal')], defaultId: 1, cancelId: 1,
      message: t('Buang coretan ini?'), detail: t('Screenshot aslinya tetap ada.'),
    });
    if (answer === 0) ed.dirty = false; else e.preventDefault();
  };
  win.on('close', guard);
  parent.on('close', guard);
  win.on('closed', () => { editors.delete(id); if (!parent.isDestroyed()) parent.removeListener('close', guard); });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, '../renderer/shot-edit.html'));
  return win;
}

const isEditor = (win) => !!win && [...editors.values()].some((e) => e.win === win);

ipcMain.handle('se:load', (e) => {
  const ed = editors.get(e.sender.id);
  if (!ed) return null;
  const { id, size, bar, list } = shotFrame.snapshot();
  return { ...ed.original, frame: { id, size, bar }, frames: list.map((f) => ({ ...f, name: t(f.name) })), pads: shotFrame.SIZES };
});
ipcMain.on('se:dirty', (e, dirty) => { const ed = editors.get(e.sender.id); if (ed) ed.dirty = !!dirty; });
ipcMain.on('se:close', (e) => editors.get(e.sender.id)?.win.close());
// Ditulis ke file sementara dulu: kalau gagal di tengah, screenshot aslinya tidak rusak.
// frame: { id, size, bar } hanya untuk gambar ini; Pengaturan tidak berubah.
ipcMain.handle('se:save', async (e, data, frame) => {
  const ed = editors.get(e.sender.id);
  if (!ed || !data?.byteLength) return false;
  const inner = Buffer.from(data);
  const framed = shotFrame.valid(frame?.id);
  const png = framed ? await shotFrame.apply(inner, ed.original.scale, frame) : inner;
  if (framed && png === inner) throw new Error('bingkai gagal');
  const tmp = `${ed.file}.tmp`;
  try { fs.writeFileSync(tmp, png); fs.renameSync(tmp, ed.file); } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
  ed.dirty = false;
  try { await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]); } catch { /* file tetap tersimpan */ }
  if (!ed.win.isDestroyed()) ed.win.close();
  return true;
});

module.exports = { open, isEditor };
