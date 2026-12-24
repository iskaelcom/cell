// Halaman Markah: daftar halaman yang disimpan.
const $ = (id) => document.getElementById(id);
const api = window.bm;
const t = window.i18n.t;
let query = '';
let folderId = null; // folder yang sedang dibuka (null = di luar folder)

const short = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

function highlight(el, text) {
  el.replaceChildren();
  if (!query) { el.textContent = text; return; }
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  let i = 0;
  for (let j = lower.indexOf(q); j !== -1; j = lower.indexOf(q, i)) {
    el.append(text.slice(i, j));
    const m = document.createElement('mark');
    m.textContent = text.slice(j, j + q.length);
    el.append(m);
    i = j + q.length;
  }
  el.append(text.slice(i));
}

// Ubah judul langsung di baris (Enter simpan, Esc batal).
function editTitle(row, b) {
  const titleEl = row.querySelector('.title');
  if (titleEl.querySelector('input')) return;
  const input = document.createElement('input');
  input.className = 'title-input';
  input.value = b.title;
  titleEl.replaceChildren(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const next = input.value.trim();
    const changedTitle = save && next && next !== b.title;
    highlight(titleEl, changedTitle ? next : b.title); // hapus kolom edit dulu
    if (changedTitle) { b.title = next; api.update(b.id, { title: next }); }
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', (e) => e.stopPropagation());
}

function row(b) {
  const el = $('row').content.firstElementChild.cloneNode(true);
  const fav = el.querySelector('.fav');
  const letter = () => { fav.replaceChildren(); fav.textContent = (b.title || short(b.url) || '?').charAt(0).toUpperCase(); };
  if (b.favicon) {
    const img = document.createElement('img');
    img.src = b.favicon;
    img.onerror = letter;
    fav.append(img);
  } else letter();
  highlight(el.querySelector('.title'), b.title || short(b.url));
  // Hasil cari: tampilkan nama foldernya juga.
  highlight(el.querySelector('.url'), b.folderTitle ? `${b.folderTitle} · ${short(b.url)}` : short(b.url));
  el.title = b.url;
  el.addEventListener('click', (e) => { if (!e.target.closest('button, input')) api.open(b.url, e.metaKey || e.ctrlKey); });
  el.addEventListener('auxclick', (e) => { if (e.button === 1) api.open(b.url, true); });
  el.addEventListener('dblclick', (e) => { if (e.target.closest('.title')) { e.preventDefault(); editTitle(el, b); } });
  el.querySelector('.edit').addEventListener('click', () => editTitle(el, b));
  el.querySelector('.remove').addEventListener('click', () => api.remove(b.id));
  el.querySelector('.move').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); api.moveMenu(b.id, r.left, r.bottom + 4); });
  // Seret markah ke folder (atau ke "Markah" di judul untuk mengeluarkannya).
  el.draggable = true;
  el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-cell-bookmark', b.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
  return el;
}

// Sasaran seret-lepas: baris folder & judul "Markah".
function dropTarget(el, getFolder) {
  el.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('text/x-cell-bookmark')) return;
    e.preventDefault();
    el.classList.add('drop');
  });
  el.addEventListener('dragleave', () => el.classList.remove('drop'));
  el.addEventListener('drop', (e) => {
    el.classList.remove('drop');
    const id = e.dataTransfer.getData('text/x-cell-bookmark');
    if (id) { e.preventDefault(); api.move(id, getFolder()); }
  });
}

function folderRow(f) {
  const el = $('folderRow').content.firstElementChild.cloneNode(true);
  highlight(el.querySelector('.title'), f.title);
  el.querySelector('.url').textContent = t('{n} item', { n: f.count || 0 });
  el.addEventListener('click', (e) => { if (!e.target.closest('button, input')) openFolder(f.id); });
  el.querySelector('.edit').addEventListener('click', () => editTitle(el, f));
  el.querySelector('.remove').addEventListener('click', () => {
    if (!f.count || confirm(t('Hapus folder "{name}" beserta seluruh isinya?', { name: f.title }))) api.remove(f.id);
  });
  el.querySelector('.move').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); api.moveMenu(f.id, r.left, r.bottom + 4); });
  // Folder juga bisa diseret ke folder lain (atau ke jalur di judul).
  el.draggable = true;
  el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-cell-bookmark', f.id); e.dataTransfer.effectAllowed = 'move'; el.classList.add('dragging'); });
  el.addEventListener('dragend', () => el.classList.remove('dragging'));
  dropTarget(el, () => f.id);
  return el;
}

function openFolder(id) {
  folderId = id;
  $('q').value = '';
  query = '';
  refresh();
}

// Jalur di judul: Markah › Kerja › Proyek A (bisa diklik & jadi sasaran seret).
function renderTrail(trail) {
  $('crumbs').querySelectorAll('.crumb').forEach((el) => el.remove());
  $('rootCrumb').classList.toggle('link', trail.length > 0 && !query);
  if (query) return;
  trail.forEach((f, i) => {
    const sep = document.createElement('span');
    sep.className = 'crumb sep';
    sep.textContent = '›';
    const a = document.createElement('a');
    a.className = 'crumb' + (i < trail.length - 1 ? ' link' : '');
    a.href = '#';
    a.textContent = f.title;
    a.addEventListener('click', (e) => { e.preventDefault(); if (i < trail.length - 1) openFolder(f.id); });
    if (i < trail.length - 1) dropTarget(a, () => f.id);
    $('crumbs').append(sep, a);
  });
}

function render({ items: list, trail = [], missing }) {
  // Folder sudah dihapus (misalnya dari jendela lain): kembali ke paling luar.
  if (missing && !query) { folderId = null; refresh(); return; }
  renderTrail(trail);
  $('newFolder').hidden = !!query;
  $('list').replaceChildren(...list.map((x) => (x.type === 'folder' ? folderRow(x) : row(x))));
  $('list').hidden = list.length === 0;
  $('empty').hidden = list.length > 0;
  $('emptyText').textContent = query ? t('Tidak ada yang cocok dengan "{q}"', { q: query }) : folderId ? t('Folder ini masih kosong') : t('Belum ada markah');
  document.querySelector('.empty .hint').hidden = !!query || !!folderId;
}

const refresh = () => {
  if (document.querySelector('.title-input')) return Promise.resolve(); // jangan ganggu saat mengedit
  return api.list(query, folderId).then(render);
};
let timer;
$('q').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => { query = $('q').value.trim(); refresh(); }, 150);
});
api.onChanged(refresh);
$('rootCrumb').addEventListener('click', (e) => { e.preventDefault(); if (folderId) openFolder(null); });
dropTarget($('rootCrumb'), () => null);
$('newFolder').addEventListener('click', async () => {
  const f = await api.addFolder(t('Folder baru'), folderId);
  await refresh();
  // Langsung ganti nama folder yang baru dibuat.
  const el = [...$('list').querySelectorAll('.row.folder')].find((r) => r.querySelector('.title').textContent === f.title);
  if (el) editTitle(el, f);
});
refresh();
$('q').focus();
