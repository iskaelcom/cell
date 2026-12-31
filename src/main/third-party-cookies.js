// Cookie pihak ketiga: situs yang ditanam di halaman (komentar, login, video) tidak dikirimi cookie-nya, kecuali di halaman
// yang diizinkan pengguna dari popup perisai. Izinnya milik situs halamannya, bukan situs yang ditanam.
const { session } = require('electron');
const settings = require('./settings');
const { site } = require('./site');

const siteOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? site(u.hostname) : null; } catch { return null; } };
const sites = () => settings.get('cookieSites') || [];
const temporary = new WeakMap(); // session privat → Set situs (tidak disimpan)

// Tab privat hanya memakai izinnya sendiri, supaya izin tersimpan tidak membuka pelacakan di sana.
function allowed(url, ses = session.defaultSession) {
  const s = siteOf(url);
  if (!s) return false;
  return ses === session.defaultSession ? sites().includes(s) : !!temporary.get(ses)?.has(s);
}

function setAllowed(url, on, ses = session.defaultSession) {
  const s = siteOf(url);
  if (!s) return;
  if (ses !== session.defaultSession) {
    if (!temporary.has(ses)) temporary.set(ses, new Set());
    if (on) temporary.get(ses).add(s); else temporary.get(ses).delete(s);
    return;
  }
  settings.set('cookieSites', on ? [...new Set([...sites(), s])].sort() : sites().filter((x) => x !== s));
}

// true = cookie untuk permintaan ini jangan dikirim.
function strips(url, top, ses) {
  try { return site(new URL(url).hostname) !== site(new URL(top).hostname) && !allowed(top, ses); } catch { return false; } // alamat tidak sah: biarkan
}

const forget = (ses) => temporary.delete(ses);

module.exports = { forget, allowed, setAllowed, sites, strips };
