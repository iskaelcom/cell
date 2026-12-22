// Preload untuk tab web. Satu-satunya tugas: laporkan warna bagian atas halaman
// (saat dimuat dan saat di-scroll) supaya warna toolbar bisa mengikuti.
// Tidak ada apa pun yang dibuka ke halaman (tidak memakai contextBridge).
const { ipcRenderer, webFrame } = require('electron');

// ---- Iklan video YouTube (tingkat Sedang ke atas) ----
// Meniru scriptlet "json-prune" uBlock: buang data iklan dari respons pemutar sebelum dibaca YouTube.
// Hanya di youtube.com, dan hanya kalau pemblokir di situs ini tidak Mati/Ringan (ditanya ke Cell).
const YT_AD_FIX = `(() => {
  const KEYS = ['adPlacements', 'adSlots', 'playerAds', 'adBreakHeartbeatParams'];
  const clean = (o) => {
    if (!o || typeof o !== 'object') return o;
    for (const k of KEYS) if (k in o) delete o[k];
    if (o.playerResponse && typeof o.playerResponse === 'object') clean(o.playerResponse);
    return o;
  };
  const parse = JSON.parse;
  JSON.parse = function (...args) { return clean(parse.apply(this, args)); };
  const json = Response.prototype.json;
  Response.prototype.json = function (...args) { return json.apply(this, args).then(clean); };
  let initial;
  Object.defineProperty(window, 'ytInitialPlayerResponse', {
    configurable: true,
    get: () => initial,
    set: (v) => { initial = clean(v); },
  });
})();`;
if (/(^|\.)youtube\.com$/.test(location.hostname) && ipcRenderer.sendSync('page:ytAdFix', location.href)) {
  webFrame.executeJavaScript(YT_AD_FIX);
}

const solid = (c) => c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c);

function topColor() {
  const page = [document.body, document.documentElement];
  // Elemen nyata di beberapa titik paling atas (margin tipis di atas header diabaikan).
  for (const y of [1, 8, 16]) {
    for (let e = document.elementFromPoint(innerWidth / 2, y); e && !page.includes(e); e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (solid(c)) return c;
    }
  }
  for (const e of page) {
    const c = e && getComputedStyle(e).backgroundColor;
    if (solid(c)) return c;
  }
  return 'rgb(255, 255, 255)';
}

let last = null;
let timer = null;
function report() {
  timer = null;
  if (!document.body) return;
  ipcRenderer.send('page:scrolled'); // untuk latar toolbar buram (potongan atas halaman)
  const color = topColor();
  if (color !== last) {
    last = color;
    ipcRenderer.send('page:topColor', color);
  }
}
// Paling banyak ±10x per detik selama scroll.
function schedule() {
  if (!timer) timer = setTimeout(report, 90);
}

addEventListener('DOMContentLoaded', schedule);
addEventListener('load', schedule);
addEventListener('scroll', schedule, { passive: true, capture: true });
addEventListener('resize', schedule, { passive: true });
