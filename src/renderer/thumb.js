// Thumbnail screenshot melayang.
const $ = (id) => document.getElementById(id);
const api = window.thumb;
const tip = (name) => { $('img').title = `${name}\n${window.i18n.t('Klik buka · seret kirim')}`; };
api.onShow(({ src, name, full, pending, search }) => {
  $('img').src = src;
  tip(name);
  $('search').textContent = search.label;
  $('search').title = search.title;
  $('badge').hidden = !full;
  $('card').classList.toggle('pending', !!pending);
  requestAnimationFrame(() => requestAnimationFrame(() => $('card').classList.add('in')));
});
api.onReady((name) => { $('card').classList.remove('pending'); tip(name); });
api.onLeave(() => { $('card').classList.remove('in'); $('card').classList.add('out'); });
$('img').addEventListener('click', () => api.send('thumb:open'));
$('img').addEventListener('dragstart', (e) => { e.preventDefault(); api.send('thumb:drag'); });
$('edit').addEventListener('click', () => api.send('thumb:edit'));
$('search').addEventListener('click', () => api.send('thumb:search'));
$('reveal').addEventListener('click', () => api.send('thumb:reveal'));
$('close').addEventListener('click', () => { $('card').classList.add('out'); setTimeout(() => api.send('thumb:close'), 250); });
$('card').addEventListener('mouseenter', () => api.send('thumb:hover'));
$('card').addEventListener('mouseleave', () => api.send('thumb:unhover'));
