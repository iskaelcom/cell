// Blokir putar otomatis (opsional): video & audio bersuara baru berjalan setelah halamannya diklik, lewat kebijakan
// putar otomatis bawaan Chromium (berlaku juga di iframe). Kebijakan itu ditetapkan saat tab dibuat, jadi situs yang
// dikecualikan dibuka dengan menandai halamannya "sudah diklik" begitu dimuat.
const { session, webFrameMain } = require('electron');
const settings = require('./settings');
const { site } = require('./site');

const enabled = () => settings.get('blockAutoplay') === true;
const prefs = () => (enabled() ? { autoplayPolicy: 'document-user-activation-required' } : {});

const siteOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? site(u.hostname) : null; } catch { return null; } };
const sites = () => settings.get('autoplaySites') || [];
const temporary = new WeakMap(); // session privat → Set situs (tidak disimpan)

function allowed(url, ses) {
  const s = siteOf(url);
  return !!s && (sites().includes(s) || !!temporary.get(ses)?.has(s));
}

function setAllowed(url, on, ses = session.defaultSession) {
  const s = siteOf(url);
  if (!s) return;
  if (ses !== session.defaultSession) {
    if (!temporary.has(ses)) temporary.set(ses, new Set());
    if (on) temporary.get(ses).add(s); else temporary.get(ses).delete(s);
    return;
  }
  settings.set('autoplaySites', on ? [...new Set([...sites(), s])].sort() : sites().filter((x) => x !== s));
}

// Dipanggil saat webContents baru dibuat dengan prefs() di atas.
function watch(wc) {
  if (!enabled()) return;
  wc.on('did-frame-navigate', (_e, _url, _code, _status, _main, processId, routingId) => {
    if (enabled() && !allowed(wc.getURL(), wc.session)) return;
    webFrameMain.fromId(processId, routingId)?.executeJavaScript('0', true).catch(() => {});
  });
}

// Sandbox privat dilepas: izin sementaranya ikut hilang.
const forget = (ses) => temporary.delete(ses);

module.exports = { forget, enabled, prefs, allowed, setAllowed, sites, siteOf, watch };
