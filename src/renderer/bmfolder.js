// Popup isi folder markah (dari bilah markah). Item bisa diseret: atas/bawah = urutkan,
// tengah subfolder = masukkan, ke tombol ‹ = keluarkan ke folder induk.
const $ = (id) => document.getElementById(id);
const api = window.bf;
const t = window.i18n.t;
const FOLDER = 'M2 4.5c0-.8.7-1.5 1.5-1.5h3l1.5 1.5h4.5c.8 0 1.5.7 1.5 1.5v5.5c0 .8-.7 1.5-1.5 1.5h-9c-.8 0-1.5-.7-1.5-1.5z';
const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

let dragId = null; // id yang sedang diseret DARI popup ini
// Seretan dari bilah markah (lapisan lain) juga diterima: id-nya dibawa lewat dataTransfer.
const BM_TYPE = 'text/x-cell-bm';
const carrying = (e) => !!dragId || e.dataTransfer.types.includes(BM_TYPE);
const draggedId = (e) => dragId || e.dataTransfer.getData(BM_TYPE);
const clearDrop = () => document.querySelectorAll('.drop-before, .drop-after, .drop-into, .drop').forEach((e) => e.classList.remove('drop-before', 'drop-after', 'drop-into', 'drop'));
function zoneOf(el, y, isFolder) {
  const r = el.getBoundingClientRect();
  const f = (y - r.top) / r.height;
  if (isFolder && f > 0.25 && f < 0.75) return 'into';
  return f < 0.5 ? 'before' : 'after';
}

function item(b) {
  const el = document.createElement('div');
  el.className = 'item';
  el.title = b.folder ? b.title : `${b.title}\n${b.url}`;
  const ic = document.createElement('span');
  ic.className = 'ic' + (b.folder ? ' folder' : '');
  if (b.folder) ic.append(svg(FOLDER));
  else if (b.favicon) { const img = document.createElement('img'); img.src = b.favicon; img.onerror = () => { ic.textContent = (b.title || '?').charAt(0).toUpperCase(); }; ic.append(img); }
  else ic.textContent = (b.title || hostOf(b.url) || '?').charAt(0).toUpperCase();
  const label = document.createElement('span');
  label.className = 't';
  label.textContent = b.title || hostOf(b.url);
  el.append(ic, label);
  if (b.folder) { const c = svg('m6 4 4 4-4 4'); c.classList.add('chev'); el.append(c); }
  el.addEventListener('click', (e) => (b.folder ? api.send('bf:enter', b.id) : api.send('bf:open', b.url, e.metaKey || e.ctrlKey)));
  el.addEventListener('auxclick', (e) => { if (e.button === 1 && !b.folder) api.send('bf:open', b.url, true); });
  // Seret
  el.draggable = true;
  el.addEventListener('dragstart', (e) => { dragId = b.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.url || b.title); e.dataTransfer.setData(BM_TYPE, b.id); el.classList.add('dragging'); api.send('bf:drag', true); });
  el.addEventListener('dragend', () => { dragId = null; el.classList.remove('dragging'); clearDrop(); api.send('bf:drag', false); if (pending) { const d = pending; pending = null; render(d); } });
  el.addEventListener('dragover', (e) => { if (!carrying(e) || dragId === b.id) return; e.preventDefault(); clearDrop(); el.classList.add('drop-' + zoneOf(el, e.clientY, b.folder)); });
  el.addEventListener('drop', (e) => {
    const id = carrying(e) && draggedId(e);
    if (!id || id === b.id) return;
    e.preventDefault();
    const zone = zoneOf(el, e.clientY, b.folder);
    clearDrop();
    api.send('bf:place', id, b.id, zone);
    dragId = null;
  });
  return el;
}

$('back').addEventListener('click', () => api.send('bf:back'));
$('back').addEventListener('dragover', (e) => { if (carrying(e)) { e.preventDefault(); clearDrop(); $('back').classList.add('drop'); } });
$('back').addEventListener('dragleave', () => $('back').classList.remove('drop'));
$('back').addEventListener('drop', (e) => { const id = carrying(e) && draggedId(e); if (!id) return; e.preventDefault(); clearDrop(); api.send('bf:place', id, null, 'out'); dragId = null; });
addEventListener('keydown', (e) => { if (e.key === 'Escape') api.send('bf:close'); });
// Jatuhkan di area kosong popup (misalnya folder masih kosong): masukkan ke folder yang sedang dibuka.
$('panel').addEventListener('dragover', (e) => { if (carrying(e) && !e.target.closest('.item, #back')) e.preventDefault(); });
$('panel').addEventListener('drop', (e) => {
  if (e.defaultPrevented || e.target.closest('.item, #back')) return;
  const id = carrying(e) && draggedId(e);
  if (!id) return;
  e.preventDefault();
  clearDrop();
  api.send('bf:place', id, null, 'here');
  dragId = null;
});

let pending = null; // daftar yang datang saat menyeret, digambar setelahnya
function render(data) {
  if (dragId) { pending = data; return; }
  const { title, canBack, items, rename } = data;
  if (!$('title').querySelector('input')) $('title').textContent = title;
  $('back').hidden = !canBack;
  $('list').replaceChildren(...items.map(item));
  $('empty').hidden = items.length > 0;
  $('empty').textContent = t('Folder ini masih kosong');
  requestAnimationFrame(() => api.send('bf:resize', $('panel').getBoundingClientRect().height));
  if (rename) startRename();
}
api.onList(render);

// Ganti nama folder yang sedang dibuka: klik ganda judul (atau klik kanan → Ganti Nama… di bilah).
function startRename() {
  const el = $('title');
  if (el.querySelector('input')) return;
  const old = el.textContent;
  const input = document.createElement('input');
  input.id = 'renameInput';
  input.value = old;
  input.maxLength = 100;
  input.spellcheck = false;
  el.replaceChildren(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const next = input.value.trim();
    el.textContent = save && next ? next : old;
    if (save && next && next !== old) api.send('bf:rename', next);
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // Esc di sini membatalkan nama, bukan menutup popup
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}
$('title').addEventListener('dblclick', startRename);
