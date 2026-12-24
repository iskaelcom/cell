// Lapisan belakang jendela intip: latar gelap (klik = tutup) dan bilah judul di atas halaman intip.
const $ = (id) => document.getElementById(id);
const t = (s, v) => window.i18n?.t(s, v) ?? s;
const host = (u) => { try { return new URL(u).host; } catch { return u; } };

window.peek.onState(({ title, url, loading, private: p }) => {
  $('title').textContent = title || host(url) || t('Memuat…');
  $('url').textContent = host(url);
  $('spin').hidden = !loading;
  $('mask').hidden = !p;
});
window.peek.onFrame(({ x, width, top }) => {
  const bar = $('bar');
  bar.style.left = x + 'px';
  bar.style.width = width + 'px';
  bar.style.top = top + 'px';
});
$('close').onclick = () => window.peek.send('pk:close');
$('openTab').onclick = () => window.peek.send('pk:openTab');
document.body.addEventListener('mousedown', (e) => { if (e.target === document.body) window.peek.send('pk:close'); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.peek.send('pk:close'); });
