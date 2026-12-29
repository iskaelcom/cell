// Panel unduh semua gambar: pilih gambar, lalu simpan. Gambar kecilnya diminta saat terlihat.
const $ = (id) => document.getElementById(id);
const t = (s, v) => window.i18n?.t(s, v) ?? s;
const SMALL = 100; // px, sisi terpendek
let images = null;
let chosen = new Set();
let busy = false;
const tiles = new Map();
const isSmall = (x) => (x.w || x.h) && Math.min(x.w || Infinity, x.h || Infinity) < SMALL;
const shown = () => (images || []).filter((x) => !$('small').checked || !isSmall(x));
const sizeText = (x) => (x.w && x.h ? `${x.w} × ${x.h}` : x.name);

const seen = new IntersectionObserver((list) => {
  for (const e of list) if (e.isIntersecting) { seen.unobserve(e.target); window.imgs.send('img:thumb', Number(e.target.dataset.i)); }
}, { root: $('grid'), rootMargin: '200px' });

function status() {
  const list = shown();
  const n = list.filter((x) => chosen.has(x.i)).length;
  $('count').textContent = images ? t('{n} dari {m} dipilih', { n, m: list.length }) : '';
  $('save').textContent = t('Unduh {n} gambar', { n });
  $('save').disabled = !n || busy;
  $('all').textContent = t(n && n === list.filter((x) => !tiles.get(x.i)?.disabled).length ? 'Kosongkan pilihan' : 'Pilih semua');
  $('all').hidden = !list.length;
  $('note').hidden = list.length > 0;
  $('grid').hidden = !list.length;
  $('note').textContent = !images ? t('Mencari gambar…') : images.length ? t('Hanya ada gambar kecil di halaman ini.') : t('Tidak ada gambar di halaman ini.');
}

function draw() {
  $('grid').replaceChildren(...shown().map((x) => {
    let b = tiles.get(x.i);
    if (!b) {
      b = document.createElement('button');
      b.className = 'pic';
      b.dataset.i = x.i;
      b.title = x.name;
      b.append(Object.assign(document.createElement('span'), { className: 'img' }), Object.assign(document.createElement('span'), { className: 'size', textContent: sizeText(x) }));
      b.onclick = () => { if (!chosen.delete(x.i)) chosen.add(x.i); b.setAttribute('aria-pressed', String(chosen.has(x.i))); status(); };
      tiles.set(x.i, b);
      seen.observe(b);
    }
    b.setAttribute('aria-pressed', String(chosen.has(x.i)));
    return b;
  }));
  status();
}

window.imgs.onState((s) => {
  images = s?.images || null;
  busy = false;
  tiles.clear();
  seen.disconnect();
  chosen = new Set((images || []).map((x) => x.i));
  draw();
});
window.imgs.onThumb(({ i, src, bad, w, h }) => {
  const b = tiles.get(i);
  const x = images?.[i];
  if (!b || !x) return;
  if (w && h) { x.w = w; x.h = h; b.querySelector('.size').textContent = sizeText(x); }
  if (src) { const img = new Image(); img.src = src; b.querySelector('.img').replaceChildren(img); } else b.querySelector('.img').textContent = t('Tidak bisa ditampilkan');
  // Gambarnya memang tidak bisa diambil: jangan ikut dipilih.
  if (bad) { chosen.delete(i); b.disabled = true; b.setAttribute('aria-pressed', 'false'); status(); }
});
window.imgs.onProgress(({ done, total }) => { $('count').textContent = t('Mengunduh {n} dari {m}…', { n: done, m: total }); });
$('small').onchange = draw;
$('all').onclick = () => { const list = shown().filter((x) => !tiles.get(x.i)?.disabled); const full = list.every((x) => chosen.has(x.i)); for (const x of list) if (full) chosen.delete(x.i); else chosen.add(x.i); draw(); };
$('cancel').onclick = () => window.imgs.send('img:close');
$('save').onclick = () => { busy = true; $('save').disabled = true; window.imgs.send('img:save', shown().filter((x) => chosen.has(x.i)).map((x) => x.i)); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.imgs.send('img:close'); });
status();
