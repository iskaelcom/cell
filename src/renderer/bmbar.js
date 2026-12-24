// Bilah markah: lapisan tipis di bawah toolbar. Bisa mendorong halaman ke bawah,
// atau mengambang di atas halaman (50%, 100% saat di-hover).
const $ = (id) => document.getElementById(id);
const api = window.bb;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// ---- Bilah markah ----
let barItems = [];
let pendingList = null; // daftar baru yang datang saat sedang menyeret (digambar setelah seret selesai)
function renderBookmarksBar(list) {
  // Menggambar ulang di tengah seretan mengganti elemen yang sedang diseret → seret batal. Tunda.
  if (dragId) { pendingList = list; return; }
  barItems = list;
  $('bmEmpty').hidden = list.length > 0;
  $('bmItems').replaceChildren(...list.map((b) => {
    const el = document.createElement('div');
    el.className = 'bm';
    el.title = `${b.title}\n${b.url}`;
    el.dataset.id = b.id;
    let ic;
    if (b.folder) {
      // Folder: ikon folder, klik = daftar isinya.
      ic = document.createElement('span');
      ic.className = 'bm-ic folder';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 16 16');
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('d', 'M2 4.5c0-.8.7-1.5 1.5-1.5h3l1.5 1.5h4.5c.8 0 1.5.7 1.5 1.5v5.5c0 .8-.7 1.5-1.5 1.5h-9c-.8 0-1.5-.7-1.5-1.5z');
      svg.append(p);
      ic.append(svg);
      el.title = b.title;
    } else if (b.favicon) {
      ic = document.createElement('img');
      ic.src = b.favicon;
      ic.onerror = () => { const s = document.createElement('span'); s.className = 'bm-ic'; s.textContent = (b.title || '?').charAt(0).toUpperCase(); ic.replaceWith(s); };
    } else {
      ic = document.createElement('span');
      ic.textContent = (b.title || hostOf(b.url) || '?').charAt(0).toUpperCase();
    }
    if (!b.folder) ic.className = 'bm-ic';
    const label = document.createElement('span');
    label.className = 'bm-t';
    label.textContent = b.title || hostOf(b.url);
    el.append(ic, label);
    makeDraggable(el, b);
    if (b.folder) {
      el.addEventListener('click', () => { const r = el.getBoundingClientRect(); api.send('bb:folder', b.id, r.left, r.bottom + 2); });
      el.addEventListener('contextmenu', (e) => { e.preventDefault(); api.send('bb:menu', b.id, e.clientX, e.clientY); });
      return el;
    }
    el.addEventListener('click', (e) => api.send('bb:open', b.url, e.metaKey || e.ctrlKey ? 'background' : false));
    el.addEventListener('auxclick', (e) => { if (e.button === 1) api.send('bb:open', b.url, 'background'); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); api.send('bb:menu', b.id, e.clientX, e.clientY); });
    return el;
  }));
  fitBookmarksBar();
}

// ---- Seret di bilah: urutkan ulang, atau jatuhkan ke folder ----
// Kiri/kanan sepertiga item = taruh sebelum/sesudahnya; tengah item folder = masukkan ke folder.
let dragId = null; // id yang sedang diseret DARI bilah ini
// Seretan dari popup folder (lapisan lain) juga diterima: id-nya dibawa lewat dataTransfer.
const BM_TYPE = 'text/x-cell-bm';
const carrying = (e) => !!dragId || e.dataTransfer.types.includes(BM_TYPE);
const draggedId = (e) => dragId || e.dataTransfer.getData(BM_TYPE);
function zoneOf(el, x) {
  const r = el.getBoundingClientRect();
  const f = (x - r.left) / r.width;
  if (el.dataset.folder && f > 0.25 && f < 0.75) return 'into';
  return f < 0.5 ? 'before' : 'after';
}
function clearDrop() { document.querySelectorAll('.bm.drop-before, .bm.drop-after, .bm.drop-into').forEach((e) => e.classList.remove('drop-before', 'drop-after', 'drop-into')); }
function makeDraggable(el, b) {
  el.draggable = true;
  if (b.folder) el.dataset.folder = '1';
  el.addEventListener('dragstart', (e) => { dragId = b.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.url || b.title); e.dataTransfer.setData(BM_TYPE, b.id); el.classList.add('dragging'); api.send('bb:drag', true); });
  el.addEventListener('dragend', () => { dragId = null; el.classList.remove('dragging'); clearDrop(); api.send('bb:drag', false); if (pendingList) { const l = pendingList; pendingList = null; renderBookmarksBar(l); } });
  el.addEventListener('dragover', (e) => {
    if (!carrying(e) || dragId === b.id) return;
    e.preventDefault();
    clearDrop();
    el.classList.add('drop-' + zoneOf(el, e.clientX));
  });
  el.addEventListener('dragleave', () => el.classList.remove('drop-before', 'drop-after', 'drop-into'));
  el.addEventListener('drop', (e) => {
    const id = carrying(e) && draggedId(e);
    if (!id || id === b.id) return;
    e.preventDefault();
    const zone = zoneOf(el, e.clientX);
    clearDrop();
    api.send('bb:place', id, b.id, zone);
    dragId = null;
  });
}

// Markah yang tidak muat disembunyikan dan dipindah ke tombol ».
function fitBookmarksBar() {
  const box = $('bmItems');
  const items = [...box.children];
  items.forEach((el) => { el.style.display = ''; });
  $('bmMore').hidden = true;
  const limit = box.getBoundingClientRect().right;
  let overflow = items.filter((el) => el.getBoundingClientRect().right > limit + 0.5);
  if (overflow.length) {
    $('bmMore').hidden = false;
    const limit2 = box.getBoundingClientRect().right;
    overflow = items.filter((el) => el.getBoundingClientRect().right > limit2 + 0.5);
    overflow.forEach((el) => { el.style.display = 'none'; });
  }
  $('bmMore').dataset.ids = JSON.stringify(overflow.map((el) => el.dataset.id));
}
$('bmMore').onclick = () => {
  const r = $('bmMore').getBoundingClientRect();
  api.send('bb:overflow', JSON.parse($('bmMore').dataset.ids || '[]'), r.right, r.bottom + 4);
};

// ---- Warna situs: latar setengah tembus + teks terang/gelap sesuai kecerahan ----
const tintCanvas = document.createElement('canvas').getContext('2d');
function applyTint(color) {
  const root = document.documentElement;
  if (!color) {
    delete root.dataset.tint;
    root.style.removeProperty('--bar');
    root.style.removeProperty('--bar-solid');
    root.style.removeProperty('--bar-glass');
    return;
  }
  tintCanvas.fillStyle = '#000';
  tintCanvas.fillStyle = color; // menormalkan warna CSS apa pun jadi #rrggbb / rgba()
  const v = tintCanvas.fillStyle;
  let r, g, b;
  if (v.startsWith('#')) [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  else [r, g, b] = (v.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  root.dataset.tint = lum < 0.6 ? 'dark' : 'light';
  root.style.setProperty('--bar', `rgba(${r}, ${g}, ${b}, 0.78)`);
  root.style.setProperty('--bar-solid', `rgba(${r}, ${g}, ${b}, 0.94)`);
  root.style.setProperty('--bar-glass', `rgba(${r}, ${g}, ${b}, 0.25)`);
}

let lastShownAt = 0;
api.onState(({ list, floating, shownAt, tint }) => {
  document.body.classList.toggle('floating', !!floating);
  applyTint(tint);
  renderBookmarksBar(list || []);
  // Putar ulang animasi turun setiap kali bilah dimunculkan lagi.
  if (shownAt !== lastShownAt) {
    lastShownAt = shownAt;
    const bar = $('bmbar');
    bar.style.animation = 'none';
    void bar.offsetHeight;
    bar.style.animation = '';
  }
});
// ---- Kaca buram: gambar bagian atas halaman sebagai latar buram ----
const backdropClip = document.createElement('div');
backdropClip.id = 'backdropClip';
const backdrop = document.createElement('div');
backdrop.id = 'backdrop';
backdropClip.append(backdrop);
document.body.prepend(backdropClip);
api.onBackdrop((url) => {
  document.documentElement.classList.toggle('glass', !!url);
  if (url) backdrop.style.backgroundImage = `url("${url}")`;
});

window.addEventListener('resize', fitBookmarksBar);
document.documentElement.addEventListener('mouseenter', () => api.send('bb:hover', true));
document.documentElement.addEventListener('mouseleave', () => api.send('bb:hover', false));
