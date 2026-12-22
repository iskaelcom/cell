// Halaman Markah: daftar halaman yang disimpan.
const $ = (id) => document.getElementById(id);
const api = window.bm;
const t = window.i18n.t;
let query = '';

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
  highlight(el.querySelector('.url'), short(b.url));
  el.title = b.url;
  el.addEventListener('click', (e) => { if (!e.target.closest('button, input')) api.open(b.url, e.metaKey); });
  el.addEventListener('auxclick', (e) => { if (e.button === 1) api.open(b.url, true); });
  el.addEventListener('dblclick', (e) => { if (e.target.closest('.title')) { e.preventDefault(); editTitle(el, b); } });
  el.querySelector('.edit').addEventListener('click', () => editTitle(el, b));
  el.querySelector('.remove').addEventListener('click', () => api.remove(b.id));
  return el;
}

function render(list) {
  $('list').replaceChildren(...list.map(row));
  $('list').hidden = list.length === 0;
  $('empty').hidden = list.length > 0;
  $('emptyText').textContent = query ? t('Tidak ada yang cocok dengan "{q}"', { q: query }) : t('Belum ada markah');
  document.querySelector('.empty .hint').hidden = !!query;
}

const refresh = () => {
  if (document.querySelector('.title-input')) return; // jangan ganggu saat mengedit
  api.list(query).then(render);
};
let timer;
$('q').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => { query = $('q').value.trim(); refresh(); }, 150);
});
api.onChanged(refresh);
refresh();
$('q').focus();
