// Halaman Settings Cell.
const $ = (id) => document.getElementById(id);
const api = window.cs;
const t = window.i18n.t;
const LOCALE = window.i18n.lang === 'en' ? 'en-US' : 'id-ID';
let data = null;

// ---- Navigasi antar bagian (lewat #hash) ----
function showSection(name) {
  if (!$(name) || $(name).tagName !== 'SECTION') name = 'general';
  document.querySelectorAll('section').forEach((s) => s.classList.toggle('active', s.id === name));
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.dataset.section === name));
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  document.title = t('Pengaturan');
  updateApplybar();
}
addEventListener('hashchange', () => showSection(location.hash.slice(1)));
api.onSection(showSection);

// ---- Toast ----
let toastTimer;
function toast(text, ms = 2200) {
  const el = $('toast');
  clearTimeout(toastTimer);
  el.textContent = text;
  el.hidden = !text;
  if (text && ms) toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}
api.onStatus((s) => { if (s.building) toast(s.message, 0); else if (s.message) toast(s.message, 4000); else toast(''); });

const setSwitch = (el, on) => el.setAttribute('aria-checked', String(!!on));
const isOn = (el) => el.getAttribute('aria-checked') === 'true';

async function call(promise, done) {
  try {
    data = await promise;
    render();
    if (done) toast(done);
  } catch (e) {
    toast('Gagal: ' + e.message, 4000);
  }
}

// ---- Umum ----
function renderGeneral() {
  const g = data.general;
  $('language').replaceChildren(...g.languages.map((l) => new Option(l.label, l.id, false, l.id === g.language)));
  $('searchEngine').replaceChildren(...g.engines.map((e) => new Option(e.label, e.id, false, e.id === g.searchEngine)));
  setSwitch($('restoreSession'), g.restoreSession);
  $('bookmarksBar').value = g.bookmarksBar;
  setSwitch($('tintToolbar'), g.tintToolbar);
  setSwitch($('themeUi'), g.themeUi);
  const gray = { id: null, name: t('Abu-abu (bawaan)'), color: null };
  $('swatches').replaceChildren(...[gray, ...g.toolbarColors].map((c) => {
    const b = document.createElement('button');
    b.className = 'swatch' + (c.id ? '' : ' gray') + (c.id === g.toolbarColor ? ' active' : '');
    if (c.color) b.style.background = c.color;
    b.title = c.name;
    b.setAttribute('aria-label', c.name);
    b.onclick = () => call(api.setGeneral('toolbarColor', c.id));
    return b;
  }), customSwatch(g.toolbarColor));
  $('downloads').textContent = g.downloads;
  $('downloads').title = g.downloads;
  $('resetRow').hidden = !g.downloadsCustom;
  setSwitch($('askWhereToSave'), g.askWhereToSave);
  setSwitch($('saveHistory'), g.saveHistory);
  $('historyCount').textContent = g.historyCount ? t('{n} halaman tercatat', { n: g.historyCount.toLocaleString(LOCALE) }) : t('Kosong');
  $('clearHistory').disabled = !g.historyCount;
}
$('searchEngine').onchange = () => call(api.setGeneral('searchEngine', $('searchEngine').value), t('Search engine diganti'));
// Ganti bahasa: halaman ini dimuat ulang otomatis oleh Cell dalam bahasa baru.
$('language').onchange = () => api.setGeneral('language', $('language').value).catch(() => {});
$('themeUi').onclick = () => call(api.setGeneral('themeUi', !isOn($('themeUi'))));
$('tintToolbar').onclick = () => call(api.setGeneral('tintToolbar', !isOn($('tintToolbar'))));
$('bookmarksBar').onchange = () => call(api.setGeneral('bookmarksBar', $('bookmarksBar').value));
$('restoreSession').onclick = () => call(api.setGeneral('restoreSession', !isOn($('restoreSession'))));
$('openDownloads').onclick = () => api.openDownloads();
$('chooseDownloads').onclick = () => call(api.chooseDownloadDir());
$('resetDownloads').onclick = () => call(api.resetDownloadDir(), t('Folder unduhan dikembalikan'));
$('askWhereToSave').onclick = () => call(api.setGeneral('askWhereToSave', !isOn($('askWhereToSave'))));
$('saveHistory').onclick = () => call(api.setGeneral('saveHistory', !isOn($('saveHistory'))));
$('clearHistory').onclick = () => {
  if (confirm(t('Hapus semua riwayat penjelajahan?'))) call(api.clearData('history'), t('Riwayat dihapus'));
};

// Lingkaran warna bebas: membuka pemilih warna macOS, toolbar berubah langsung saat digeser.
function customSwatch(current) {
  const isCustom = /^#[0-9a-f]{6}$/i.test(current || '');
  const wrap = document.createElement('label');
  wrap.className = 'swatch custom' + (isCustom ? ' active' : '');
  wrap.title = t('Warna bebas…');
  wrap.setAttribute('aria-label', t('Warna bebas…'));
  if (isCustom) wrap.style.background = current;
  const input = document.createElement('input');
  input.type = 'color';
  input.value = isCustom ? current : '#3e63dd';
  let timer;
  input.addEventListener('input', () => {
    wrap.style.background = input.value;
    wrap.classList.add('active');
    clearTimeout(timer);
    timer = setTimeout(() => api.setGeneral('toolbarColor', input.value).then((d) => { data = d; }), 120);
  });
  input.addEventListener('change', () => call(api.setGeneral('toolbarColor', input.value)));
  wrap.append(input);
  return wrap;
}

// ---- Pemblokir: tingkat, lapisan, daftar filter (perlu "Terapkan") ----
let draft = null; // { level, lists, css, scripts }

const levelOf = (id) => data.adblock.levels.options.find((o) => o.id === id);
function appliedState() {
  const a = data.adblock;
  return { level: a.levels.current, lists: a.lists.filter((l) => l.enabled).map((l) => l.id), css: a.levels.css, scripts: a.levels.scripts };
}
function draftChanged() {
  const a = appliedState();
  if (draft.level !== a.level) return true;
  return draft.level === 'custom' && (draft.lists.join() !== a.lists.join() || draft.css !== a.css || draft.scripts !== a.scripts);
}

function pickLevel(id) {
  if (id === 'custom') draft = { ...draft, level: 'custom' };
  else {
    const l = levelOf(id);
    draft = { level: id, lists: [...l.lists], css: l.css, scripts: l.scripts };
  }
  renderAdblock();
}

function age(ms) {
  if (!ms) return t('belum diunduh');
  const h = Math.round((Date.now() - ms) / 3600000);
  if (h < 1) return t('baru saja');
  if (h < 24) return t('{n} jam lalu', { n: h });
  return t('{n} hari lalu', { n: Math.round(h / 24) });
}

function renderAdblock() {
  const a = data.adblock;
  const enabled = a.lists.filter((l) => l.enabled).length;
  $('summary').textContent = t('Tingkat {level} · {lists} daftar aktif · {filters} filter', { level: levelOf(a.levels.current).name, lists: enabled, filters: a.status.filters.toLocaleString(LOCALE) });

  const strength = { soft: 1, medium: 2, hard: 3, custom: 0 };
  $('levels').replaceChildren(...a.levels.options.map((o) => {
    const b = document.createElement('button');
    b.className = 'level' + (o.id === draft.level ? ' active' : '');
    const bars = document.createElement('div');
    bars.className = 'bars';
    for (let i = 1; i <= 3; i++) {
      const bar = document.createElement('i');
      if (i <= strength[o.id]) bar.className = 'on';
      bars.append(bar);
    }
    const n = document.createElement('div'); n.className = 'lname'; n.textContent = o.name;
    const d = document.createElement('div'); d.className = 'ldesc'; d.textContent = o.desc;
    b.append(bars, n, d);
    b.onclick = () => pickLevel(o.id);
    return b;
  }));

  const editable = draft.level === 'custom';
  setSwitch($('css'), draft.css);
  setSwitch($('scripts'), draft.scripts);
  $('css').disabled = $('scripts').disabled = !editable;
  $('layersNote').hidden = editable;

  const groups = new Map();
  for (const l of a.lists) {
    if (!groups.has(l.group)) groups.set(l.group, []);
    groups.get(l.group).push(l);
  }
  $('groups').replaceChildren(...[...groups].map(([name, lists]) => {
    const g = document.createElement('div');
    g.className = 'group';
    const h = document.createElement('h2');
    h.textContent = name;
    const card = document.createElement('div');
    card.className = 'card';
    for (const l of lists) {
      const on = draft.lists.includes(l.id);
      const row = document.createElement('div');
      row.className = 'row';
      const text = document.createElement('div');
      text.className = 'text';
      const lab = document.createElement('div'); lab.className = 'label'; lab.textContent = l.name;
      const hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = l.desc;
      text.append(lab, hint);
      const ageEl = document.createElement('span');
      ageEl.className = 'age';
      ageEl.textContent = l.enabled ? age(l.updatedAt) : '';
      const sw = document.createElement('button');
      sw.className = 'switch';
      sw.setAttribute('role', 'switch');
      sw.append(document.createElement('span'));
      setSwitch(sw, on);
      sw.disabled = !editable;
      sw.onclick = () => {
        draft.lists = on ? draft.lists.filter((x) => x !== l.id) : [...draft.lists, l.id];
        renderAdblock();
      };
      row.append(text, ageEl, sw);
      card.append(row);
    }
    g.append(h, card);
    return g;
  }));
  updateApplybar();
}
$('css').onclick = () => { draft.css = !draft.css; renderAdblock(); };
$('scripts').onclick = () => { draft.scripts = !draft.scripts; renderAdblock(); };
$('updateLists').onclick = () => { toast(t('Mengunduh daftar filter…'), 0); call(api.updateLists(), t('Daftar filter diperbarui')); };

// ---- Filter saya ----
$('customText').oninput = updateApplybar;

// ---- Bar "Terapkan" untuk perubahan pemblokir & filter saya ----
function pending() {
  const section = document.querySelector('section.active')?.id;
  if (section === 'adblock' && draft && draftChanged()) return 'adblock';
  if (section === 'filters' && data && $('customText').value !== data.adblock.custom) return 'filters';
  return null;
}
function updateApplybar() {
  const p = pending();
  $('applybar').hidden = !p;
  $('applyText').textContent = t(p === 'filters' ? 'Filter belum diterapkan' : 'Ada perubahan yang belum diterapkan');
}
$('apply').onclick = () => {
  const p = pending();
  if (p === 'adblock') call(api.setLevel(draft.level, draft.level === 'custom' ? draft : null), t('Pemblokir diperbarui'));
  if (p === 'filters') call(api.setCustom($('customText').value), t('Filter diterapkan'));
};
$('revert').onclick = () => {
  if (pending() === 'filters') $('customText').value = data.adblock.custom;
  else draft = null;
  render();
};

// ---- Pengaturan per situs ----
const SITE_LEVELS = [['off', t('Mati')], ['soft', t('Soft')], ['medium', t('Medium')], ['hard', t('Hard')]];
const levelSelect = (value) => {
  const sel = document.createElement('select');
  sel.append(...SITE_LEVELS.map(([v, l]) => new Option(l, v, false, v === value)));
  sel.classList.toggle('off', value === 'off');
  return sel;
};
const xIcon = () => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', 'm4 4 8 8M12 4l-8 8');
  svg.append(p);
  return svg;
};

function renderSites() {
  $('globalName').textContent = levelOf(data.adblock.levels.current).name;
  if (!$('siteLevelInput').options.length) {
    $('siteLevelInput').append(...SITE_LEVELS.map(([v, l]) => new Option(l, v, false, v === 'off')));
  }
  const rules = data.adblock.sites;
  if (!rules.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = t('Belum ada. Semua situs mengikuti tingkat global.');
    $('siteList').replaceChildren(empty);
    return;
  }
  $('siteList').replaceChildren(...rules.map(({ site, level }) => {
    const row = document.createElement('div');
    row.className = 'row site';
    const name = document.createElement('div');
    name.className = 'label';
    name.textContent = site;
    const sel = levelSelect(level);
    sel.onchange = () => call(api.setSiteLevel(site, sel.value), `${site}: ${sel.selectedOptions[0].text}`);
    const rm = document.createElement('button');
    rm.className = 'remove';
    rm.title = t('Hapus {site} (kembali ke tingkat global)', { site });
    rm.append(xIcon());
    rm.onclick = () => call(api.setSiteLevel(site, null), t('{site} mengikuti tingkat global', { site }));
    row.append(name, sel, rm);
    return row;
  }));
}
$('addSite').onsubmit = (e) => {
  e.preventDefault();
  const v = $('siteInput').value.trim();
  if (!v) return;
  $('siteInput').value = '';
  call(api.setSiteLevel(v, $('siteLevelInput').value), t('Situs ditambahkan'));
};

// ---- DNS aman (DoH) ----
function renderDoh() {
  const d = data.general.doh;
  $('dohMode').value = d.mode;
  $('dohProvider').replaceChildren(
    ...d.providers.map((p) => new Option(p.label, p.id, false, p.id === d.provider)),
    new Option(t('Alamat sendiri…'), 'custom', false, d.provider === 'custom'),
  );
  const off = d.mode === 'off';
  $('dohProviderRow').hidden = off;
  $('dohCustomRow').hidden = off || d.provider !== 'custom';
  if (document.activeElement !== $('dohCustom')) $('dohCustom').value = d.custom;
  $('dohHint').textContent = t(d.mode === 'secure'
    ? 'Ketat: kalau penyedia tidak bisa dihubungi, situs tidak dibuka.'
    : 'Otomatis: kalau penyedia gagal, kembali ke DNS biasa supaya internet tetap jalan.');
}
$('dohMode').onchange = () => call(api.setGeneral('dohMode', $('dohMode').value), t('DNS aman diperbarui'));
$('dohProvider').onchange = () => call(api.setGeneral('dohProvider', $('dohProvider').value), t('DNS aman diperbarui'));
$('dohCustomRow').onsubmit = (e) => {
  e.preventDefault();
  if (!/^https:\/\/\S+$/i.test($('dohCustom').value.trim())) { toast(t('Alamat harus diawali https://'), 3000); return; }
  call(api.setGeneral('dohCustom', $('dohCustom').value), t('DNS aman diperbarui'));
};

// ---- Privasi ----
$('clearCache').onclick = () => call(api.clearData('cache'), t('Cache dihapus'));
$('clearCookies').onclick = () => {
  if (confirm(t('Hapus semua cookie dan data situs? Kamu akan keluar dari semua situs.'))) {
    call(api.clearData('cookies'), t('Cookie dan data situs dihapus'));
  }
};

// ---- Tentang ----
function renderAbout() {
  const a = data.about;
  $('versions').replaceChildren(...[['Cell', a.version], ['Electron', a.electron], ['Chromium', a.chrome], ['Node.js', a.node]].map(([k, v]) => {
    const row = document.createElement('div');
    row.className = 'row';
    const l = document.createElement('span'); l.textContent = k;
    const r = document.createElement('span'); r.textContent = v;
    row.append(l, r);
    return row;
  }));
}

function render() {
  if (!draft) draft = { ...appliedState() };
  else if (!draftChanged()) draft = { ...appliedState() };
  renderGeneral();
  renderDoh();
  renderAdblock();
  if (document.activeElement !== $('customText') && !pending()) $('customText').value = data.adblock.custom;
  renderSites();
  renderAbout();
  updateApplybar();
}

api.get().then((d) => {
  data = d;
  draft = null;
  render();
  showSection(location.hash.slice(1));
});
