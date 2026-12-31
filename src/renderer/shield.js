// Popup perisai: status pemblokir di situs ini, jumlah yang diblokir, daftar domain.
const $ = (id) => document.getElementById(id);
const api = window.panel;
const t = window.i18n.t;
const LEVELS = ['soft', 'medium', 'hard'];
const NAMES = { soft: t('Soft'), medium: t('Medium'), hard: t('Hard'), custom: t('Custom') };
const HINTS = {
  soft: t('Hanya server iklan dan tracker. Paling aman.'),
  medium: t('Ditambah daftar uBlock dan kotak iklan disembunyikan. Disarankan.'),
  hard: t('Paling bersih, tapi beberapa situs (YouTube, Bing) bisa rusak.'),
  custom: t('Mode Custom dari Pengaturan. Geser untuk ganti ke Soft, Medium, atau Hard.'),
};
let dragging = false;
let scope = 'site';   // 'site' = atur situs ini saja, 'global' = semua situs
let state = null;

// Tingkat yang ditampilkan slider untuk cakupan yang dipilih.
function shownLevel(s) {
  if (scope === 'global') return s.globalLevel;
  return s.siteLevel && s.siteLevel !== 'off' ? s.siteLevel : s.globalLevel;
}

function showLevel(id) {
  const slider = $('slider');
  const custom = id === 'custom';
  if (!dragging) slider.value = custom ? 1 : LEVELS.indexOf(id);
  slider.classList.toggle('custom', custom);
  slider.style.setProperty('--fill', custom ? '0%' : `${slider.value * 50}%`);
  $('levelName').textContent = NAMES[id];

  const s = state;
  const followsGlobal = scope === 'site' && s && !s.siteLevel;
  $('levelLabel').textContent = t(scope === 'site' ? 'Tingkat di situs ini' : 'Tingkat untuk semua situs');
  $('levelHint').textContent = followsGlobal && !dragging
    ? t('Mengikuti tingkat global ({level}). Geser untuk mengatur khusus {site}.', { level: s.globalName, site: s.site || t('situs ini') })
    : HINTS[id];
  $('follow').hidden = !(scope === 'site' && s && s.siteLevel && s.siteLevel !== 'off');
}

$('slider').addEventListener('input', () => {
  dragging = true;
  showLevel(LEVELS[$('slider').value]);
});
$('slider').addEventListener('change', () => {
  dragging = false;
  const level = LEVELS[$('slider').value];
  api.send(scope === 'site' ? 'panel:setSiteLevel' : 'panel:setLevel', level);
});
$('follow').onclick = () => api.send('panel:setSiteLevel', null);
document.querySelectorAll('#scope button').forEach((b) => {
  b.onclick = () => {
    scope = b.dataset.scope;
    document.querySelectorAll('#scope button').forEach((x) => x.classList.toggle('active', x === b));
    if (state) render(state);
  };
});

function render(s) {
  state = s;
  $('host').textContent = s.host || t('Halaman ini');
  $('sub').textContent = !s.available
    ? (s.status?.building ? s.status.message : t('Pemblokir tidak berlaku di halaman ini'))
    : !s.on ? t('Pemblokir dimatikan di {site}', { site: s.site })
      : t(s.siteLevel ? '{level} · khusus situs ini' : '{level} · mengikuti global', { level: s.level });

  if (s.globalLevel) showLevel(shownLevel(s));
  $('tempNote').hidden = !(s.temporary && scope === 'site');
  // Kalau pemblokir dimatikan di situs ini, slider "situs ini" tidak berlaku.
  $('slider').disabled = !s.available || (scope === 'site' && !s.on);

  const toggle = $('toggle');
  toggle.disabled = !s.available;
  toggle.setAttribute('aria-checked', String(!!s.available && s.on));

  $('blocked').textContent = s.on ? s.stats.blocked : '–';
  $('pick').disabled = !s.available;
  $('clearSite').disabled = !s.site;
  // JavaScript per situs (berlaku walaupun pemblokir dimatikan di situs ini).
  $('jsToggle').disabled = !s.site;
  $('jsToggle').setAttribute('aria-checked', String(!s.jsOff));
  $('jsHint').textContent = s.jsOff ? t('Mati — halaman tanpa skrip, biasanya lebih ringan') : t('Nyala');

  $('cookieToggle').disabled = !s.site;
  $('cookieToggle').setAttribute('aria-checked', String(!!s.cookies));
  $('cookieHint').textContent = s.cookies ? t('Boleh') : t('Diblokir. Nyalakan kalau login atau komentar di sini tidak jalan.');

  $('autoplayRow').hidden = s.autoplay === null || !s.site;
  $('autoplayToggle').setAttribute('aria-checked', String(!!s.autoplay));
  $('autoplayHint').textContent = s.autoplay ? t('Boleh') : t('Diblokir sampai halamannya diklik');

  const list = $('domains');
  list.replaceChildren(...s.stats.domains.slice(0, 40).map((d) => {
    const li = document.createElement('li');
    li.className = d.blocked ? 'blocked' : '';
    li.title = `${d.domain}\n` + t('{blocked} diblokir, {allowed} diizinkan', { blocked: d.blocked, allowed: d.allowed });
    const dot = document.createElement('span'); dot.className = 'dot';
    const name = document.createElement('span'); name.className = 'name'; name.textContent = d.domain;
    const n = document.createElement('span'); n.className = 'n';
    n.textContent = d.blocked ? t('{n} diblokir', { n: d.blocked }) : `${d.allowed}`;
    li.append(dot, name, n);
    return li;
  }));
  $('empty').hidden = s.stats.domains.length > 0;
}

$('toggle').onclick = () => api.send('panel:toggleSite');
$('jsToggle').onclick = () => api.send('panel:setJs', $('jsToggle').getAttribute('aria-checked') === 'true' ? 'off' : 'on');
$('autoplayToggle').onclick = () => api.send('panel:setAutoplay', $('autoplayToggle').getAttribute('aria-checked') === 'true' ? 'off' : 'on');
$('cookieToggle').onclick = () => api.send('panel:setCookies', $('cookieToggle').getAttribute('aria-checked') === 'true' ? 'off' : 'on');
$('pick').onclick = () => api.send('panel:pick');
$('settings').onclick = () => api.send('panel:settings');
$('clearSite').onclick = () => api.send('panel:clearSite');
addEventListener('keydown', (e) => { if (e.key === 'Escape') api.send('panel:close'); });
api.onState(render);
// Tinggi popup mengikuti isinya (auto height), juga saat slider atau daftar domain berubah.
new ResizeObserver(() => api.send('panel:resize', $('panel').getBoundingClientRect().height)).observe($('panel'));
