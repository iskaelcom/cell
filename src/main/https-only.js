// Mode HTTPS saja (opsional, Pengaturan → Privasi): halaman http:// dibuka lewat https://.
// Kalau versi https-nya gagal, tab menampilkan peringatan dengan pilihan "Tetap buka (tidak aman)".
// Pengecualian ("tetap buka") berlaku per situs sampai Cell ditutup, terpisah untuk tiap sandbox privat.
const settings = require('./settings');

const enabled = () => settings.get('httpsOnly') !== false;
const allowed = new WeakMap(); // session → Set(host) yang boleh tetap http
const upgraded = new Map(); // webContents id → alamat http asli (menunggu hasil versi https)

// Alamat lokal & jaringan rumah tidak punya sertifikat: jangan dinaikkan.
function isLocal(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.home.arpa') || h === '::1') return true;
  if (h.includes(':')) {
    // IPv6: hanya alamat jaringan lokal (fc00::/7, fe80::/10) dan alamat IPv4 lokal yang ditulis sebagai IPv6 (::ffff:c0a8:101).
    const v4 = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (v4) { const [a, b] = [parseInt(v4[1], 16), parseInt(v4[2], 16)]; return isLocal(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`); }
    return /^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h);
  }
  const ip = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!ip) return !h.includes('.'); // nama tanpa titik (mis. "router") = jaringan lokal
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

// Dipanggil dari onBeforeRequest (halaman utama): alamat https pengganti, atau null.
function upgrade(details, ses) {
  if (!enabled() || details.resourceType !== 'mainFrame') return null;
  let u;
  try { u = new URL(details.url); } catch { return null; }
  if (u.protocol !== 'http:' || isLocal(u.hostname) || allowed.get(ses)?.has(u.hostname)) return null;
  if (details.webContentsId != null) upgraded.set(details.webContentsId, details.url);
  u.protocol = 'https:';
  if (u.port === '80') u.port = '';
  return u.toString();
}

// Halaman berhasil dimuat: lupakan catatan peningkatan.
function done(wcId) {
  upgraded.delete(wcId);
}

// Halaman utama gagal dimuat: kalau itu versi https hasil peningkatan, kembalikan alamat http aslinya.
function failed(wcId, failedUrl) {
  const httpUrl = upgraded.get(wcId);
  if (!httpUrl) return null;
  let a, b;
  try { a = new URL(httpUrl); b = new URL(failedUrl); } catch { return null; }
  if (b.protocol !== 'https:' || a.hostname !== b.hostname) return null;
  upgraded.delete(wcId);
  return httpUrl;
}

// "Tetap buka": situs ini boleh http di session ini sampai Cell ditutup.
function allow(url, ses) {
  let host;
  try { host = new URL(url).hostname; } catch { return; }
  if (!allowed.has(ses)) allowed.set(ses, new Set());
  allowed.get(ses).add(host);
}

module.exports = { enabled, upgrade, done, failed, allow, isLocal };
