// Popup markah (bintang / ⌘D), seperti Chrome.
const $ = (id) => document.getElementById(id);
const api = window.bk;
const t = window.i18n.t;
const NEW = '__new__';
let state = null;
let original = null; // untuk Esc: kembalikan perubahan
let closing = false;

function render(s) {
  state = s;
  if (s.fresh || !original) original = { title: s.title, folderId: s.folderId };
  $('heading').textContent = t(s.isNew ? 'Markah ditambahkan' : 'Edit markah');
  if (document.activeElement !== $('name')) $('name').value = s.title;
  selected = s.folderId || '';
  renderFolder();
  closeList();
  $('newFolderRow').hidden = true;
  fit();
}
// ---- Pilihan folder (daftar buatan Cell, bukan <select> bawaan) ----
let selected = ''; // '' = paling luar
let listIndex = 0;
const FOLDER_D = 'M2 4.5c0-.8.7-1.5 1.5-1.5h3l1.5 1.5h4.5c.8 0 1.5.7 1.5 1.5v5.5c0 .8-.7 1.5-1.5 1.5h-9c-.8 0-1.5-.7-1.5-1.5z';
const icon = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  for (const part of d.split('|')) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', part); s.append(p); }
  return s;
};
const options = () => [
  { id: '', title: t('Paling luar (tanpa folder)'), depth: 0 },
  ...state.folders,
  { id: NEW, title: t('Folder baru…'), depth: 0 },
];
function renderFolder() {
  const cur = options().find((o) => o.id === selected);
  $('folderLabel').textContent = cur ? cur.title : t('Paling luar (tanpa folder)');
}
function renderList() {
  $('folderList').replaceChildren(...options().map((o, i) => {
    const el = document.createElement('div');
    el.className = 'opt' + (o.id === selected ? ' chosen' : '') + (i === listIndex ? ' active' : '') + (o.id === NEW ? ' new' : '');
    el.setAttribute('role', 'option');
    el.style.paddingLeft = `${10 + o.depth * 16}px`;
    el.append(icon(o.id === NEW ? 'M8 3.5v9M3.5 8h9' : o.id === '' ? 'M3 3.5h10v9H3z' : FOLDER_D));
    const label = document.createElement('span');
    label.textContent = o.title;
    el.append(label);
    if (o.id === selected) el.append(icon('m3.5 8.5 3 3 6-7'));
    el.onmousedown = (e) => { e.preventDefault(); choose(o.id); };
    el.onmousemove = () => { if (listIndex !== i) { listIndex = i; renderList(); } };
    return el;
  }));
  $('folderList').querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}
function openList() {
  listIndex = Math.max(0, options().findIndex((o) => o.id === selected));
  $('folderList').hidden = false;
  $('folderBtn').setAttribute('aria-expanded', 'true');
  renderList();
  fit();
}
function closeList() {
  $('folderList').hidden = true;
  $('folderBtn').setAttribute('aria-expanded', 'false');
  fit();
}
function choose(id) {
  closeList();
  if (id === NEW) {
    $('newFolderRow').hidden = false;
    $('newFolderName').value = '';
    $('newFolderName').focus();
    fit();
    return;
  }
  selected = id;
  state.folderId = id || null; // folder baru nanti dibuat di dalam folder ini
  $('newFolderRow').hidden = true;
  renderFolder();
  save();
  $('folderBtn').focus();
}
$('folderBtn').addEventListener('click', () => ($('folderList').hidden ? openList() : closeList()));
$('folderBtn').addEventListener('keydown', (e) => {
  const open = !$('folderList').hidden;
  const n = options().length;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!open) { openList(); return; }
    listIndex = (listIndex + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    renderList();
  } else if ((e.key === 'Enter' || e.key === ' ') && open) {
    e.preventDefault(); e.stopPropagation();
    choose(options()[listIndex].id);
  } else if (e.key === 'Escape' && open) {
    e.preventDefault(); e.stopPropagation();
    closeList();
  }
});

const fit = () => requestAnimationFrame(() => api.send('bk:resize', $('panel').getBoundingClientRect().height));

// Simpan nama & folder yang sedang tampil.
const save = () => {
  if (!state) return;
  api.send('bk:save', { title: $('name').value, folderId: selected || null });
};
const done = () => { if (closing) return; closing = true; save(); api.send('bk:close'); };

const createFolder = () => {
  const name = $('newFolderName').value.trim();
  if (!name) { $('newFolderName').focus(); return; }
  // Folder baru dibuat di dalam folder yang terpilih sebelumnya.
  api.send('bk:newFolder', name, selected || null);
};
$('createFolder').addEventListener('click', createFolder);
$('newFolderName').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); createFolder(); }
  if (e.key === 'Escape') { e.stopPropagation(); $('newFolderRow').hidden = true; fit(); $('folderBtn').focus(); }
});
$('panel').addEventListener('submit', (e) => { e.preventDefault(); done(); });
$('remove').addEventListener('click', () => { closing = true; api.send('bk:remove'); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    // Batalkan perubahan nama/folder, markah tetap ada.
    closing = true;
    if (original) api.send('bk:save', original);
    api.send('bk:close');
  }
});
// Klik di luar popup: simpan lalu tutup (Cell menutup popup saat kehilangan fokus).
addEventListener('blur', () => { if (!closing) save(); });
api.onState((s) => {
  closing = false;
  render(s);
  if (s.fresh) { $('name').focus(); $('name').select(); }
});
