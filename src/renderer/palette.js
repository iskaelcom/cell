// Command palette (⌘K).
const $ = (id) => document.getElementById(id);
const api = window.cp;
const t = window.i18n.t;
let items = [];
let sel = 0;
let timer;

const HEADS = { open: '', search: '', tab: 'Tab Terbuka', command: 'Perintah', bookmark: 'Markah', history: 'Riwayat', found: 'Ditemukan di Tab' };
let mode = 'all'; // 'text': cari isi halaman di semua tab
const ICONS = {
  search: 'M7 11.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zM10.5 10.5l3 3',
  open: 'M6 3.5H3.5v9h9V10M9 3h4v4M13 3 7.5 8.5',
  command: 'M4 5.5 6.5 8 4 10.5M8 11h4',
  bookmark: 'm8 2.3 1.7 3.5 3.9.6-2.8 2.7.7 3.8L8 11.1l-3.5 1.8.7-3.8-2.8-2.7 3.9-.6z',
  history: 'M8 2.2A5.8 5.8 0 1 1 2.2 8M8 4.8V8l2.2 1.6',
  found: 'M2.5 4.5h11v8h-11zM2.5 7h11',
  tab: 'M2.5 4.5h11v8h-11zM2.5 7h11',
};
const icon = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
};

function render() {
  const out = [];
  let last = null;
  items.forEach((it, i) => {
    const head = HEADS[it.kind];
    if (head && head !== last) { const h = document.createElement('div'); h.className = 'head'; h.textContent = t(head); out.push(h); }
    last = head;
    if (it.kind === 'info') { out.push(Object.assign(document.createElement('div'), { className: 'info', textContent: it.title })); return; }
    const el = document.createElement('div');
    el.className = 'item' + (i === sel ? ' sel' : '');
    el.setAttribute('role', 'option');
    const ic = document.createElement('span');
    ic.className = 'ic';
    if (it.favicon) { const img = document.createElement('img'); img.src = it.favicon; img.onerror = () => { img.replaceWith(icon(ICONS[it.kind])); }; ic.append(img); }
    else ic.append(icon(ICONS[it.kind] || ICONS.command));
    const title = document.createElement('span'); title.className = 'title'; title.textContent = it.title;
    el.append(ic, title);
    if (it.sub && it.at) {
      const sub = document.createElement('span'); sub.className = 'sub'; const m = document.createElement('mark'); m.textContent = it.sub.slice(it.at[0], it.at[1]);
      sub.append(it.sub.slice(0, it.at[0]), m, it.sub.slice(it.at[1])); el.append(sub);
    } else if (it.sub) { const sub = document.createElement('span'); sub.className = 'sub'; sub.textContent = it.sub.replace(/^https?:\/\/(www\.)?/, ''); el.append(sub); }
    else el.append(Object.assign(document.createElement('span'), { className: 'sub' }));
    if (it.active) el.append(Object.assign(document.createElement('span'), { className: 'dot', title: t('Tab aktif') }));
    if (it.keys) el.append(Object.assign(document.createElement('span'), { className: 'keys', textContent: it.keys }));
    el.onmousedown = (e) => { e.preventDefault(); api.send('cp:run', i); };
    el.onmousemove = () => { if (sel !== i) { sel = i; render(); } };
    out.push(el);
  });
  $('list').replaceChildren(...out);
  $('list').querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  requestAnimationFrame(() => api.send('cp:resize', $('panel').getBoundingClientRect().height));
}

api.onResults((text, list) => {
  // Hasil untuk ketikan lama (datang terlambat) diabaikan, supaya pilihan ↑/↓ tidak kembali ke atas.
  if (text !== $('q').value) return;
  items = list;
  sel = 0;
  render();
});
api.onOpen((next = 'all') => {
  mode = next;
  $('q').value = '';
  $('q').placeholder = t(mode === 'text' ? 'Cari teks di semua tab yang terbuka' : 'Cari tab, perintah, markah, atau riwayat');
  $('q').focus();
});
$('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => api.send('cp:query', $('q').value), mode === 'text' ? 250 : 60); });
$('q').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = items.filter((x) => x.kind !== 'info').length; // keterangan selalu paling bawah dan tidak bisa dipilih
    if (!n) return;
    sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
    render();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    clearTimeout(timer);
    if (items.length) api.send('cp:run', sel);
  } else if (e.key === 'Escape') {
    api.send('cp:close');
  }
});
