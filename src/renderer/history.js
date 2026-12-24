// Halaman Riwayat: daftar situs yang pernah dibuka, dikelompokkan per hari.
const $ = (id) => document.getElementById(id);
const api = window.ch;
const t = window.i18n.t;
const LOCALE = window.i18n.lang === 'en' ? 'en-US' : 'id-ID';
let query = '';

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

function row(e) {
  const el = $('row').content.firstElementChild.cloneNode(true);
  const fav = el.querySelector('.fav');
  const letter = () => { fav.replaceChildren(); fav.textContent = (e.title || short(e.url) || '?').charAt(0).toUpperCase(); };
  if (e.favicon) {
    const img = document.createElement('img');
    img.src = e.favicon;
    img.onerror = letter;
    fav.append(img);
  } else letter();
  highlight(el.querySelector('.title'), e.title || short(e.url));
  highlight(el.querySelector('.url'), short(e.url));
  el.querySelector('.time').textContent = new Date(e.visitedAt).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  el.title = e.url;
  // Klik: buka di tab baru. ⌘-klik / klik tengah: buka di latar belakang.
  el.addEventListener('click', (ev) => { if (!ev.target.closest('.remove')) api.open(e.url, ev.metaKey || ev.ctrlKey); });
  el.addEventListener('auxclick', (ev) => { if (ev.button === 1) api.open(e.url, true); });
  el.querySelector('.remove').addEventListener('click', () => api.remove([e.id], query).then(render));
  return el;
}

function render(data) {
  $('off').hidden = data.enabled;
  $('privateNote').hidden = !data.private;
  document.querySelector('h1').textContent = t(data.private ? 'Riwayat Privat' : 'Riwayat');
  document.title = t(data.private ? 'Riwayat Privat' : 'Riwayat');
  $('clear').disabled = data.total === 0;
  const groups = new Map();
  for (const e of data.entries) {
    const label = dayLabel(e.visitedAt);
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(e);
  }
  $('days').replaceChildren(...[...groups].map(([label, list]) => {
    const day = document.createElement('section');
    day.className = 'day';
    const h = document.createElement('h2');
    h.textContent = label;
    const card = document.createElement('div');
    card.className = 'card';
    card.append(...list.map(row));
    day.append(h, card);
    return day;
  }));
  $('empty').hidden = data.entries.length > 0;
  $('emptyText').textContent = query ? t('Tidak ada yang cocok dengan "{q}"', { q: query }) : t('Belum ada riwayat');
}

const refresh = () => api.list(query).then(render);
let timer;
$('q').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => { query = $('q').value.trim(); refresh(); }, 150);
});
$('clear').onclick = () => { if (confirm(t('Hapus semua riwayat penjelajahan?'))) api.clear().then(render); };
api.onChanged(refresh);
refresh();
$('q').focus();
