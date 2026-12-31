// Lanjut dari posisi terakhir (opsional, Pengaturan → Tab & Jendela): artikel panjang dibuka lagi di tempat terakhir dibaca.
// Disimpan per halaman di reading-spots.json: awal paragraf yang sedang dibaca + posisinya. Tidak dipakai di tab privat.
const settings = require('./settings');
const history = require('./history');
const highlights = require('./highlights');
const { siteOf } = require('./site-data');

const MAX = 500;
const KEEP = 90 * 24 * 3600 * 1000;
let spots = null; // { alamat: { text, offset, ratio, at } }
let timer = null;

const enabled = () => settings.get('resumeReading') === true;
const load = () => (spots ??= settings.read('reading-spots.json') || {});
function flush() { clearTimeout(timer); timer = null; if (spots) settings.write('reading-spots.json', spots); }
const saveSoon = () => { timer ??= setTimeout(flush, 2000); };

// Halaman depan situs selalu berganti isi: tidak diingat.
function keyOf(url) {
  const key = highlights.keyOf(url);
  return key && new URL(key).pathname !== '/' ? key : null;
}

function get(url) {
  const s = enabled() && load()[keyOf(url)];
  return s && Date.now() - s.at < KEEP ? { text: s.text, offset: s.offset, ratio: s.ratio } : null;
}

// spot null: sudah selesai dibaca, atau kembali ke awal.
function set(url, spot) {
  const key = enabled() && keyOf(url);
  if (!key) return;
  const all = load();
  if (!spot) { if (!all[key]) return; delete all[key]; saveSoon(); return; }
  all[key] = { text: String(spot.text || '').slice(0, 80), offset: Number(spot.offset) || 0, ratio: Math.min(1, Math.max(0, Number(spot.ratio) || 0)), at: Date.now() };
  const keys = Object.keys(all);
  if (keys.length > MAX) keys.sort((a, b) => all[a].at - all[b].at).slice(0, keys.length - MAX).forEach((k) => delete all[k]);
  saveSoon();
}

function forget(match) {
  const keys = Object.keys(load()).filter(match);
  if (!keys.length) return;
  for (const k of keys) delete spots[k];
  flush();
}
const removeSite = (site) => forget((k) => siteOf(k) === site);
history.events.on('removed', (urls) => { const gone = new Set(urls.map(keyOf)); forget((k) => gone.has(k)); });
history.events.on('cleared', () => { if (Object.keys(load()).length) { spots = {}; flush(); } });

// ---- Di dalam halaman (dunia terisolasi) ----
function pageScript(spot, words) {
  if (window.__cellSpot) return;
  window.__cellSpot = true;
  const doc = document.scrollingElement || document.documentElement;
  const blocks = () => document.querySelectorAll('p,h1,h2,h3,h4,li,blockquote,pre');
  const textOf = (e) => e.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
  const room = () => doc.scrollHeight - innerHeight;

  // Baru mulai atau sudah di akhir: null (tidak perlu diingat).
  function here() {
    if (doc.scrollHeight < innerHeight * 3 || scrollY < innerHeight * 0.8 || scrollY > room() - innerHeight * 0.5) return null;
    const ratio = scrollY / room();
    for (const e of blocks()) {
      const r = e.getBoundingClientRect();
      if (r.height && r.bottom > 80 && r.top < innerHeight) { const text = textOf(e); if (text.length >= 20) return { text, offset: r.top, ratio }; }
    }
    return { text: '', offset: 0, ratio };
  }
  let timer = null;
  addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(() => cellSend('spot', here()), 400); }, { passive: true });

  // Dibuka baru saja (bukan muat ulang atau tombol Kembali: posisinya sudah diatur Chromium).
  if (!spot || scrollY > 50 || performance.getEntriesByType('navigation')[0]?.type !== 'navigate') return;
  let touched = false;
  const touch = () => { touched = true; };
  for (const type of ['wheel', 'keydown', 'pointerdown', 'touchstart']) addEventListener(type, touch, { passive: true, capture: true, once: true });
  const go = () => {
    const e = spot.text && [...blocks()].find((x) => textOf(x) === spot.text);
    const top = e ? scrollY + e.getBoundingClientRect().top - spot.offset : spot.ratio * room();
    if (top > innerHeight * 0.5) scrollTo({ top, behavior: 'instant' });
  };
  go();
  if (document.readyState !== 'complete') addEventListener('load', () => { if (!touched) go(); }, { once: true }); // gambar di atasnya bisa mengubah tinggi halaman
  if (scrollY < 50) return;

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  const css = new CSSStyleSheet();
  css.replaceSync(`div{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;display:flex;align-items:center;gap:12px;padding:8px 8px 8px 18px;border-radius:20px;background:rgba(30,30,32,.94);color:#fff;font:500 13px -apple-system,'Segoe UI',sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3)}
    button{height:26px;padding:0 12px;border:0;border-radius:13px;background:rgba(255,255,255,.18);color:inherit;font:inherit;cursor:pointer}button:hover{background:rgba(255,255,255,.28)}`);
  root.adoptedStyleSheets = [css];
  const box = document.createElement('div');
  const button = document.createElement('button');
  button.textContent = words.top;
  button.onclick = () => { touched = true; host.remove(); scrollTo({ top: 0, behavior: 'instant' }); };
  box.append(words.resumed, button);
  root.append(box);
  document.documentElement.append(host);
  setTimeout(() => host.remove(), 6000);
}
const script = (spot, words) => `(${pageScript})(${JSON.stringify(spot)}, ${JSON.stringify(words)})`;

module.exports = { enabled, get, set, flush, removeSite, script };
