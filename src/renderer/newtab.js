// Halaman tab baru: jam, tanggal, dan situs yang paling sering dibuka.
const $ = (id) => document.getElementById(id);
const api = window.nt;
const LOCALE = window.i18n.lang === 'en' ? 'en-US' : 'id-ID';

// Pengaturan jam (panel ⚙︎ / Pengaturan): tampil, format 24/12 jam, detik.
let clock = { clock: true, clockFormat: '24', seconds: false };
function tick() {
  const now = new Date();
  $('clock').hidden = $('date').hidden = !clock.clock;
  $('clock').textContent = now.toLocaleTimeString(LOCALE, {
    hour: '2-digit', minute: '2-digit', ...(clock.seconds ? { second: '2-digit' } : {}), hour12: clock.clockFormat === '12',
  });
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
    api.open(site.url, e.metaKey || e.ctrlKey);
  });
  el.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); api.open(site.url, true); } });
  return el;
}

// Latar (opsional): warna, gradasi, atau gambar. Warna teks mengikuti gelap/terangnya latar.
let paintNow = '';
function paintBg(paint) {
  const key = JSON.stringify(paint || null);
  if (key === paintNow) return; // tidak berubah: gambar tidak dimuat ulang
  paintNow = key;
  const root = document.documentElement;
  if (!paint) { delete root.dataset.bg; document.body.style.background = ''; return; }
  root.dataset.bg = paint.dark ? 'dark' : 'light';
  document.body.style.background = paint.image
    ? `linear-gradient(rgba(0,0,0,${paint.shade}), rgba(0,0,0,${paint.shade})), url("${paint.image}") center / cover no-repeat fixed ${paint.base}`
    : `${paint.background} fixed`;
}

let showSites = true;
function render(sites) {
  $('sites').replaceChildren(...sites.map(tile));
  $('sites').hidden = !showSites;
  $('empty').hidden = !showSites || sites.length > 0;
}
// Situs favorit bisa dimatikan (panel ⚙︎ atau Pengaturan).
const loadSites = () => api.config().then((c) => { showSites = c.sites; clock = c; paintBg(c.bg?.paint); tick(); return api.sites(); }).then(render);

// ---- Jadwal sholat (opsional, Pengaturan → Umum) ----
const PRAYER_NAMES = { fajr: 'Subuh', sunrise: 'Terbit', dhuhr: 'Dzuhur', asr: 'Ashar', maghrib: 'Maghrib', isha: 'Isya' };
let prayerCity = null;
function renderPrayer() {
  const box = $('prayer');
  box.hidden = !prayerCity;
  if (!prayerCity) return;
  const now = new Date();
  const list = window.prayerTimes.today(prayerCity, now);
  const next = list.find((p) => p.key !== 'sunrise' && p.at > now);
  const fmt = (d) => d.toLocaleTimeString(LOCALE, { timeZone: prayerCity.tz, hour: '2-digit', minute: '2-digit' });
  const items = list.map((p) => {
    const el = document.createElement('div');
    el.className = 'pt' + (p === next ? ' next' : '') + (p.key === 'sunrise' ? ' minor' : '');
    const name = document.createElement('span'); name.textContent = window.i18n.t(PRAYER_NAMES[p.key]);
    const time = document.createElement('b'); time.textContent = fmt(p.at);
    el.append(name, time);
    return el;
  });
  const city = document.createElement('div');
  city.className = 'city';
  if (next) {
    const mins = Math.ceil((next.at - now) / 60000);
    const left = mins >= 60 ? `${Math.floor(mins / 60)} ${window.i18n.t('jam')} ${mins % 60} ${window.i18n.t('menit')}` : `${mins} ${window.i18n.t('menit')}`;
    city.textContent = window.i18n.t('{city} · {name} {left} lagi', { city: prayerCity.name, name: window.i18n.t(PRAYER_NAMES[next.key]), left });
  } else city.textContent = prayerCity.name;
  // Kota masih tebakan dari zona waktu: ajak memilih kota supaya jadwalnya tepat.
  if (prayerCity.guessed) {
    const pick = document.createElement('a');
    pick.href = '#';
    pick.textContent = window.i18n.t('Perkiraan dari zona waktu — pilih kotamu');
    pick.onclick = (e) => { e.preventDefault(); api.open('cell://settings#newtab', false); };
    city.append(document.createElement('br'), pick);
  }
  const row = document.createElement('div');
  row.className = 'pts';
  row.append(...items);
  box.replaceChildren(row, city);
}

// Mengetik di halaman tab baru (bukan di catatan/tugas/kolom kota): teruskan ke kolom alamat.
// Terjadi saat halaman ini merebut fokus sesaat setelah ⌘T, ketika kamu sudah mulai mengetik.
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (e.key.length !== 1) return;
  e.preventDefault();
  api.typeToAddress(e.key);
}, true);

let lastMinute = -1;
tick();
setInterval(() => {
  tick();
  const m = new Date().getMinutes();
  if (m !== lastMinute) { lastMinute = m; renderPrayer(); }
}, 1000);
const loadPrayer = () => api.prayer().then((c) => { prayerCity = c; renderPrayer(); });
loadPrayer();
api.onRefresh(loadPrayer); // pengaturan berubah (misalnya kota dipilih): langsung diperbarui
loadSites();
api.onRefresh(loadSites);
