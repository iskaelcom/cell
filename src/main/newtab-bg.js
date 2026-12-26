// Latar tab baru (opsional, bawaan polos): warna, gradasi, atau gambar dari komputer.
// Gambar dikecilkan oleh halaman pemanggil (renderer/nt-bg.js), lalu salinannya disimpan di folder data Cell;
// file aslinya tidak disentuh. Selama polos, tidak ada gambar yang dimuat.
const { app, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { execFile } = require('child_process');
const settings = require('./settings');
const { t } = require('./i18n');

const TYPES = ['none', 'color', 'gradient', 'image'];
const COLORS = ['#1f2937', '#1e3a5f', '#14532d', '#4c1d95', '#dbeafe', '#dcfce7', '#fce7f3'];
const GRADIENTS = [
  { id: 'dawn', name: 'Fajar', from: '#ffd3a5', to: '#fd6585' },
  { id: 'dusk', name: 'Senja', from: '#42275a', to: '#c0607a' },
  { id: 'ocean', name: 'Laut', from: '#0f4c75', to: '#2193b0' },
  { id: 'forest', name: 'Hutan', from: '#134e5e', to: '#4f9d69' },
  { id: 'night', name: 'Malam', from: '#0f2027', to: '#2c5364' },
  { id: 'aurora', name: 'Aurora', from: '#1d2671', to: '#a83279' },
  { id: 'sky', name: 'Langit', from: '#e0f2fe', to: '#a5c8f5' },
  { id: 'peach', name: 'Persik', from: '#fff1eb', to: '#f9c5bd' },
];
const HEX = /^#[0-9a-f]{6}$/i;
const FILE = /^newtab-bg-\d+\.jpg$/;
const MAX_INPUT = 80 * 1024 * 1024;
const MAX_SAVED = 12 * 1024 * 1024;
const EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'bmp', ...(process.platform === 'darwin' ? ['heic', 'heif', 'tif', 'tiff'] : [])];

const dir = () => app.getPath('userData');
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

// Pengaturan tersimpan yang sudah dibersihkan. Gambar yang filenya hilang dianggap tidak ada.
function saved() {
  const s = settings.get('newtabBg') || {};
  const image = FILE.test(s.image || '') && fs.existsSync(path.join(dir(), s.image)) ? s.image : null;
  const type = TYPES.includes(s.type) ? s.type : 'none';
  return {
    type: type === 'image' && !image ? 'none' : type,
    color: HEX.test(s.color || '') ? s.color.toLowerCase() : COLORS[0],
    gradient: GRADIENTS.some((g) => g.id === s.gradient) ? s.gradient : GRADIENTS[0].id,
    image,
    base: HEX.test(s.base || '') ? s.base : '#333333', // warna rata-rata gambar: tampil selama gambarnya dimuat
  };
}

// Untuk halaman tab baru & Pengaturan. paint: cara menggambarnya (null = polos).
function get() {
  const s = saved();
  const css = (g) => `linear-gradient(135deg, ${g.from}, ${g.to})`;
  let paint = null;
  if (s.type === 'color') paint = { background: s.color, dark: luminance(s.color) < 0.6 };
  if (s.type === 'gradient') {
    const g = GRADIENTS.find((x) => x.id === s.gradient);
    paint = { background: css(g), dark: (luminance(g.from) + luminance(g.to)) / 2 < 0.68 };
  }
  // Teks di atas gambar selalu putih; makin terang gambarnya, makin digelapkan supaya tetap terbaca.
  const image = s.image ? pathToFileURL(path.join(dir(), s.image)).href : null;
  if (s.type === 'image') paint = { image, base: s.base, shade: +(0.15 + 0.35 * luminance(s.base)).toFixed(2), dark: true };
  return {
    type: s.type, color: s.color, gradient: s.gradient, hasImage: !!image, image, paint,
    colors: COLORS, gradients: GRADIENTS.map((g) => ({ id: g.id, name: t(g.name), css: css(g) })),
  };
}

function set(patch) {
  const next = saved();
  if (patch?.type === 'image' && !next.image) return;
  if (TYPES.includes(patch?.type)) next.type = patch.type;
  if (HEX.test(patch?.color || '')) next.color = patch.color.toLowerCase();
  if (GRADIENTS.some((g) => g.id === patch?.gradient)) next.gradient = patch.gradient;
  settings.set('newtabBg', next);
}

function cleanFiles(keep) {
  let names = [];
  try { names = fs.readdirSync(dir()); } catch { /* abaikan */ }
  for (const f of names) if (FILE.test(f) && f !== keep) try { fs.unlinkSync(path.join(dir(), f)); } catch { /* abaikan */ }
}

// HEIC/TIFF tidak dikenal Chromium: diubah ke JPEG dulu lewat sips bawaan macOS.
async function readImage(file) {
  if (fs.statSync(file).size > MAX_INPUT) throw new Error('terlalu besar');
  if (process.platform !== 'darwin' || !/\.(heic|heif|tiff?)$/i.test(file)) return fs.promises.readFile(file);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cell-bg-'));
  try {
    const out = path.join(tmp, 'gambar.jpg');
    await new Promise((resolve, reject) => execFile('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', file, '--out', out], { timeout: 30000 }, (e) => (e ? reject(e) : resolve())));
    return await fs.promises.readFile(out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

const windowNow = () => BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
function showError() {
  dialog.showMessageBox(windowNow(), { type: 'warning', message: t('Gambar ini tidak bisa dipakai'), detail: t('Coba file JPG atau PNG lain (maksimal 80 MB).'), buttons: ['OK'] });
}

// Pilih file: isinya dikirim ke halaman pemanggil untuk dikecilkan. null = batal atau gagal.
async function pick() {
  const { canceled, filePaths } = await dialog.showOpenDialog(windowNow(), {
    title: t('Pilih gambar latar'), buttonLabel: t('Pilih'), filters: [{ name: t('Gambar'), extensions: EXTENSIONS }], properties: ['openFile'],
  });
  if (canceled || !filePaths[0]) return null;
  try { return await readImage(filePaths[0]); } catch (e) { console.error('[latar tab baru]', e.message); showError(); return null; }
}

const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
function store(bytes) {
  const buf = Buffer.from(bytes || []);
  if (!isJpeg(buf) || buf.length > MAX_SAVED) return null;
  const name = `newtab-bg-${Date.now()}.jpg`;
  fs.writeFileSync(path.join(dir(), name), buf);
  return name;
}

// Hasil pengecilan dari halaman (null = gambarnya tidak bisa dibaca).
function save(result) {
  let name = null;
  try { name = store(result?.bytes); } catch (e) { console.error('[latar tab baru]', e.message); }
  if (!name) { showError(); return; }
  settings.set('newtabBg', { ...saved(), type: 'image', image: name, base: HEX.test(result.base || '') ? result.base : '#333333' });
  cleanFiles(name);
}

function remove() {
  settings.set('newtabBg', { ...saved(), type: 'none', image: null });
  cleanFiles(null);
}

// ---- Backup: gambar ikut sebagai base64 ----
function backup() {
  const { image } = saved();
  try { return image ? fs.readFileSync(path.join(dir(), image)).toString('base64') : null; } catch { return null; }
}
// Mengembalikan nama file gambar yang dipulihkan (atau null), untuk dicatat di pengaturan.
function fromBackup(data) {
  let name = null;
  try { name = typeof data === 'string' ? store(Buffer.from(data, 'base64')) : null; } catch { /* tanpa gambar */ }
  cleanFiles(name);
  return name;
}

module.exports = { get, set, pick, save, remove, backup, fromBackup };
