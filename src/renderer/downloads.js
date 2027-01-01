// Popup riwayat download.
const $ = (id) => document.getElementById(id);
const api = window.dl;
const t = window.i18n.t;
const LOCALE = window.i18n.lang === 'en' ? 'en-US' : 'id-ID';

const KIND = [
  [/^(png|jpe?g|gif|webp|svg|avif|heic|bmp|ico)$/, 'img'],
  [/^(pdf|docx?|xlsx?|pptx?|txt|md|csv|rtf|pages|numbers|key|epub)$/, 'doc'],
  [/^(zip|rar|7z|tar|gz|tgz|bz2|xz|dmg|pkg|iso)$/, 'zip'],
  [/^(mp4|mov|mkv|webm|avi|mp3|m4a|wav|flac|ogg|aac)$/, 'media'],
];

function size(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const v = bytes / 1024 ** i;
  return `${v.toLocaleString(LOCALE, { maximumFractionDigits: v < 10 && i > 0 ? 1 : 0 })} ${units[i]}`;
}

function when(ms) {
  const d = new Date(ms);
  const now = new Date();
  const time = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return time;
  const yesterday = new Date(now - 86400000);
  if (d.toDateString() === yesterday.toDateString()) return t('kemarin {time}', { time });
  return d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

// Sisa waktu, dibulatkan kasar.
function remaining(s) {
  if (s < 60) return t('sisa {n} detik', { n: Math.max(1, Math.round(s)) });
  if (s < 3600) return t('sisa {n} menit', { n: Math.round(s / 60) });
  return t('sisa {h} jam {m} menit', { h: Math.floor(s / 3600), m: Math.round((s % 3600) / 60) % 60 });
}

// Unduhan yang dipecah: bilahnya terisi di beberapa tempat sekaligus.
function drawParts(bar, gaps) {
  const done = [];
  let at = 0;
  for (const [from, to] of [...gaps, [1, 1]]) { if (from > at) done.push([at, from]); at = Math.max(at, to); }
  bar.classList.add('parts');
  bar.replaceChildren(...done.map(([a, b]) => { const i = document.createElement('i'); i.style.left = `${a * 100}%`; i.style.width = `${(b - a) * 100}%`; return i; }));
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

function row(d) {
  const li = $('row').content.firstElementChild.cloneNode(true);
  const ext = (d.filename.split('.').pop() || '').toLowerCase();
  const extEl = li.querySelector('.ext');
  extEl.textContent = ext.length <= 4 ? ext.toUpperCase() : 'FILE';
  const kind = KIND.find(([re]) => re.test(ext));
  if (kind) extEl.classList.add(kind[1]);

  li.querySelector('.name').textContent = d.filename;
  li.title = d.path;
  if (d.queued) li.querySelector('.resume').title = t('Mulai sekarang');
  const meta = li.querySelector('.meta');
  const liveEl = li.querySelector('.live');
  const source = hostOf(d.page) || hostOf(d.url);
  const bar = li.querySelector('.bar');

  if (d.state === 'progressing') {
    li.classList.add('progressing', d.resumable ? 'held' : 'running');
    if (d.resumable) li.classList.add('resumable');
    if (d.progress != null && !d.total) {
      const percent = Math.round(d.progress * 100);
      bar.querySelector('i').style.width = `${percent}%`;
      meta.textContent = percent === 100 ? t('Menyusun video…') : t('{done} diunduh · {n}%', { done: size(d.received), n: percent });
    } else if (d.total) {
      bar.querySelector('i').style.width = `${Math.round((d.received / d.total) * 100)}%`;
      meta.textContent = t('{done} dari {total}', { done: size(d.received), total: size(d.total) });
    } else {
      bar.classList.add('indeterminate');
      meta.textContent = t('{done} diunduh…', { done: size(d.received) });
    }
    if (d.gaps) drawParts(bar, d.gaps);
    if (!d.resumable && d.speed !== null) {
      if (d.left !== null) meta.textContent += ` · ${remaining(d.left)}`;
      liveEl.textContent = [d.connections > 1 && t('{n} bagian', { n: d.connections }), t('{size}/dtk', { size: size(d.speed) })].filter(Boolean).join(' · ');
      liveEl.hidden = false;
    }
    if (d.resumable) { bar.classList.remove('indeterminate'); meta.textContent = `${t(d.queued ? 'Menunggu giliran' : d.paused ? 'Dijeda' : 'Terputus')} · ${meta.textContent}`; }
  } else if (d.state === 'completed') {
    li.classList.add('done');
    li.classList.toggle('disguise', !!d.disguise);
    if (!d.exists) li.classList.add('missing');
    meta.textContent = [d.disguise && t('File ini menyamar'), d.exists ? size(d.total) : t('File sudah dihapus'), source, when(d.endedAt || d.startedAt)].filter(Boolean).join(' · ');
  } else {
    li.classList.add('failed');
    if (d.resumable) li.classList.add('resumable');
    meta.textContent = d.resumable && !d.total && d.progress != null ? `${t('Terputus')} · ${t('{done} diunduh · {n}%', { done: size(d.received), n: Math.round(d.progress * 100) })}`
      : d.resumable ? `${t('Terputus')} · ${t('{done} dari {total}', { done: size(d.received), total: size(d.total) })}`
      : [t(d.state === 'cancelled' ? 'Dibatalkan' : 'Gagal'), source].filter(Boolean).join(' · ');
  }

  if (d.state === 'completed' && d.exists) {
    li.classList.add('openable');
    li.addEventListener('click', (e) => { if (!e.target.closest('.act')) api.send('dlp:open', d.id); });
  }
  const act = (cls, channel) => li.querySelector('.' + cls).addEventListener('click', (e) => { e.stopPropagation(); api.send(channel, d.id); });
  act('pause', 'dlp:pause');
  act('resume', 'dlp:resume');
  act('retry', 'dlp:retry');
  act('cancel', 'dlp:cancel');
  act('reveal', 'dlp:reveal');
  act('remove', 'dlp:remove');
  return li;
}

function render(list) {
  $('list').replaceChildren(...list.map(row));
  $('empty').hidden = list.length > 0;
  const active = list.filter((d) => d.state === 'progressing' && !d.resumable).length;
  $('count').textContent = active ? t('{n} berjalan', { n: active }) : list.length ? t('{n} file', { n: list.length }) : '';
  $('clear').disabled = !list.some((d) => d.state !== 'progressing');
}

$('clear').onclick = () => api.send('dlp:clear');
$('folder').onclick = () => api.send('dlp:folder');
addEventListener('keydown', (e) => { if (e.key === 'Escape') api.send('dlp:close'); });
api.onList(render);
new ResizeObserver(() => api.send('dlp:resize', $('panel').getBoundingClientRect().height)).observe($('panel'));
