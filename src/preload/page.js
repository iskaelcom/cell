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

// Halaman mode baca (data:) mengirim kontrolnya lewat event DOM; diteruskan ke Cell.
if (location.protocol === 'data:') {
  document.addEventListener('cell-reader', (e) => {
    const d = e.detail || {};
    ipcRenderer.send('page:reader', { exit: !!d.exit, prefs: d.prefs ? { size: Number(d.prefs.size), font: String(d.prefs.font), theme: String(d.prefs.theme) } : null });
  });
}

// ---- Tombol Picture-in-Picture mengambang di atas video ----
// Muncul di pojok kanan atas video saat kursor di atasnya. Ada di shadow DOM sendiri supaya gaya situs
// tidak mengubah tampilannya. Bisa dimatikan di Pengaturan → Umum → Tampilan.
function setupPipButton() {
  if (!document.pictureInPictureEnabled || !ipcRenderer.sendSync('page:pipButton')) return;
  const { dict } = ipcRenderer.sendSync('i18n:get');
  const tr = (s) => dict[s] ?? s;
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  // Dibangun elemen per elemen (tanpa innerHTML): situs seperti YouTube memakai Trusted Types yang melarang innerHTML.
  const style = document.createElement('style');
  style.textContent = `
    button { position: fixed; z-index: 2147483647; display: flex; align-items: center; gap: 0; height: 30px; padding: 0 8px;
      border: 0; border-radius: 15px; background: rgba(20, 20, 22, 0.72); color: #fff; font: 500 12px -apple-system, sans-serif;
      -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); box-shadow: 0 2px 10px rgba(0,0,0,.3);
      cursor: pointer; opacity: 0; pointer-events: none; transition: opacity .15s, gap .15s; }
    button.show { opacity: 1; pointer-events: auto; }
    button:hover { background: rgba(10, 10, 12, 0.9); gap: 6px; }
    svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linejoin: round; }
    .label { max-width: 0; overflow: hidden; white-space: nowrap; transition: max-width .2s; }
    button:hover .label { max-width: 160px; }`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  const outer = document.createElementNS(NS, 'rect');
  for (const [k, v] of Object.entries({ x: 1.5, y: 3, width: 13, height: 10, rx: 1.5 })) outer.setAttribute(k, v);
  const inner = document.createElementNS(NS, 'rect');
  for (const [k, v] of Object.entries({ x: 8, y: 8, width: 5, height: 3.5, rx: 0.8, fill: 'currentColor' })) inner.setAttribute(k, v);
  svg.append(outer, inner);
  const btn = document.createElement('button');
  btn.type = 'button';
  const label = document.createElement('span');
  label.className = 'label';
  btn.append(svg, label);
  root.append(style, btn);
  let video = null;
  let hideTimer = null;

  const place = () => {
    if (!video) return;
    const r = video.getBoundingClientRect();
    btn.style.top = `${Math.max(8, r.top + 10)}px`;
    btn.style.right = `${Math.max(8, innerWidth - r.right + 10)}px`;
    label.textContent = document.pictureInPictureElement === video ? tr('Kembalikan') : tr('Picture-in-Picture');
  };
  const show = (v) => {
    clearTimeout(hideTimer);
    video = v;
    if (!host.isConnected) document.documentElement.appendChild(host);
    place();
    btn.classList.add('show');
  };
  const hideSoon = () => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { btn.classList.remove('show'); video = null; }, 1200);
  };

  let pending = false;
  addEventListener('mousemove', (e) => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (e.composedPath().includes(host)) { clearTimeout(hideTimer); return; }
      const v = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.tagName === 'VIDEO');
      const big = v && v.getBoundingClientRect().width >= 200 && v.getBoundingClientRect().height >= 120;
      if (big && v.readyState > 0) show(v);
      else if (video) hideSoon();
    });
  }, { passive: true, capture: true });
  addEventListener('scroll', place, { passive: true, capture: true });
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!video) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else { video.disablePictureInPicture = false; await video.requestPictureInPicture(); }
    } catch { /* video tidak mendukung PiP */ }
    place();
  });
}
addEventListener('DOMContentLoaded', setupPipButton);

// ---- Gestur trackpad: geser dua jari ke kanan = mundur, ke kiri = maju ----
// Electron tidak punya "swipe to navigate" bawaan seperti Chrome. Di sini geseran horizontal dijumlahkan;
// kalau melewati ambang dan jari berhenti, Cell mundur/maju. Elemen yang masih bisa digeser ke samping
// (carousel, tabel lebar, peta) didahulukan. Bisa dimatikan di Pengaturan → Umum → Tampilan.
function setupSwipe() {
  if (!ipcRenderer.sendSync('page:swipe', 'enabled')) return;
  const THRESHOLD = 160;  // jumlah deltaX untuk memicu
  const IDLE = 180;       // ms tanpa event = jari berhenti
  let total = 0;
  let timer = null;
  let arrow = null;

  // Bisakah elemen (atau induknya) masih digeser horizontal ke arah ini?
  const canScroll = (target, dx) => {
    for (let el = target; el && el !== document.documentElement; el = el.parentElement) {
      if (el.scrollWidth <= el.clientWidth + 1) continue;
      const ox = getComputedStyle(el).overflowX;
      if (ox !== 'auto' && ox !== 'scroll') continue;
      if (dx < 0 ? el.scrollLeft > 0 : el.scrollLeft + el.clientWidth < el.scrollWidth - 1) return true;
    }
    const doc = document.scrollingElement || document.documentElement;
    return dx < 0 ? doc.scrollLeft > 0 : doc.scrollLeft + innerWidth < doc.scrollWidth - 1;
  };

  // Panah di tepi halaman, membesar mengikuti geseran.
  const drawArrow = (dx) => {
    if (!arrow) {
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      const style = document.createElement('style');
      style.textContent = `div { position: fixed; top: 50%; z-index: 2147483647; width: 44px; height: 44px; margin-top: -22px; border-radius: 50%;
        display: grid; place-items: center; background: rgba(30,30,32,.75); color: #fff; font: 600 22px -apple-system, sans-serif;
        -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); pointer-events: none; transition: background .1s; }
        div.ready { background: #0a84ff; }`;
      const d = document.createElement('div');
      root.append(style, d);
      document.documentElement.appendChild(host);
      arrow = { host, d };
    }
    const back = dx < 0;
    const p = Math.min(1, Math.abs(dx) / THRESHOLD);
    arrow.d.textContent = back ? '‹' : '›';
    arrow.d.style.left = back ? `${-44 + p * 60}px` : '';
    arrow.d.style.right = back ? '' : `${-44 + p * 60}px`;
    arrow.d.style.opacity = String(p);
    arrow.d.classList.toggle('ready', p >= 1);
  };
  const clearArrow = () => { arrow?.host.remove(); arrow = null; };

  addEventListener('wheel', (e) => {
    // Hanya geseran yang dominan horizontal & bukan zoom (⌘/ctrl + geser)
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.5) return;
    if (total === 0 && canScroll(e.target, e.deltaX)) return;
    total += e.deltaX;
    drawArrow(total);
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (Math.abs(total) >= THRESHOLD) ipcRenderer.send('page:swipe', total < 0 ? 'back' : 'forward');
      total = 0;
      clearArrow();
    }, IDLE);
  }, { passive: true, capture: true });
}
addEventListener('DOMContentLoaded', setupSwipe);

addEventListener('DOMContentLoaded', schedule);
addEventListener('load', schedule);
addEventListener('scroll', schedule, { passive: true, capture: true });
addEventListener('resize', schedule, { passive: true });
