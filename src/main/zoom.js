// Zoom per situs: diingat per host (siteZoom), dengan zoom bawaan untuk situs lain (defaultZoom).
// Tab privat membaca zoom yang tersimpan, tapi perubahannya tidak disimpan.
const settings = require('./settings');

// Langkah zoom seperti Chrome (persen).
const STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];

const hostOf = (url) => {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, '') : null; } catch { return null; }
};

const defaultZoom = () => (STEPS.includes(Number(settings.get('defaultZoom'))) ? Number(settings.get('defaultZoom')) : 100);
const siteZooms = () => settings.get('siteZoom') || {};

// Zoom (persen) untuk sebuah alamat.
function percentFor(url) {
  const host = hostOf(url);
  return (host && siteZooms()[host]) || defaultZoom();
}

function save(url, percent) {
  const host = hostOf(url);
  if (!host) return;
  const map = { ...siteZooms() };
  if (percent === defaultZoom()) delete map[host];
  else map[host] = percent;
  settings.set('siteZoom', map);
}

// Terapkan zoom yang tersimpan ke tab (dipanggil setiap kali tab berpindah alamat).
function apply(wc, url) {
  wc.setZoomFactor(percentFor(url) / 100);
}

// step: +1 / -1 (langkah berikutnya), 0 (kembali ke bawaan). persist: simpan (false untuk tab privat).
function change(wc, url, step, persist = true) {
  const current = Math.round(wc.getZoomFactor() * 100);
  let next;
  if (step === 0) next = defaultZoom();
  else if (step > 0) next = STEPS.find((s) => s > current) ?? STEPS.at(-1);
  else next = [...STEPS].reverse().find((s) => s < current) ?? STEPS[0];
  wc.setZoomFactor(next / 100);
  if (persist) save(url, next);
  return next;
}

module.exports = { STEPS, hostOf, defaultZoom, siteZooms, percentFor, apply, change };
