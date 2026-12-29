// Versi arsip (Wayback Machine) untuk halaman yang sudah hilang. Alamatnya baru dikirim ke sana setelah pengguna mengklik.
const { t } = require('./i18n');

const GONE = new Set([404, 410]);
// Server tidak ditemukan, menolak, atau tidak menjawab.
const DEAD = new Set([-105, -102, -118, -7, -137, -109]);

// Hanya situs umum: alamat jaringan lokal tidak ada di arsip dan tidak perlu diketahui pihak lain.
function isPublic(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  return /^https?:$/.test(u.protocol) && !u.port && !u.username && /\.[a-z][a-z0-9-]+$/i.test(u.hostname)
    && !/\.(local|localhost|internal|lan|home|test|example|invalid|onion)$/i.test(u.hostname) && u.hostname !== 'web.archive.org';
}
const urlFor = (url) => `https://web.archive.org/web/${url}`;

const archiveMethods = {
  canArchive(tab = this.active) { return !!tab && !tab.internal && isPublic(tab.url); },
  openArchive(tab = this.active) {
    if (!this.canArchive(tab)) { this.flash(t('Halaman ini tidak punya versi arsip'), true); return; }
    tab.view.webContents.loadURL(urlFor(tab.url)).catch(() => {});
  },
};

module.exports = { archiveMethods, isPublic, urlFor, isGone: (url, code) => GONE.has(code) && isPublic(url), isDead: (url, code) => DEAD.has(code) && isPublic(url) };
