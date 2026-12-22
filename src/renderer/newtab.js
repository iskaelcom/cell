// Halaman tab baru: jam, tanggal, dan situs yang paling sering dibuka.
const $ = (id) => document.getElementById(id);
const api = window.nt;
const LOCALE = window.i18n.lang === 'en' ? 'en-US' : 'id-ID';

function tick() {
  const now = new Date();
  $('clock').textContent = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  $('date').textContent = now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

function tile(site) {
  const el = $('tile').content.firstElementChild.cloneNode(true);
  const fav = el.querySelector('.fav');
  // Nama pendek: bagian judul sebelum pemisah ("GitHub · Change is constant" → "GitHub").
  // Tanpa judul halaman depan: pakai nama situs ("en.wikipedia.org" → "wikipedia").
  const short = (site.title || '').split(/\s[|·–—-]\s/)[0].trim();
  const fromHost = site.host.split('.').slice(-2, -1)[0] || site.host;
  const name = short && short.length <= 24 ? short : fromHost;
  const letter = () => { fav.replaceChildren(); fav.textContent = name.charAt(0).toUpperCase(); };
  if (site.favicon) {
    const img = document.createElement('img');
    img.src = site.favicon;
    img.onerror = letter;
    fav.append(img);
  } else letter();
  el.querySelector('.name').textContent = name;
  el.title = `${site.title || site.host}\n${site.url}`;
  el.addEventListener('click', (e) => {
    e.preventDefault();
    if (e.target.closest('.hide')) { api.hide(site.host).then(render); return; }
    api.open(site.url, e.metaKey);
  });
  el.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); api.open(site.url, true); } });
  return el;
}

function render(sites) {
  $('sites').replaceChildren(...sites.map(tile));
  $('empty').hidden = sites.length > 0;
}

tick();
setInterval(tick, 1000);
api.sites().then(render);
