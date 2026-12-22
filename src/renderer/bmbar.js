// Bilah markah: lapisan tipis di bawah toolbar. Bisa mendorong halaman ke bawah,
// atau mengambang di atas halaman (50%, 100% saat di-hover).
const $ = (id) => document.getElementById(id);
const api = window.bb;
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// ---- Bilah markah ----
let barItems = [];
function renderBookmarksBar(list) {
  barItems = list;
  $('bmEmpty').hidden = list.length > 0;
  $('bmItems').replaceChildren(...list.map((b) => {
    const el = document.createElement('div');
    el.className = 'bm';
    el.title = `${b.title}\n${b.url}`;
    el.dataset.id = b.id;
    let ic;
    if (b.favicon) {
      ic = document.createElement('img');
      ic.src = b.favicon;
      ic.onerror = () => { const s = document.createElement('span'); s.className = 'bm-ic'; s.textContent = (b.title || '?').charAt(0).toUpperCase(); ic.replaceWith(s); };
    } else {
      ic = document.createElement('span');
      ic.textContent = (b.title || hostOf(b.url) || '?').charAt(0).toUpperCase();
    }
    ic.className = 'bm-ic';
    const label = document.createElement('span');
    label.className = 'bm-t';
    label.textContent = b.title || hostOf(b.url);
    el.append(ic, label);
    el.addEventListener('click', (e) => api.send('bb:open', b.url, e.metaKey ? 'background' : false));
    el.addEventListener('auxclick', (e) => { if (e.button === 1) api.send('bb:open', b.url, 'background'); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); api.send('bb:menu', b.id, e.clientX, e.clientY); });
    return el;
  }));
  fitBookmarksBar();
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
  root.style.setProperty('--bar-glass', `rgba(${r}, ${g}, ${b}, 0.45)`);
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
