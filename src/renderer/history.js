// Halaman Riwayat: daftar situs yang pernah dibuka, dikelompokkan per hari.
const $ = (id) => document.getElementById(id);
const api = window.ch;
const t = window.i18n.t;
const LOCALE = window.i18n.lang === 'en' ? 'en-US' : 'id-ID';
let query = '';
let view = null; // 'list' | 'trails' | 'recall'

function dayLabel(ms) {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return t('Hari ini');
  if (d.toDateString() === yesterday.toDateString()) return t('Kemarin');
  return d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

const short = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

// Tandai kata yang dicari tanpa memakai innerHTML.
function highlight(el, text) {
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

function favicon(fav, e) {
  const letter = () => { fav.replaceChildren(); fav.textContent = (e.title || short(e.url) || '?').charAt(0).toUpperCase(); };
  if (!e.favicon) { letter(); return; }
  const img = document.createElement('img');
  img.src = e.favicon;
  img.onerror = letter;
  fav.append(img);
}

const clock = (ms) => new Date(ms).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });

function row(e) {
  const el = $('row').content.firstElementChild.cloneNode(true);
  favicon(el.querySelector('.fav'), e);
  highlight(el.querySelector('.title'), e.title || short(e.url));
  highlight(el.querySelector('.url'), short(e.url));
  el.querySelector('.time').textContent = clock(e.visitedAt);
  el.title = e.url;
  // Klik: buka di tab baru. ⌘-klik / klik tengah: buka di latar belakang.
  el.addEventListener('click', (ev) => { if (!ev.target.closest('.remove')) api.open(e.url, ev.metaKey || ev.ctrlKey); });
  el.addEventListener('auxclick', (ev) => { if (ev.button === 1) api.open(e.url, true); });
  el.querySelector('.remove').addEventListener('click', () => api.remove([e.id], query).then(render));
  return el;
}

// Bagian yang sama di kedua tampilan: catatan di atas, judul, tombol hapus semua.
function renderFrame(data) {
  $('off').hidden = data.enabled;
  $('privateNote').hidden = !data.private;
  document.querySelector('h1').textContent = t(data.private ? 'Riwayat Privat' : 'Riwayat');
  document.title = t(data.private ? 'Riwayat Privat' : 'Riwayat');
  $('clear').disabled = data.total === 0;
  for (const b of $('views').children) {
    b.setAttribute('aria-selected', String(b.dataset.view === view));
    if (b.dataset.view === 'recall') b.hidden = data.private;
  }
  const recall = view === 'recall';
  $('q').placeholder = t(recall ? 'Tulis yang kamu ingat' : 'Cari judul atau alamat');
  if (!recall) $('recallIntro').hidden = $('recallFoot').hidden = true;
  $('tryRecall').hidden = view !== 'list' || !query || !data.recall;
}

// Kelompokkan per hari; content(list) = isi satu hari.
function renderDays(items, timeOf, content, labelOf = (e) => dayLabel(timeOf(e))) {
  const groups = new Map();
  for (const e of items) {
    const label = labelOf(e);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(e);
  }
  $('days').replaceChildren(...[...groups].map(([label, list]) => {
    const day = document.createElement('section');
    day.className = 'day';
    const h = document.createElement('h2');
    h.textContent = label;
    day.append(h, ...content(list));
    return day;
  }));
}

function render(data) {
  if (view !== 'list') return;
  renderFrame(data);
  $('intro').hidden = $('more').hidden = $('foldAll').hidden = true;
  renderDays(data.entries, (e) => e.visitedAt, (list) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.append(...list.map(row));
    return [card];
  });
  $('empty').hidden = data.entries.length > 0;
  $('emptyText').textContent = query ? t('Tidak ada yang cocok dengan "{q}"', { q: query }) : t('Belum ada riwayat');
}

// Jawaban yang datang terlambat (ketikan atau tampilan sudah berganti) diabaikan.
let turn = 0;
async function refresh() {
  const mine = ++turn;
  const data = await (view === 'trails' ? api.trails(query, window.trailView.limit) : view === 'recall' ? api.recall(query) : api.list(query));
  if (mine !== turn) return;
  if (view === null) { view = data.view === 'trails' || (data.view === 'recall' && !data.private) ? data.view : 'list'; if (view !== 'list') { refresh(); return; } }
  if (view === 'trails') window.trailView.render(data); else if (view === 'recall') window.recallView.render(data); else render(data);
}
function show(next) {
  if (!next || next === view) return;
  view = next;
  api.setView(view);
  scrollTo(0, 0);
  refresh();
}
$('views').onclick = (e) => show(e.target.dataset?.view);
$('tryRecall').onclick = () => show('recall');
api.onHash((hash) => { if (hash === 'recall') { show('recall'); $('q').select(); } });
// Jejak dinyalakan dari Pengaturan selagi halaman ini tidak dilihat.
document.addEventListener('visibilitychange', () => { if (!document.hidden && view === 'trails') refresh(); });
let timer;
$('q').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => { query = $('q').value.trim(); refresh(); }, 150);
});
$('clear').onclick = () => {
  if (view === 'recall') { if (confirm(t('Hapus semua ingatan? Riwayat tidak ikut dihapus.'))) api.recallClear().then(refresh); return; }
  if (confirm(t('Hapus semua riwayat penjelajahan?'))) api.clear().then(refresh);
};
api.onChanged(refresh);
api.onRecallChanged(() => { if (view === 'recall') refresh(); });
api.onOpenChanged(() => { if (view === 'trails') refresh(); });
refresh();
$('q').focus();
