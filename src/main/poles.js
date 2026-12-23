// Poles (Inggris: Polish) — opsional: ubah tampilan per situs. Mode gelap paksa, warna tautan, font,
// sembunyikan elemen, dan CSS sendiri. Disimpan di poles.json (per situs, misalnya "kompas.com"),
// diterapkan sebagai CSS pengguna setiap halaman situs itu dimuat.
const { EventEmitter } = require('events');
const settings = require('./settings');
const { site } = require('./site');

const events = new EventEmitter(); // 'changed' (siteKey)
let data = null;
const load = () => (data ??= settings.read('poles.json') || {});
const save = () => settings.write('poles.json', load());

const enabled = () => settings.get('poles') === true;
const siteOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? site(u.hostname) : null; } catch { return null; } };

const FONTS = {
  sans: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif',
  serif: 'Charter, Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, Menlo, monospace',
};
// Nuansa: suasana warna halaman. Gelap & Gelap Hangat membalik warna (gambar/video dibalik lagi supaya asli).
const TONES = {
  dark: { invert: true, filter: 'invert(0.92) hue-rotate(180deg)' },
  darkWarm: { invert: true, filter: 'invert(0.9) hue-rotate(180deg) sepia(0.25) saturate(1.1)' },
  sepia: { filter: 'sepia(0.45) saturate(0.9) contrast(0.95) brightness(0.98)', bg: '#f4ecd8' },
  warm: { filter: 'sepia(0.22) saturate(1.15) hue-rotate(-8deg) brightness(0.97)' },
  dim: { filter: 'brightness(0.82) contrast(0.95)' },
  gray: { filter: 'grayscale(1)' },
  custom: { custom: true }, // warna latar & teks pilihan sendiri (color wheel)
};
const EMPTY = { tone: null, customBg: '#1f2a24', customFg: '#e6efe8', link: null, font: null, hide: [], css: '' };
const HEX = /^#[0-9a-f]{6}$/i;

function get(siteKey) {
  const raw = load()[siteKey] || {};
  // Data lama: dark: true → nuansa Gelap.
  const tone = TONES[raw.tone] ? raw.tone : raw.dark ? 'dark' : null;
  return { ...EMPTY, ...raw, tone, hide: [...(raw.hide || [])] };
}
const isEmpty = (p) => !p.tone && !p.link && !p.font && !p.hide.length && !p.css.trim();

// Simpan sebagian (patch) untuk satu situs. Situs tanpa poles dihapus dari file.
function update(siteKey, patch) {
  if (!siteKey) return;
  const next = get(siteKey);
  if ('tone' in patch) next.tone = TONES[patch.tone] ? patch.tone : null;
  if (HEX.test(patch.customBg || '')) next.customBg = patch.customBg.toLowerCase();
  if (HEX.test(patch.customFg || '')) next.customFg = patch.customFg.toLowerCase();
  delete next.dark;
  if ('link' in patch) next.link = /^#[0-9a-f]{6}$/i.test(patch.link || '') ? patch.link.toLowerCase() : null;
  if ('font' in patch) next.font = FONTS[patch.font] ? patch.font : null;
  if ('css' in patch) next.css = String(patch.css || '').slice(0, 20000);
  if (patch.addHide) next.hide = [...new Set([...next.hide, String(patch.addHide).slice(0, 500)])].slice(0, 100);
  if ('removeHide' in patch) next.hide = next.hide.filter((s) => s !== patch.removeHide);
  const all = load();
  if (isEmpty(next)) delete all[siteKey]; else all[siteKey] = next;
  save();
  events.emit('changed', siteKey);
}
function reset(siteKey) { delete load()[siteKey]; save(); events.emit('changed', siteKey); }
// Hapus semua data Poles (semua situs).
function resetAll() { data = {}; save(); events.emit('changed', '*'); }
const sites = () => Object.keys(load()).sort();

// CSS untuk satu situs (string kosong = tidak ada).
function cssFor(siteKey) {
  if (!siteKey || !load()[siteKey]) return '';
  const p = get(siteKey);
  const out = [];
  const tone = TONES[p.tone];
  if (tone?.custom) {
    // Nuansa sendiri: latar halaman diganti di sini; warna elemen dipetakan ulang oleh TONE_SCRIPT
    // (jaraknya dari latar asli dipertahankan, jadi garis & kotak tipis tetap terlihat).
    const bg = HEX.test(p.customBg) ? p.customBg : EMPTY.customBg;
    out.push(`html, body { background-color: ${bg} !important; }`);
  } else if (tone) {
    out.push(`html { background: ${tone.bg || '#fff'} !important; filter: ${tone.filter} !important; min-height: 100%; }`);
    // Nuansa gelap membalik warna: balik lagi gambar & video supaya warnanya asli.
    if (tone.invert) out.push('img, video, picture, canvas, iframe, embed, object, svg image, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }');
  }
  if (p.link) out.push(`a, a * { color: ${p.link} !important; } ::selection { background: ${p.link}55 !important; }`);
  if (p.font) out.push(`body, body *:not(code):not(pre):not(kbd):not(samp):not([class*="icon"]):not([class*="Icon"]):not(i) { font-family: ${FONTS[p.font]} !important; }`);
  if (p.hide.length) out.push(`${p.hide.join(',\n')} { display: none !important; }`);
  if (p.css.trim()) out.push(p.css);
  return out.join('\n');
}

// Pemetaan warna untuk nuansa Sendiri, dijalankan di isolated world (tidak tercampur skrip situs).
// Warna netral (abu-abu/hitam/putih) dipetakan menurut jaraknya dari latar asli halaman:
// jarak 0 → latar nuansa, jarak maksimum → teks nuansa. Warna mencolok & gambar dibiarkan.
// P = null → kembalikan semua warna asli.
const TONE_SCRIPT = String.raw`(() => {
  const P = window.__cellToneP; // parameter dari Cell (variabel global, supaya skrip bisa dijalankan berkali-kali)
  const S = window.__cellTone || (window.__cellTone = { orig: new Map(), obs: null, base: null });
  // Kembalikan dulu warna asli (dari pemetaan sebelumnya).
  S.obs?.disconnect(); S.obs = null;
  for (const [el, props] of S.orig) for (const [k, v] of Object.entries(props)) { if (v[0]) el.style.setProperty(k, v[0], v[1]); else el.style.removeProperty(k); }
  S.orig.clear();
  if (!P) return 'reset';
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const BG = hex(P.bg), FG = hex(P.fg);
  const parse = (s) => { const m = String(s).match(/[\d.]+/g); if (!m || m.length < 3) return null; return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1]; };
  const lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const sat = (c) => { const mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx ? (mx - mn) / mx : 0; };
  // Latar asli halaman (sekali per halaman, sebelum diubah).
  if (!S.base) {
    let b = null;
    for (const el of [document.body, document.documentElement]) { const c = el && parse(getComputedStyle(el).backgroundColor); if (c && c[3] > 0.5) { b = c; break; } }
    S.base = b || [255, 255, 255, 1];
  }
  const L0 = lum(S.base);
  const span = Math.max(L0, 1 - L0) || 1;
  // isText: teks tidak boleh tenggelam ke latar → jaraknya minimal 0,6 ke arah warna teks nuansa.
  function map(c, isText) {
    if (!c || c[3] === 0) return null;
    if (sat(c) > 0.28 && Math.abs(c[0] - c[2]) > 25) return null; // warna mencolok: biarkan
    let t = Math.min(1, Math.abs(lum(c) - L0) / span);
    if (isText) t = Math.max(t, 0.6);
    const m = BG.map((v, i) => Math.round(v + (FG[i] - v) * t));
    return 'rgba(' + m[0] + ',' + m[1] + ',' + m[2] + ',' + c[3] + ')';
  }
  const PROPS = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color'];
  const SKIP = /^(IMG|VIDEO|CANVAS|IFRAME|PICTURE|SOURCE|svg|path|g|use|EMBED|OBJECT)$/;
  // Baca semua warna asli dulu, baru ditulis (supaya warna yang diwariskan tidak dipetakan dua kali).
  // initial: pemrosesan pertama — semua warna asli dibaca sebelum ada yang ditulis, jadi tidak ada yang dilewati.
  // Elemen yang muncul belakangan: warna yang sama dengan induk (sudah dipetakan) = warisan, dilewati.
  function process(list, initial) {
    const plan = [];
    for (const el of list) {
      if (!el.isConnected || SKIP.test(el.tagName) || el.closest('svg') || S.orig.has(el)) continue;
      const cs = getComputedStyle(el);
      const parent = el.parentElement && getComputedStyle(el.parentElement).color;
      const sets = [];
      for (const prop of PROPS) {
        const v = cs.getPropertyValue(prop);
        if (!initial && prop === 'color' && v === parent) continue; // diwariskan dari induk yang sudah dipetakan
        if (prop.startsWith('border') && cs.getPropertyValue(prop.replace('color', 'width')) === '0px') continue;
        if (prop === 'outline-color' && cs.outlineStyle === 'none') continue;
        const m = map(parse(v), prop === 'color');
        if (m) sets.push([prop, m]);
      }
      if (sets.length) plan.push([el, sets]);
    }
    for (const [el, sets] of plan) {
      const saved = {};
      for (const [prop, m] of sets) { saved[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]; el.style.setProperty(prop, m, 'important'); }
      S.orig.set(el, saved);
    }
  }
  if (P.link) { /* warna tautan dari Poles diterapkan lewat CSS, jangan dipetakan */ }
  process([document.body, ...document.body.querySelectorAll('*')].slice(0, 20000), true);
  // Halaman dinamis: elemen baru ikut dipetakan.
  let queue = [];
  S.obs = new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) queue.push(n, ...n.querySelectorAll('*'));
    if (queue.length && !S.pending) { S.pending = true; requestAnimationFrame(() => { S.pending = false; const q = queue; queue = []; process(q.slice(0, 5000), false); }); }
  });
  S.obs.observe(document.body, { childList: true, subtree: true });
  return 'ok';
})()`;
const toneParams = (siteKey) => {
  if (!enabled()) return null;
  const p = siteKey && load()[siteKey] ? get(siteKey) : null;
  return p?.tone === 'custom' ? { bg: HEX.test(p.customBg) ? p.customBg : EMPTY.customBg, fg: HEX.test(p.customFg) ? p.customFg : EMPTY.customFg, link: p.link } : null;
};
const toneRan = new WeakSet(); // halaman yang pernah dipetakan (perlu dikembalikan saat nuansa diganti)

// Terapkan ke satu halaman (dipanggil saat dom-ready & saat poles situs itu berubah).
const applied = new WeakMap(); // webContents → key insertCSS
async function apply(wc, url) {
  if (wc.isDestroyed()) return;
  // Urutan penting: lepas CSS lama → petakan warna (latar asli masih terbaca) → pasang CSS baru.
  const old = applied.get(wc);
  if (old) { applied.delete(wc); await wc.removeInsertedCSS(old).catch(() => {}); }
  const key = siteOf(url);
  const params = toneParams(key);
  if (params || toneRan.has(wc)) {
    if (params) toneRan.add(wc);
    await wc.executeJavaScriptInIsolatedWorld(1002, [{ code: `window.__cellToneP = ${JSON.stringify(params)};\n${TONE_SCRIPT}` }]).catch(() => {});
    if (wc.isDestroyed()) return;
  }
  if (!enabled()) return;
  const css = cssFor(key);
  if (!css) return;
  try { applied.set(wc, await wc.insertCSS(css, { cssOrigin: 'user' })); } catch { /* halaman berganti */ }
}

module.exports = { events, enabled, siteOf, get, update, reset, resetAll, sites, cssFor, apply, FONTS, TONES };
