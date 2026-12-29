// Bar "Cari di halaman".
const $ = (id) => document.getElementById(id);
const api = window.finder;
const t = window.i18n.t;
const q = $('q');
let timer;

function setResult({ matches, active, empty }) {
  $('bar').classList.toggle('none', !empty && matches === 0);
  $('count').textContent = empty ? '' : matches === 0 ? t('Tidak ada') : `${active}/${matches}`;
  $('prev').disabled = $('next').disabled = !matches;
}

q.addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => api.send('find:query', q.value), 120); // cari sambil mengetik
});
q.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); api.send('find:next', e.shiftKey); }
  if (e.key === 'Escape') { e.preventDefault(); api.send('find:close'); }
  if (e.key === 'g' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); api.send('find:next', e.shiftKey); }
});
$('prev').onclick = () => api.send('find:next', true);
$('next').onclick = () => api.send('find:next', false);
$('close').onclick = () => api.send('find:close');

api.onOpen((text, force) => {
  if (text && (force || !q.value)) q.value = text;
  q.focus();
  q.select();
  if (q.value) api.send('find:query', q.value);
  else setResult({ empty: true });
});
api.onResult(setResult);
setResult({ empty: true });
