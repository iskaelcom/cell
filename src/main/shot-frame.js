// Bingkai screenshot (opsional), mirip carbon.now.sh: latar warna di sekeliling gambar, sudut membulat, bayangan,
// dan bilah jendela dengan tiga titik. Digambar di canvas milik jendela tersembunyi yang langsung ditutup lagi.
const { BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const settings = require('./settings');

// colors: dua ujung gradasi; kosong = latar transparan.
const FRAMES = {
  slate: { name: 'Abu-abu polos', colors: ['#abb8c3', '#abb8c3'] },
  violet: { name: 'Ungu', colors: ['#7b5cf0', '#e463b4'] },
  ocean: { name: 'Biru', colors: ['#2979ff', '#5ce1e6'] },
  sunset: { name: 'Senja', colors: ['#ff5f6d', '#ffc371'] },
  forest: { name: 'Hijau', colors: ['#11998e', '#8fe388'] },
  night: { name: 'Malam', colors: ['#141e30', '#3f5d85'] },
  paper: { name: 'Putih', colors: ['#f5f5f7', '#e6e6ea'] },
  clear: { name: 'Transparan', colors: null },
};
const SIZES = { small: 28, medium: 52, large: 88 };

const HEX = /^#[0-9a-f]{6}$/i;
const valid = (v) => !!v && (Object.hasOwn(FRAMES, v) || HEX.test(v));
const current = () => (valid(settings.get('shotFrame')) ? settings.get('shotFrame') : null);
const sizeKey = () => (Object.hasOwn(SIZES, settings.get('shotFrameSize')) ? settings.get('shotFrameSize') : 'medium');
// Pilihan yang berlaku: dari Pengaturan, atau dari jendela coret (shot-editor.js).
const chosen = () => ({ id: current(), size: sizeKey(), bar: settings.get('shotFrameBar') !== false });
const options = ({ id, size, bar }) => (valid(id) ? { colors: FRAMES[id] ? FRAMES[id].colors : [id, id], pad: SIZES[size] || SIZES.medium, bar: !!bar } : null);

let nextId = 1;
// png: Buffer; scale: piksel gambar per titik layar. Kalau gagal, gambar aslinya yang dikembalikan.
async function apply(png, scale, choice = chosen()) {
  const opts = options(choice);
  if (!opts) return png;
  const win = new BrowserWindow({
    show: false, width: 100, height: 100,
    webPreferences: { preload: path.join(__dirname, '../preload/shot-frame.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  const channel = `frame:done:${nextId++}`;
  let timer;
  try {
    const wc = win.webContents;
    const result = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('waktu habis')), 20_000);
      wc.once('render-process-gone', () => reject(new Error('proses berhenti')));
      ipcMain.on(channel, (e, data) => { if (e.sender === wc) { if (data) resolve(Buffer.from(data)); else reject(new Error('gambar terlalu besar')); } });
    });
    result.catch(() => {}); // ditangani lewat await di bawah
    await win.loadURL('about:blank');
    wc.send('frame:draw', { channel, png, scale, ...opts });
    return await result;
  } catch (e) {
    console.error('[bingkai]', e.message);
    return png;
  } finally {
    clearTimeout(timer);
    ipcMain.removeAllListeners(channel);
    if (!win.isDestroyed()) win.destroy();
  }
}

// Untuk Pengaturan & menu.
const snapshot = () => ({
  ...chosen(), pad: SIZES[sizeKey()],
  list: Object.entries(FRAMES).map(([id, f]) => ({ id, ...f })),
});

module.exports = { FRAMES, SIZES, valid, current, apply, snapshot };
