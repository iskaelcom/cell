// Mode baca: deteksi artikel dan tampilkan versi bersih (Readability dari Mozilla, mesin Reader View Firefox).
// Artikel ditampilkan sebagai halaman data: tanpa skrip situs; kontrol (ukuran, huruf, tema, keluar)
// dikirim lewat event DOM "cell-reader" yang diteruskan preload tab ke Cell.
const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const { t } = require('./i18n');

const dir = path.dirname(require.resolve('@mozilla/readability'));
const READABILITY = fs.readFileSync(path.join(dir, 'Readability.js'), 'utf8');
const READERABLE = fs.readFileSync(path.join(dir, 'Readability-readerable.js'), 'utf8');
const WORLD = 1004; // isolated world: skrip situs tidak bisa mengganggu

const DEFAULT_PREFS = { size: 19, font: 'serif', theme: 'light' };
function prefs() {
  const p = { ...DEFAULT_PREFS, ...(settings.get('readerPrefs') || {}) };
  return {
    size: Math.min(30, Math.max(14, Number(p.size) || 19)),
    font: p.font === 'sans' ? 'sans' : 'serif',
    theme: ['light', 'sepia', 'dark'].includes(p.theme) ? p.theme : 'light',
  };
}
function setPrefs(p) {
  settings.set('readerPrefs', { ...prefs(), ...p });
}

async function isReaderable(wc) {
  try {
    return !!(await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `${READERABLE}\n;isProbablyReaderable(document)` }]));
  } catch { return false; }
}

// Ekstrak artikel dan bersihkan dari skrip, iframe, form, atribut on*, dan link javascript:.
const EXTRACT = `${READABILITY}
;(() => {
  // Hasilnya diminta sebagai elemen, bukan teks HTML: situs dengan Trusted Types melarang mengurai HTML.
  const read = (doc) => new Readability(doc, { serializer: (el) => el }).parse();
  let article;
  try { article = read(document.cloneNode(true)); } catch {
    const copy = document.cloneNode(true);
    copy.querySelectorAll('noscript').forEach((e) => e.remove()); // satu-satunya bagian yang diurai Readability
    article = read(copy);
  }
  if (!article || !article.content) return null;
  const doc = article.content;
  doc.querySelectorAll('script, style, iframe, object, embed, form, input, button, textarea, select, link, meta, base').forEach((e) => e.remove());
  for (const el of doc.querySelectorAll('*')) {
    for (const a of [...el.attributes]) {
      const v = a.value.trim().toLowerCase();
      if (a.name.startsWith('on') || ((a.name === 'href' || a.name === 'src' || a.name === 'xlink:href') && v.startsWith('javascript:'))) el.removeAttribute(a.name);
    }
    if (el.tagName === 'A') { el.setAttribute('target', '_self'); el.setAttribute('rel', 'noreferrer'); }
  }
  return JSON.stringify({
    title: article.title || document.title,
    byline: article.byline || '',
    siteName: article.siteName || location.hostname,
    content: doc.innerHTML,
    minutes: Math.max(1, Math.round((article.textContent || '').split(/\\s+/).length / 220)),
    lang: document.documentElement.lang || '',
    dir: article.dir || 'ltr',
  });
})()`;

async function extract(wc) {
  try {
    const json = await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: EXTRACT }]);
    return json ? JSON.parse(json) : null;
  } catch { return null; }
}

const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function buildHtml(a, sourceUrl) {
  const p = prefs();
  const L = {
    smaller: t('Perkecil huruf'), bigger: t('Perbesar huruf'), serif: t('Serif'), sans: t('Sans'),
    light: t('Terang'), sepia: t('Sepia'), dark: t('Gelap'), exit: t('Keluar dari mode baca'),
    speak: t('Bacakan'),
    minutes: t('{n} menit baca', { n: a.minutes }),
  };
  return `<!DOCTYPE html><html lang="${esc(a.lang)}" dir="${esc(a.dir)}" data-theme="${p.theme}" data-font="${p.font}" style="--size:${p.size}px">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(a.title)}</title>
<style>
:root { --bg:#ffffff; --fg:#1d1d1f; --muted:#6e6e73; --line:rgba(0,0,0,.1); --link:#0a63c9; }
:root[data-theme="sepia"] { --bg:#f6efe0; --fg:#3b2f22; --muted:#7d6a55; --line:rgba(59,47,34,.15); --link:#8a4b14; }
:root[data-theme="dark"] { --bg:#1c1c1e; --fg:#e8e8ed; --muted:#98989d; --line:rgba(255,255,255,.12); --link:#64a8ff; }
* { box-sizing:border-box; }
html { background:var(--bg); color:var(--fg); }
body { margin:0; font:var(--size)/1.65 ui-serif, "New York", Georgia, serif; -webkit-font-smoothing:antialiased; }
:root[data-font="sans"] body { font-family:-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif; }
#bar { position:sticky; top:0; z-index:9; display:flex; justify-content:center; gap:6px; padding:10px; background:var(--bg); border-bottom:1px solid var(--line); font:13px -apple-system, sans-serif; }
#bar button { min-width:34px; height:30px; padding:0 10px; border:1px solid var(--line); border-radius:8px; background:transparent; color:var(--fg); font:inherit; cursor:pointer; }
#bar button.on { border-color:var(--fg); }
#bar .dot { width:30px; min-width:30px; height:30px; padding:0; border-radius:50%; flex:none; }
#bar .dot[data-theme="light"] { background:#fff; } #bar .dot[data-theme="sepia"] { background:#f6efe0; } #bar .dot[data-theme="dark"] { background:#1c1c1e; }
#bar .sep { width:1px; background:var(--line); margin:0 6px; }
#bar #exit { margin-left:10px; }
main { max-width:40em; margin:0 auto; padding:40px 24px 120px; }
.site { color:var(--muted); font:13px -apple-system, sans-serif; text-transform:uppercase; letter-spacing:.04em; }
h1.title { font-size:1.9em; line-height:1.2; margin:.3em 0 .4em; }
.meta { color:var(--muted); font:14px -apple-system, sans-serif; margin-bottom:2em; }
article img, article video, article figure { max-width:100%; height:auto; border-radius:6px; }
article figcaption { color:var(--muted); font-size:.8em; }
article a { color:var(--link); }
article pre, article code { font-family:ui-monospace, Menlo, monospace; font-size:.85em; }
article pre { overflow:auto; padding:12px; border-radius:8px; background:var(--line); }
article blockquote { margin:1em 0; padding-left:1em; border-left:3px solid var(--line); color:var(--muted); }
/* Tabel (misalnya infobox Wikipedia): ringkas, huruf lebih kecil, isi sel tidak dipecah per baris */
article table { display:block; overflow-x:auto; border-collapse:collapse; max-width:100%; margin:1.2em 0; font:13px/1.45 -apple-system, sans-serif; }
article td, article th { border:1px solid var(--line); padding:5px 8px; vertical-align:top; text-align:left; }
article td div, article th div, article td p, article th p { display:inline; margin:0; }
article td a, article th a { text-decoration:none; }
article table img { max-width:220px; }
</style></head>
<body>
<div id="bar">
  <button data-a="smaller" title="${esc(L.smaller)}">A−</button><button data-a="bigger" title="${esc(L.bigger)}">A+</button>
  <span class="sep"></span>
  <button data-font="serif">${esc(L.serif)}</button><button data-font="sans">${esc(L.sans)}</button>
  <span class="sep"></span>
  <button class="dot" data-theme="light" title="${esc(L.light)}"></button><button class="dot" data-theme="sepia" title="${esc(L.sepia)}"></button><button class="dot" data-theme="dark" title="${esc(L.dark)}"></button>
  ${settings.get('readAloud') === true ? `<span class="sep"></span><button id="speak">🔊 ${esc(L.speak)}</button>` : ''}
  <button id="exit" title="Esc">${esc(L.exit)}</button>
</div>
<main>
  <div class="site">${esc(a.siteName)}</div>
  <h1 class="title">${esc(a.title)}</h1>
  <div class="meta">${[a.byline, L.minutes].filter(Boolean).map(esc).join(' · ')}</div>
  <article>${a.content}</article>
  <p class="meta"><a href="${esc(sourceUrl)}" style="color:var(--link)">${esc(sourceUrl)}</a></p>
</main>
<script>
(() => {
  const root = document.documentElement;
  const send = (detail) => document.dispatchEvent(new CustomEvent('cell-reader', { detail }));
  const state = { size: ${p.size}, font: '${p.font}', theme: '${p.theme}' };
  const apply = () => {
    root.style.setProperty('--size', state.size + 'px');
    root.dataset.font = state.font;
    root.dataset.theme = state.theme;
    document.querySelectorAll('[data-font]').forEach((b) => b.classList.toggle('on', b.dataset.font === state.font));
    document.querySelectorAll('.dot').forEach((b) => b.classList.toggle('on', b.dataset.theme === state.theme));
  };
  document.getElementById('bar').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'exit') return send({ exit: true });
    if (b.id === 'speak') return send({ speak: true });
    if (b.dataset.a === 'smaller') state.size = Math.max(14, state.size - 1);
    if (b.dataset.a === 'bigger') state.size = Math.min(30, state.size + 1);
    if (b.dataset.font) state.font = b.dataset.font;
    if (b.dataset.theme && b.classList.contains('dot')) state.theme = b.dataset.theme;
    apply();
    send({ prefs: { ...state } });
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') send({ exit: true }); });
  apply();
})();
</script>
</body></html>`;
}

module.exports = { isReaderable, extract, buildHtml, prefs, setPrefs };
