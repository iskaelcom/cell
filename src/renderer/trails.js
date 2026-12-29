// Tampilan Jejak di halaman Riwayat: satu kartu per pohon, garis menghubungkan halaman dengan asalnya.
// Satu lanjutan tetap di kolom yang sama; baru masuk ke kanan kalau bercabang. Memakai fungsi dari history.js.
window.trailView = (() => {
  const ROW = 40;     // tinggi baris (history.css)
  const LEFT = 36;    // jarak kolom pertama: di kirinya panah lipat, sejajar dengan panah di judul kartu
  const STEP = 38;    // lebar satu kolom
  const PAGE = 60;    // jumlah jejak yang diambil sekali tampil
  const SHORT = 12;   // jejak panjang dipotong dulu
  const folded = new Set(); // cabang yang dilipat
  const closed = new Set(); // jejak yang dilipat, tinggal judulnya
  const full = new Set();   // jejak yang ditampilkan utuh
  let last = null;
  let editing = false; // nama jejak sedang diketik: jangan digambar ulang

  const mid = (i) => i * ROW + ROW / 2;
  const colX = (depth) => LEFT + depth * STEP + 8;

  // Garis dari halaman asal ke halaman i. shown: baris yang tampil, at: nomor baris asli → posisi tampil.
  function lines(shown, at) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const width = colX(Math.max(...shown.map((r) => r.depth))) + 12;
    svg.setAttribute('width', width);
    svg.setAttribute('height', shown.length * ROW);
    let d = '';
    shown.forEach((r, i) => {
      if (r.parent < 0) return;
      const p = at.get(r.parent);
      const px = colX(shown[p].depth);
      const x = colX(r.depth);
      const y = mid(i);
      if (x === px) d += `M${px} ${mid(p) + 11}V${y - 11}`;
      else d += `M${px} ${mid(p) + 11}V${y - 7}a7 7 0 0 0 7 7H${x - (r.foldable && !query ? 31 : 11)}`;
    });
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return svg;
  }

  // Jumlah halaman di bawah tiap baris (rows urut: asal selalu sebelum lanjutannya).
  function below(rows) {
    const n = rows.map(() => 0);
    for (let i = rows.length - 1; i > 0; i--) n[rows[i].parent] += n[i] + 1;
    return n;
  }

  const redraw = () => render(last);

  function openAll(ids) {
    if (ids.length > 10 && !confirm(t('Buka {n} halaman sekaligus?', { n: Math.min(ids.length, 50) }))) return;
    api.openMany(ids);
  }

  // Ganti nama di tempat. Enter atau klik di luar = simpan, Esc = batal, kosong = kembali ke judul halaman.
  function rename(el, x) {
    const box = document.createElement('input');
    box.maxLength = 80;
    box.value = x.name || x.rows[0].title;
    editing = true;
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      editing = false;
      const name = box.value.trim();
      (save && name !== (x.name || x.rows[0].title) ? api.mark(x.id, { name }) : Promise.resolve()).then(refresh);
    };
    box.onkeydown = (ev) => { if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); };
    box.onblur = () => finish(true);
    el.querySelector('.name').replaceChildren(box);
    box.select();
  }

  function node(r, count, branch) {
    const el = $('node').content.firstElementChild.cloneNode(true);
    el.style.paddingLeft = `${LEFT + r.depth * STEP}px`;
    el.title = r.url;
    el.classList.toggle('dim', !!query && !r.match);
    favicon(el.querySelector('.fav'), r);
    highlight(el.querySelector('.title'), r.title || short(r.url));
    highlight(el.querySelector('.url'), short(r.url));
    el.querySelector('.time').textContent = clock(r.at);
    el.querySelector('.open').hidden = !r.open;
    const all = el.querySelector('.all');
    all.hidden = !count;
    all.onclick = () => openAll(branch());
    const fold = el.querySelector('.fold');
    if (r.foldable && !query) {
      const closed = folded.has(r.id);
      fold.hidden = false;
      fold.classList.toggle('closed', closed);
      fold.style.left = `${LEFT + r.depth * STEP - 23}px`;
      const inside = el.querySelector('.inside');
      inside.hidden = !closed;
      inside.textContent = t('{n} halaman lagi', { n: count });
      fold.setAttribute('aria-expanded', String(!closed));
      fold.title = t(closed ? 'Tampilkan cabang' : 'Lipat cabang');
      fold.onclick = inside.onclick = () => { if (!folded.delete(r.id)) folded.add(r.id); redraw(); };
    }
    // Klik: pindah ke tabnya kalau masih terbuka, atau buka dan lanjutkan jejaknya. ⌘-klik / klik tengah: di latar belakang.
    el.addEventListener('click', (ev) => { if (!ev.target.closest('button')) api.openNode(r.id, ev.metaKey || ev.ctrlKey); });
    el.addEventListener('auxclick', (ev) => { if (ev.button === 1) api.openNode(r.id, true); });
    el.querySelector('.remove').onclick = () => api.removeNodes([r.id]).then(refresh);
    return el;
  }

  function tree(x) {
    const el = $('tree').content.firstElementChild.cloneNode(true);
    const { rows } = x;
    highlight(el.querySelector('.name'), x.name || rows[0].title || short(rows[0].url));
    const pin = el.querySelector('.pin');
    pin.classList.toggle('on', x.pinned);
    pin.title = t(x.pinned ? 'Lepas sematan' : 'Sematkan di atas');
    pin.onclick = () => api.mark(x.id, { pinned: !x.pinned }).then(refresh);
    el.querySelector('.rename').onclick = () => rename(el, x);
    el.querySelector('.all').onclick = () => openAll(rows.map((r) => r.id));
    const from = clock(x.first);
    const to = clock(x.last);
    const sameDay = new Date(x.first).toDateString() === new Date(x.last).toDateString();
    const span = !sameDay ? `${new Date(x.first).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} – ${to}` : from === to ? from : `${from} – ${to}`;
    el.querySelector('.count').textContent = `${t('{n} halaman', { n: rows.length })} · ${span}`;
    el.querySelector('.head .remove').onclick = () => {
      if (confirm(t('Hapus {n} halaman di jejak ini dari riwayat?', { n: rows.length }))) api.removeNodes(rows.map((r) => r.id)).then(refresh);
    };
    // Klik judul: lipat atau buka. Saat mencari, semua jejak yang cocok selalu terbuka.
    const shut = !query && closed.has(x.id);
    const toggle = el.querySelector('.toggle');
    el.classList.toggle('closed', shut);
    toggle.hidden = !!query;
    toggle.title = t(shut ? 'Buka jejak' : 'Lipat jejak');
    toggle.setAttribute('aria-expanded', String(!shut));
    el.querySelector('.head').onclick = (ev) => {
      if (query || ev.target.closest('.remove, .act, input')) return;
      if (!closed.delete(x.id)) closed.add(x.id);
      redraw();
    };
    if (shut) { el.querySelector('.nodes').remove(); return el; }
    const counts = below(rows);
    // Bisa dilipat: halaman yang bercabang, dan awal tiap cabang yang punya lanjutan. Deretan lurus tidak perlu.
    const foldable = rows.map((r) => r.kids > 1 || (r.kids > 0 && r.parent >= 0 && rows[r.parent].kids > 1));
    const at = new Map();
    let shown = [];
    rows.forEach((r, i) => {
      const hidden = r.parent >= 0 && (!at.has(r.parent) || (folded.has(rows[r.parent].id) && foldable[r.parent] && !query));
      if (!hidden) { at.set(i, shown.length); shown.push({ ...r, i, n: counts[i], foldable: foldable[i] }); }
    });
    const rest = !query && !full.has(x.id) && shown.length > SHORT + 3 ? shown.length - SHORT : 0;
    if (rest) shown = shown.slice(0, SHORT);
    el.querySelector('.nodes').append(lines(shown, at), ...shown.map((r) => node(r, r.n, () => rows.slice(r.i, r.i + r.n + 1).map((k) => k.id)))); // urutannya: asal, lalu semua lanjutannya
    if (rest) {
      const more = document.createElement('button');
      more.className = 'rest';
      more.textContent = t('Tampilkan {n} halaman lagi', { n: rest });
      more.onclick = () => { full.add(x.id); redraw(); };
      el.append(more);
    }
    return el;
  }

  function render(data) {
    last = data;
    if (editing) return;
    renderFrame(data);
    $('intro').hidden = data.on;
    renderDays(data.trees, (x) => x.last, (list) => list.map(tree), (x) => (x.pinned ? t('Disematkan') : dayLabel(x.last)));
    const all = data.trees.every((x) => closed.has(x.id));
    $('foldAll').hidden = !!query || data.trees.length < 2;
    $('foldAll').textContent = t(all ? 'Buka semua' : 'Lipat semua');
    $('foldAll').onclick = () => { for (const x of data.trees) if (all) closed.delete(x.id); else closed.add(x.id); redraw(); };
    $('more').hidden = !data.more;
    $('more').textContent = t('Tampilkan lebih banyak ({n})', { n: data.more });
    $('empty').hidden = !data.on || data.trees.length > 0;
    $('emptyText').textContent = query ? t('Tidak ada yang cocok dengan "{q}"', { q: query }) : t('Belum ada jejak. Buka tautan dari sebuah halaman, lalu jejaknya muncul di sini.');
  }

  const view = { limit: PAGE, render };
  document.getElementById('more').onclick = () => { view.limit += PAGE; refresh(); };
  document.getElementById('turnOn').onclick = () => api.setTrails().then(refresh);
  return view;
})();
