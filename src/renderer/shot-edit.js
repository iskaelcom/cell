// Coret, samarkan & beri bingkai screenshot. Coretan digambar di SVG berukuran piksel gambar, lalu disatukan ke gambar saat disimpan.
const $ = (id) => document.getElementById(id);
const api = window.shot;
const t = window.i18n.t;
const NS = 'http://www.w3.org/2000/svg';
const COLORS = [['#ff3b30', 'Merah'], ['#ffcc00', 'Kuning'], ['#34c759', 'Hijau'], ['#0a84ff', 'Biru'], ['#000000', 'Hitam'], ['#ffffff', 'Putih']];
const FONT = "600 {n}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

let bitmap = null;
let unit = 2; // piksel gambar per titik layar
let tool = 'arrow';
let color = COLORS[0][0];
let shapes = []; // tidak diubah di tempat: setiap perubahan membuat daftar baru, yang lama disimpan untuk Urungkan
let past = [];
let drawing = null;
let moving = null; // coretan yang sedang diseret: { from, now, x, y, box, moved }
let picked = null; // coretan yang dipilih: bisa diubah ukurannya dan dihapus
let editing = null; // teks yang sedang diubah tulisannya

const message = (text) => { $('message').textContent = text; $('message').hidden = !text; };
const textOn = (c) => (c === '#ffffff' || c === '#ffcc00' ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.75)'); // garis tepi supaya tetap terbaca

// ---- Bentuk ----
const box = (s) => ({ x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) });
// Panah: batang dan kepala dalam satu jalur, dipakai SVG dan canvas.
function arrowPath(s) {
  const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
  const head = Math.min(18 * unit, Math.hypot(s.x2 - s.x1, s.y2 - s.y1) * 0.6);
  const p = (d) => `${s.x2 - head * Math.cos(a + d)} ${s.y2 - head * Math.sin(a + d)}`;
  return `M${s.x1} ${s.y1}L${s.x2} ${s.y2}M${p(0.5)}L${s.x2} ${s.y2}L${p(-0.5)}`;
}

// Samarkan: rata-rata warna per kotak besar, ditambah sedikit acak supaya tulisan aslinya tidak bisa dihitung balik.
function mosaic(b) {
  const x = Math.max(0, Math.floor(b.x)), y = Math.max(0, Math.floor(b.y));
  const w = Math.min(bitmap.width, Math.ceil(b.x + b.w)) - x, h = Math.min(bitmap.height, Math.ceil(b.y + b.h)) - y;
  if (w < 1 || h < 1) return null;
  const cell = 14 * unit;
  const cols = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.round(h / cell));
  const src = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  src.drawImage(bitmap, x, y, w, h, 0, 0, w, h);
  const px = src.getImageData(0, 0, w, h).data;
  const small = new OffscreenCanvas(cols, rows).getContext('2d');
  const out = small.createImageData(cols, rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const sum = [0, 0, 0];
    let n = 0;
    for (let j = Math.floor(r * h / rows); j < (r + 1) * h / rows && j < h; j += 2) for (let i = Math.floor(c * w / cols); i < (c + 1) * w / cols && i < w; i += 2) {
      const k = (j * w + i) * 4;
      sum[0] += px[k]; sum[1] += px[k + 1]; sum[2] += px[k + 2]; n++;
    }
    const noise = (Math.random() - 0.5) * 36;
    sum.forEach((v, k) => { out.data[(r * cols + c) * 4 + k] = v / n + noise; });
    out.data[(r * cols + c) * 4 + 3] = 255;
  }
  small.putImageData(out, 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(small.canvas, 0, 0, w, h);
  return { x, y, w, h, canvas, url: canvas.toDataURL() };
}

function svg(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}
function node(s) {
  const stroke = { fill: 'none', stroke: s.color, 'stroke-width': 4 * unit, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  if (s.type === 'arrow') return svg('path', { d: arrowPath(s), ...stroke });
  if (s.type === 'text') {
    const e = svg('text', { x: s.x1, y: s.y1, fill: s.color, stroke: textOn(s.color), 'stroke-width': s.size * 0.12, 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'font-size': s.size, 'font-weight': 600, 'font-family': "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" });
    e.textContent = s.text;
    return e;
  }
  const b = box(s);
  if (s.type === 'box') return svg('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 3 * unit, ...stroke });
  if (s.done) return svg('image', { x: s.done.x, y: s.done.y, width: s.done.w, height: s.done.h, href: s.done.url });
  return svg('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: 'rgba(128,128,128,.45)', stroke: '#fff', 'stroke-width': unit, 'stroke-dasharray': `${4 * unit}` }); // sedang diseret
}
function paint(c, s) {
  c.lineWidth = 4 * unit; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = c.fillStyle = s.color;
  const b = s.type === 'text' ? null : box(s);
  if (s.type === 'arrow') c.stroke(new Path2D(arrowPath(s)));
  if (s.type === 'box') { c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 3 * unit); c.stroke(); }
  if (s.type === 'blur') c.drawImage(s.done.canvas, s.done.x, s.done.y);
  if (s.type === 'text') { c.font = FONT.replace('{n}', s.size); c.lineWidth = s.size * 0.12; c.strokeStyle = textOn(s.color); c.strokeText(s.text, s.x1, s.y1); c.fillText(s.text, s.x1, s.y1); }
}

// Yang disamarkan selalu di bawah coretan lain, jadi panah dan teks tetap terlihat.
const ordered = () => [...shapes.filter((s) => s.type === 'blur'), ...shapes.filter((s) => s.type !== 'blur')];
const touched = () => shapes.length > 0 || JSON.stringify(frame) !== firstFrame;
function change(next, pick = null) { past.push(shapes); shapes = next; picked = pick; render(); }
function render() {
  $('marks').replaceChildren(...ordered().filter((s) => s !== editing).map((s) => {
    const e = node(s === moving?.from ? moving.now : s);
    const g = svg('g', {});
    g.shape = s;
    g.append(e);
    if (s.type === 'arrow' || s.type === 'box') { // garisnya tipis: daerah tekannya dilebarkan. Bagian dalam kotak tetap bisa dicoret.
      const grip = e.cloneNode();
      for (const [k, v] of Object.entries({ stroke: 'transparent', 'stroke-width': 16 * unit, 'pointer-events': 'stroke' })) grip.setAttribute(k, v);
      g.append(grip);
    }
    return g;
  }), ...(drawing ? [node(drawing)] : []));
  $('sheet').style.cursor = moving?.cursor || '';
  renderGrips();
  $('undo').disabled = !past.length;
  $('save').disabled = !touched();
  api.dirty(touched());
}

// ---- Coretan yang dipilih: titik untuk mengubah ukuran, dan tombol hapus ----
// Tiap titik: tempatnya, kursornya, dan sisi yang ikut ditarik ([sumbu x, sumbu y]; teks memakai 'size').
function grips(s, b) {
  if (s.type === 'arrow') return [['x1', 'y1'], ['x2', 'y2']].map((k) => ({ x: s[k[0]], y: s[k[1]], k, cursor: 'grab' }));
  if (s.type === 'text') return [{ x: b.x + b.width, y: b.y + b.height, k: 'size', cursor: 'nwse-resize' }];
  const slant = (s.x2 - s.x1) * (s.y2 - s.y1) >= 0;
  return [['x1', 'y1'], ['x2', 'y1'], ['x1', 'y2'], ['x2', 'y2']].map((k) => ({ x: s[k[0]], y: s[k[1]], k, cursor: (k[0][1] === k[1][1]) === slant ? 'nwse-resize' : 'nesw-resize' }));
}
function renderGrips() {
  if (!shapes.includes(picked)) picked = null;
  const mark = picked && [...$('marks').children].find((g) => g.shape === picked);
  $('remove').hidden = !mark || !!moving;
  if (!mark) { $('grips').replaceChildren(); return; }
  const W = $('sheet').clientWidth, H = $('sheet').clientHeight, zoom = W / bitmap.width;
  const s = moving ? moving.now : picked, b = mark.getBBox();
  const x = b.x * zoom, y = b.y * zoom, w = b.width * zoom, h = b.height * zoom;
  $('grips').replaceChildren(...(s.type === 'arrow' ? [] : [svg('rect', { class: 'edge', x, y, width: w, height: h })]), ...grips(s, b).flatMap((g) => {
    const at = { cx: g.x * zoom, cy: g.y * zoom };
    const hit = svg('circle', { class: 'hit', r: 9, ...at });
    hit.grip = g;
    hit.style.cursor = g.cursor;
    return [svg('circle', { class: 'dot', r: 4.5, ...at }), hit];
  }));
  // Tombol hapus di luar salah satu sudutnya; kalau tidak ada tempat, di tengahnya.
  const spots = [[x + w + 16, y - 16], [x - 16, y - 16], [x + w + 16, y + h + 16], [x - 16, y + h + 16]];
  const [left, top] = spots.find(([l, u]) => l >= 11 && u >= 11 && l <= W - 11 && u <= H - 11) || [x + w / 2, y + h / 2];
  Object.assign($('remove').style, { left: `${left}px`, top: `${top}px` });
}
const remove = () => { if (picked) change(shapes.filter((s) => s !== picked)); };
$('remove').onclick = remove;

function resize(m, x, y) {
  const s = m.from, b = m.box, k = m.grip.k;
  if (k === 'size') { // teks: sudut kiri atasnya tetap, besarnya mengikuti tarikan
    const dx = m.grip.x + x - m.x - b.x, dy = m.grip.y + y - m.y - b.y;
    const most = Math.min(200 * unit / s.size, (bitmap.width - b.x) / b.width, (bitmap.height - b.y) / b.height);
    const by = Math.min(most, Math.max(10 * unit / s.size, (dx * b.width + dy * b.height) / (b.width ** 2 + b.height ** 2)));
    return { ...s, size: s.size * by, x1: b.x + (s.x1 - b.x) * by, y1: b.y + (s.y1 - b.y) * by };
  }
  const to = inside([m.grip.x + x - m.x, m.grip.y + y - m.y]);
  const next = { ...m.now, [k[0]]: to[0], [k[1]]: to[1] };
  if (s.type === 'arrow') return Math.hypot(next.x2 - next.x1, next.y2 - next.y1) < 10 * unit ? m.now : next;
  // Kotak & samarkan tidak bisa mengecil sampai hilang.
  if (Math.abs(next.x2 - next.x1) < 8 * unit) next[k[0]] = m.now[k[0]];
  if (Math.abs(next.y2 - next.y1) < 8 * unit) next[k[1]] = m.now[k[1]];
  return next;
}

// ---- Menggambar ----
const point = (e) => { const r = $('sheet').getBoundingClientRect(); return [(e.clientX - r.left) / r.width * bitmap.width, (e.clientY - r.top) / r.height * bitmap.height]; };
const inside = ([x, y]) => [Math.max(0, Math.min(x, bitmap.width)), Math.max(0, Math.min(y, bitmap.height))];
$('sheet').addEventListener('pointerdown', (e) => {
  if (e.button || !bitmap || e.target === $('typing') || $('remove').contains(e.target)) return;
  e.preventDefault();
  if (!$('typing').hidden) { commitText(); return; } // klik di luar: teksnya selesai
  const [x, y] = point(e);
  if (e.target.grip) {
    const { grip } = e.target;
    const mark = [...$('marks').children].find((g) => g.shape === picked);
    moving = { from: picked, now: picked, x, y, box: mark.getBBox(), grip, cursor: grip.cursor, again: false, moved: false };
    $('sheet').setPointerCapture(e.pointerId);
    return;
  }
  // Menekan coretan yang sudah ada: diseret untuk memindahkan, diklik untuk memilih (alat apa pun yang dipilih).
  // Teks yang sudah dipilih lalu diklik lagi: diubah tulisannya.
  const mark = e.target.parentNode;
  if (mark.shape) {
    moving = { from: mark.shape, now: mark.shape, x, y, box: mark.getBBox(), cursor: 'move', again: picked === mark.shape, moved: false };
    picked = mark.shape;
    render();
    $('sheet').setPointerCapture(e.pointerId);
    return;
  }
  picked = null;
  if (tool === 'text') { startText(x, y); return; }
  drawing = { type: tool, color, x1: x, y1: y, x2: x, y2: y };
  $('sheet').setPointerCapture(e.pointerId);
});
function move(e) {
  const m = moving;
  const [x, y] = point(e);
  if (!m.moved && Math.hypot(x - m.x, y - m.y) < (m.grip ? 1 : 4) * unit) return;
  m.moved = true;
  if (m.grip) {
    m.now = resize(m, x, y);
    if (m.now !== m.from) delete m.now.done;
    render();
    return;
  }
  // Coretannya tetap di dalam gambar.
  const keep = (d, start, size, max) => Math.max(-start, Math.min(d, Math.max(-start, max - start - size)));
  const dx = keep(x - m.x, m.box.x, m.box.width, bitmap.width), dy = keep(y - m.y, m.box.y, m.box.height, bitmap.height);
  m.now = { ...m.from, x1: m.from.x1 + dx, y1: m.from.y1 + dy };
  if (m.from.type !== 'text') Object.assign(m.now, { x2: m.from.x2 + dx, y2: m.from.y2 + dy });
  delete m.now.done; // yang disamarkan dihitung lagi di tempat barunya saat dilepas
  render();
}
$('sheet').addEventListener('pointermove', (e) => { if (moving) move(e); else if (drawing) { [drawing.x2, drawing.y2] = inside(point(e)); render(); } });
$('sheet').addEventListener('pointerup', () => {
  if (moving) {
    const { from, now, moved, again, x, y } = moving;
    moving = null;
    if (moved && now !== from) {
      if (now.type === 'blur' && !(now.done = mosaic(box(now)))) { render(); return; }
      change(shapes.map((s) => (s === from ? now : s)), now);
    } else if (again && from.type === 'text') editText(from);
    else if (again && tool === 'text') { picked = null; startText(x, y); render(); }
    else render();
    return;
  }
  const s = drawing;
  drawing = null;
  if (s && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 6 * unit) {
    if (s.type === 'blur') s.done = mosaic(box(s));
    if (s.type !== 'blur' || s.done) { change([...shapes, s], s); return; }
  }
  if (bitmap) render();
});
$('sheet').addEventListener('pointercancel', () => { drawing = moving = null; if (bitmap) render(); });

let typingAt = null;
function typeAt(at, value) {
  const zoom = $('sheet').clientWidth / bitmap.width;
  typingAt = at;
  const i = $('typing');
  i.value = value;
  Object.assign(i.style, { left: `${at.x1 * zoom}px`, top: `${(at.y1 - at.size * 0.95) * zoom}px`, fontSize: `${at.size * zoom}px`, color });
  i.hidden = false;
  i.focus();
}
function startText(x, y) {
  const size = 22 * unit;
  typeAt({ x1: x, y1: y + size * 0.35, size }, '');
}
function editText(s) {
  editing = s;
  picked = null;
  $('colors').dispatchEvent(new CustomEvent('pick', { detail: s.color }));
  typeAt({ x1: s.x1, y1: s.y1, size: s.size }, s.text);
  render();
}
function endText() { typingAt = editing = null; $('typing').hidden = true; }
function commitText() {
  const text = $('typing').value.trim();
  const at = typingAt, old = editing;
  endText();
  const next = at && text ? { type: 'text', color, text, ...at } : null;
  if (old && next?.text === old.text && next.color === old.color) render(); // tidak ada yang berubah
  else if (old) change(shapes.flatMap((s) => (s !== old ? [s] : next ? [next] : [])), next); // dikosongkan = dihapus
  else if (next) change([...shapes, next], next);
  else render();
}
$('typing').addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Enter') commitText();
  if (e.key === 'Escape') { endText(); render(); }
  if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); }
});

// ---- Toolbar ----
function choose(next) {
  tool = next;
  document.querySelectorAll('#tools button').forEach((b) => { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(b.dataset.tool === tool)); });
  $('sheet').classList.toggle('text', tool === 'text');
}
document.querySelectorAll('#tools button').forEach((b) => { b.onclick = () => { commitText(); choose(b.dataset.tool); }; });
$('colors').append(...COLORS.map(([c, name]) => {
  const b = document.createElement('button');
  b.title = t(name);
  b.setAttribute('aria-label', t(name));
  b.setAttribute('role', 'radio');
  b.style.background = c;
  const mark = (e) => {
    if (e?.detail) color = e.detail;
    b.classList.toggle('active', c === color); b.setAttribute('aria-checked', String(c === color));
  };
  b.onmousedown = (e) => e.preventDefault(); // teks yang sedang diketik tidak kehilangan fokus
  b.onclick = () => { color = c; $('typing').style.color = c; $('colors').dispatchEvent(new Event('pick')); };
  $('colors').addEventListener('pick', mark);
  mark();
  return b;
}));
const undo = () => { if (past.length) { shapes = past.pop(); render(); } };
$('undo').onclick = undo;
$('cancel').onclick = () => api.close();
$('save').onclick = save;

let saving = false;
async function save() {
  commitText();
  if (!touched() || saving) return;
  saving = true;
  $('save').disabled = true;
  message(t('Menyimpan…'));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const c = canvas.getContext('2d', { willReadFrequently: true });
    c.drawImage(bitmap, 0, 0);
    ordered().forEach((s) => paint(c, s));
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    if (!blob || !await api.save(new Uint8Array(await blob.arrayBuffer()), frame)) throw new Error('kosong');
  } catch {
    message(t('Gagal menyimpan. Screenshot aslinya tidak berubah.'));
    saving = false;
    $('save').disabled = false;
  }
}

addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!$('typing').hidden) return;
  if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (mod && ['s', 'Enter'].includes(e.key)) { e.preventDefault(); save(); }
  else if (picked && ['Backspace', 'Delete'].includes(e.key)) { e.preventDefault(); remove(); }
  else if (e.key === 'Escape' && picked) { picked = null; render(); }
  else if (e.key === 'Escape') api.close();
});

// ---- Bingkai: contohnya langsung tampil, digambar sungguhan saat disimpan (main/shot-frame.js) ----
let frame = { id: null, size: 'medium', bar: true };
let firstFrame = '';
let frames = [];
let pads = {};
const checker = 'repeating-conic-gradient(#c8c8cc 0 25%, #fff 0 50%) 0 0 / 12px 12px'; // transparan
const fill = (id) => { const f = frames.find((x) => x.id === id); const c = f ? f.colors : [id, id]; return c ? `linear-gradient(135deg, ${c[0]}, ${c[1]})` : checker; };
function setFrame(patch) { commitText(); frame = { ...frame, ...patch }; renderFrames(); fit(); render(); }
function renderFrames() {
  const custom = document.createElement('span');
  const known = !frame.id || frames.some((f) => f.id === frame.id);
  custom.className = 'custom' + (known ? '' : ' active');
  custom.title = t('Warna Sendiri');
  const input = document.createElement('input');
  input.type = 'color';
  input.setAttribute('aria-label', t('Warna Sendiri'));
  input.value = known ? '#7c3aed' : frame.id;
  if (!known) custom.style.background = frame.id;
  input.onchange = () => setFrame({ id: input.value });
  custom.append(input);
  $('frames').replaceChildren(...[{ id: null, name: t('Tanpa bingkai') }, ...frames].map((f) => {
    const b = document.createElement('button');
    if (f.id) b.style.background = fill(f.id); else b.className = 'none';
    b.classList.toggle('active', f.id === frame.id);
    b.title = f.name;
    b.setAttribute('aria-label', f.name);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(f.id === frame.id));
    b.onclick = () => { setFrame({ id: f.id }); $('frames').querySelector('.active')?.focus(); };
    return b;
  }), custom);
  for (const b of $('frameSize').children) b.setAttribute('aria-checked', String(b.dataset.size === frame.size));
  $('frameDots').setAttribute('aria-checked', String(frame.bar));
  $('frameSize').hidden = $('barLabel').hidden = !frame.id;
}
for (const b of $('frameSize').children) b.onclick = () => setFrame({ size: b.dataset.size });
$('frameDots').onclick = () => setFrame({ bar: !frame.bar });

// Seukuran aslinya, dikecilkan supaya muat; gambar yang sangat panjang cukup pas lebarnya lalu digulir.
// Ukuran bingkainya sama dengan preload/shot-frame.js: bilah 30, sudut 10, titik 11 berjarak 19.
function fit() {
  if (!bitmap) return;
  const w = bitmap.width / unit, h = bitmap.height / unit;
  const pad = frame.id ? pads[frame.size] : 0, bar = frame.id && frame.bar ? 30 : 0;
  const wide = Math.min(1, ($('stage').clientWidth - 40) / (w + pad * 2));
  const both = Math.min(wide, ($('stage').clientHeight - 40) / (h + bar + pad * 2));
  const k = both < 0.4 ? wide : both;
  Object.assign($('sheet').style, { width: `${w * k}px`, height: `${h * k}px` });
  $('frame').classList.toggle('on', !!frame.id);
  Object.assign($('frame').style, { padding: `${pad * k}px`, background: frame.id ? fill(frame.id) : 'none' });
  $('window').style.borderRadius = frame.id ? `${10 * k}px` : '0';
  $('dots').hidden = !bar;
  Object.assign($('dots').style, { height: `${bar * k}px`, gap: `${8 * k}px`, paddingLeft: `${11.5 * k}px`, background: corner });
  for (const i of $('dots').children) Object.assign(i.style, { width: `${11 * k}px`, height: `${11 * k}px` });
}
let corner = '#fff'; // warna pojok kiri atas gambar, untuk bilahnya
function cornerColor() {
  const c = new OffscreenCanvas(1, 1).getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1, 1);
  c.drawImage(bitmap, Math.min(2, bitmap.width - 1), Math.min(2, bitmap.height - 1), 1, 1, 0, 0, 1, 1);
  return `rgb(${[...c.getImageData(0, 0, 1, 1).data].slice(0, 3).join()})`;
}

(async () => {
  choose(tool);
  try {
    const { png, scale, ...f } = await api.load();
    const blob = new Blob([png], { type: 'image/png' });
    bitmap = await createImageBitmap(blob);
    unit = scale || 1;
    $('img').src = URL.createObjectURL(blob);
    $('marks').setAttribute('viewBox', `0 0 ${bitmap.width} ${bitmap.height}`);
    ({ frame, frames, pads } = f);
    firstFrame = JSON.stringify(frame);
    corner = cornerColor();
    renderFrames();
    fit();
    addEventListener('resize', () => { commitText(); fit(); render(); });
  } catch { message(t('Gambarnya tidak bisa dibuka')); }
})();
