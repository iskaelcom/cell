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
addEventListener('hashchange', () => { clearSearch(); showSection(location.hash.slice(1)); });

// ---- Cari pengaturan: tampilkan semua bagian, sembunyikan baris yang tidak cocok ----
function clearMarks() {
  document.querySelectorAll('mark.hit').forEach((m) => m.replaceWith(m.textContent));
  document.querySelectorAll('main .label, main .hint, main h2').forEach((el) => el.normalize());
}
function markIn(el, q) {
  const text = el.textContent;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0 || el.children.length) return; // hanya teks polos
  const m = document.createElement('mark'); m.className = 'hit'; m.textContent = text.slice(i, i + q.length);
  el.replaceChildren(text.slice(0, i), m, text.slice(i + q.length));
}
function runSearch() {
  const q = $('search').value.trim().toLowerCase();
  clearMarks();
  document.querySelectorAll('.nomatch').forEach((el) => el.classList.remove('nomatch'));
  document.body.classList.toggle('searching', !!q);
  $('noResults').hidden = true;
  if (!q) return;
  let any = false;
  for (const section of document.querySelectorAll('main section')) {
    let sectionHit = false;
    const title = section.querySelector('h1')?.textContent.toLowerCase() || '';
    for (const group of section.querySelectorAll('.group')) {
      const h2 = group.querySelector('h2');
      const groupHit = (h2?.textContent.toLowerCase() || '').includes(q) || title.includes(q);
      let rowHit = false;
      for (const row of group.querySelectorAll('.card > .row, .card > form.row')) {
        const label = row.querySelector('.label');
        const hint = row.querySelector('.hint');
        const hit = [label, hint].some((el) => el?.textContent.toLowerCase().includes(q));
        if (hit) { rowHit = true; label && markIn(label, q); hint && markIn(hint, q); }
        else if (!groupHit) row.classList.add('nomatch');
      }
      if (groupHit && h2) markIn(h2, q);
      if (!groupHit && !rowHit) group.classList.add('nomatch');
      else sectionHit = true;
    }
    if (!sectionHit) section.classList.add('nomatch');
    any ||= sectionHit;
  }
  $('noResults').hidden = any;
}
function clearSearch() { if ($('search').value) { $('search').value = ''; runSearch(); } }
$('search').addEventListener('input', runSearch);
$('search').addEventListener('keydown', (e) => { if (e.key === 'Escape') clearSearch(); });
// ⌘F di halaman Pengaturan: fokus ke kotak cari.
addEventListener('keydown', (e) => { if (e.metaKey && e.key === 'f') { e.preventDefault(); $('search').focus(); $('search').select(); } });
document.querySelectorAll('nav a').forEach((a) => a.addEventListener('click', clearSearch));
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

// ---- Tombol toolbar: pratinjau kecil, seret untuk mengurutkan, klik untuk tampil/sembunyi ----
const TB_ICONS = {
  back: ['Kembali', '<path d="M10 3 5 8l5 5"/>'],
  forward: ['Maju', '<path d="m6 3 5 5-5 5"/>'],
  reload: ['Muat ulang', '<path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M12 2v3H9"/>'],
  downloads: ['Download', '<path d="M8 2.5v8M4.8 7.6 8 10.8l3.2-3.2M3 13.5h10"/>'],
  polesBtn: ['Poles', '<path d="M8 2.2A5.8 5.8 0 0 0 8 13.8c.9 0 1.2-.7.9-1.4-.4-.9.2-1.9 1.2-1.9H12a1.9 1.9 0 0 0 1.8-2A6 6 0 0 0 8 2.2z"/><circle cx="5.4" cy="7.4" r="1.15" fill="currentColor" stroke="none"/><circle cx="8" cy="5.1" r="1.15" fill="currentColor" stroke="none"/><circle cx="10.9" cy="6.6" r="1.15" fill="currentColor" stroke="none"/>'],
  shield: ['Pemblokir iklan', '<path d="M8 1.8 2.8 3.6v4c0 3.1 2.2 5.4 5.2 6.6 3-1.2 5.2-3.5 5.2-6.6v-4z"/>'],
  new: ['Tab Baru', '<path d="M8 3v10M3 8h10"/>'],
};
let tbDrag = null;
const saveToolbar = (layout) => call(api.setGeneral('toolbarLayout', layout));
function currentToolbar() {
  const ids = (side) => [...document.querySelectorAll(`.tb-zone[data-side="${side}"] .tb-item`)].map((e) => e.dataset.id);
  return { left: ids('left'), right: ids('right'), hidden: [...document.querySelectorAll('.tb-item.off')].map((e) => e.dataset.id) };
}
function renderToolbarLayout() {
  const L = data.toolbarLayout;
  for (const side of ['left', 'right']) {
    const zone = document.querySelector(`.tb-zone[data-side="${side}"]`);
    zone.replaceChildren(...L[side].map((id) => {
      const el = document.createElement('button');
      el.className = 'tb-item' + (L.hidden.includes(id) ? ' off' : '');
      el.dataset.id = id; el.draggable = true;
      const [name, path] = TB_ICONS[id];
      el.title = t(name) + (L.hidden.includes(id) ? ' — ' + t('disembunyikan') : '');
      el.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${path}</svg>`;
      el.onclick = () => { el.classList.toggle('off'); saveToolbar(currentToolbar()); };
      el.ondragstart = (e) => { tbDrag = el; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
      el.ondragend = () => { el.classList.remove('dragging'); if (tbDrag) { tbDrag = null; saveToolbar(currentToolbar()); } };
      return el;
    }));
    zone.ondragover = (e) => {
      if (!tbDrag) return;
      e.preventDefault();
      // Sisipkan di depan tombol pertama yang titik tengahnya di kanan kursor.
      const after = [...zone.querySelectorAll('.tb-item:not(.dragging)')].find((c) => { const r = c.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
      if (after) zone.insertBefore(tbDrag, after); else zone.append(tbDrag);
    };
  }
}
$('toolbarReset').onclick = () => call(api.setGeneral('toolbarLayout', {}), t('Toolbar dikembalikan'));
$('focusMode').onclick = () => call(api.setGeneral('focusMode', !isOn($('focusMode'))));

// ---- Umum ----
function renderGeneral() {
  const g = data.general;
  $('language').replaceChildren(...g.languages.map((l) => new Option(l.label, l.id, false, l.id === g.language)));
  $('searchEngine').replaceChildren(...g.engines.map((e) => new Option(e.label, e.id, false, e.id === g.searchEngine)));
  setSwitch($('restoreSession'), g.restoreSession);
  $('bookmarksBar').value = g.bookmarksBar;
  $('newTabPage').value = g.newTabPage;
  setSwitch($('prayerTimes'), g.prayer.enabled);
  setSwitch($('newtabNotes'), g.newtabNotes);
  setSwitch($('newtabSites'), g.newtabSites);
  $('clockMode').value = !g.clock.on ? 'off' : g.clock.format + (g.clock.seconds ? 's' : '');
  setSwitch($('newtabTodo'), g.newtabTodo);
  setSwitch($('readingList'), g.readingList);
  $('prayerCityRow').hidden = !g.prayer.enabled;
  // Kota: ketik untuk mencari (datalist); kosong = perkiraan dari zona waktu.
  if (document.activeElement !== $('prayerCity')) $('prayerCity').value = g.prayer.city || '';
  $('prayerCity').placeholder = t('Perkiraan: {city} — ketik nama kota', { city: g.prayer.auto });
  setSwitch($('tintToolbar'), g.tintToolbar);
  setSwitch($('pipButton'), g.pipButton);
  setSwitch($('swipeNavigation'), g.swipeNavigation);
  setSwitch($('pullRefresh'), g.pullRefresh);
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
$('searchEngine').onchange = async () => {
  const dohBefore = data.general.doh.mode;
  await call(api.setGeneral('searchEngine', $('searchEngine').value), t('Search engine diganti'));
  if (dohBefore === 'off' && data.general.doh.mode !== 'off') toast(t('DNS aman dinyalakan (Otomatis) supaya DuckDuckGo tidak diblokir ISP'), 4000);
};
// Ganti bahasa: halaman ini dimuat ulang otomatis oleh Cell dalam bahasa baru.
$('language').onchange = () => api.setGeneral('language', $('language').value).catch(() => {});
$('themeUi').onclick = () => call(api.setGeneral('themeUi', !isOn($('themeUi'))));
$('pullRefresh').onclick = () => call(api.setGeneral('pullRefresh', !isOn($('pullRefresh'))));
$('swipeNavigation').onclick = () => call(api.setGeneral('swipeNavigation', !isOn($('swipeNavigation'))));
$('pipButton').onclick = () => call(api.setGeneral('pipButton', !isOn($('pipButton'))));
$('tintToolbar').onclick = () => call(api.setGeneral('tintToolbar', !isOn($('tintToolbar'))));
// Widget halaman tab baru: menyalakannya sekalian mengubah tab baru dari "Kosong" ke "Jam & situs favorit".
for (const key of ['newtabSites', 'prayerTimes', 'newtabNotes', 'newtabTodo', 'readingList']) {
  $(key).onclick = () => {
    const on = !isOn($(key));
    const needPage = on && $('newTabPage').value !== 'speed';
    call(api.setGeneral(key, on)).then(() => needPage && call(api.setGeneral('newTabPage', 'speed')));
  };
}
// Kolom kota dengan daftar saran sendiri (datalist bawaan Chromium tampilannya tidak serasi).
const cityInput = $('prayerCity');
const cityList = $('cityList');
let cityMatches = [];
let cityIndex = 0;
function showCities() {
  const q = cityInput.value.trim().toLowerCase();
  const all = data.general.prayer.cities;
  // Yang diawali huruf ketikan dulu, lalu yang mengandungnya.
  cityMatches = q ? [...all.filter((c) => c.toLowerCase().startsWith(q)), ...all.filter((c) => !c.toLowerCase().startsWith(q) && c.toLowerCase().includes(q))] : all;
  cityIndex = Math.min(cityIndex, Math.max(0, cityMatches.length - 1));
  cityList.replaceChildren(...(cityMatches.length ? cityMatches.map((c, i) => {
    const el = document.createElement('div');
    el.className = 'opt' + (i === cityIndex ? ' active' : '') + (c === data.general.prayer.city ? ' chosen' : '');
    el.setAttribute('role', 'option');
    const k = q ? c.toLowerCase().indexOf(q) : -1;
    if (k >= 0) { const m = document.createElement('b'); m.textContent = c.slice(k, k + q.length); el.append(c.slice(0, k), m, c.slice(k + q.length)); }
    else el.textContent = c;
    el.onmousedown = (e) => { e.preventDefault(); pickCity(c); };
    el.onmousemove = () => { if (cityIndex !== i) { cityIndex = i; showCities(); } };
    return el;
  }) : [Object.assign(document.createElement('div'), { className: 'none', textContent: t('Kota tidak ditemukan') })]));
  const r = cityInput.getBoundingClientRect();
  Object.assign(cityList.style, { left: `${r.left}px`, top: `${r.bottom + 4}px`, width: `${Math.max(r.width, 200)}px` });
  cityList.hidden = false;
  cityInput.setAttribute('aria-expanded', 'true');
  cityList.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}
function hideCities() { cityList.hidden = true; cityInput.setAttribute('aria-expanded', 'false'); }
function pickCity(city) {
  hideCities();
  cityInput.value = city || '';
  cityInput.blur();
  if ((city || null) !== data.general.prayer.city) call(api.setGeneral('prayerCity', city || null), city ? t('Kota: {city}', { city }) : '');
}
cityInput.onfocus = () => { cityInput.select(); cityIndex = 0; showCities(); };
cityInput.oninput = () => { cityIndex = 0; showCities(); };
cityInput.onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    cityIndex = (cityIndex + (e.key === 'ArrowDown' ? 1 : -1) + cityMatches.length) % Math.max(1, cityMatches.length);
    showCities();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (!cityInput.value.trim()) pickCity(null);
    else if (cityMatches[cityIndex]) pickCity(cityMatches[cityIndex]);
  } else if (e.key === 'Escape') { cityInput.value = data.general.prayer.city || ''; hideCities(); cityInput.blur(); }
};
cityInput.onblur = () => {
  hideCities();
  if (!cityInput.value.trim() && data.general.prayer.city) pickCity(null); // dikosongkan = perkiraan dari zona waktu
  else cityInput.value = data.general.prayer.city || '';
};
document.querySelector('main').addEventListener('scroll', hideCities);
$('clockMode').onchange = () => {
  const v = $('clockMode').value;
  call(api.setGeneral('clock', { on: v !== 'off', format: v.startsWith('12') ? '12' : '24', seconds: v.endsWith('s') }));
};
$('newTabPage').onchange = () => call(api.setGeneral('newTabPage', $('newTabPage').value));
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
$('privateIsolation').onchange = () => call(api.setGeneral('privateIsolation', $('privateIsolation').value), t('Berlaku untuk jendela & tab privat yang baru dibuka'));
$('stripTracking').onclick = () => call(api.setGeneral('stripTracking', !isOn($('stripTracking'))));
$('privateMode').onchange = () => call(api.setGeneral('privateMode', $('privateMode').value));
$('dohMode').onchange = () => call(api.setGeneral('dohMode', $('dohMode').value), t('DNS aman diperbarui'));
$('dohProvider').onchange = () => call(api.setGeneral('dohProvider', $('dohProvider').value), t('DNS aman diperbarui'));
$('dohCustomRow').onsubmit = (e) => {
  e.preventDefault();
  if (!/^https:\/\/\S+$/i.test($('dohCustom').value.trim())) { toast(t('Alamat harus diawali https://'), 3000); return; }
  call(api.setGeneral('dohCustom', $('dohCustom').value), t('DNS aman diperbarui'));
};

// ---- Izin situs ----
function permSelect(value, options) {
  const sel = document.createElement('select');
  sel.append(...options.map(([v, l]) => new Option(l, v, false, v === value)));
  sel.className = value === 'deny' ? 'deny' : value === 'allow' ? 'allow' : '';
  return sel;
}
function renderPermissions() {
  const p = data.permissions;
  // Bawaan per jenis izin
  $('permDefaults').replaceChildren(...p.types.map((tp) => {
    const row = document.createElement('div');
    row.className = 'row';
    const text = document.createElement('div');
    text.className = 'text label';
    text.textContent = t(tp.label);
    const sel = permSelect(tp.default, [['ask', t('Tanya')], ['deny', t('Blokir semua')]]);
    sel.onchange = () => call(api.setPermissionDefault(tp.id, sel.value));
    row.append(text, sel);
    return row;
  }));
  // Daftar per situs
  if (!p.sites.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = t('Belum ada. Izin yang kamu berikan atau tolak akan muncul di sini.');
    $('permSites').replaceChildren(empty);
    return;
  }
  $('permSites').replaceChildren(...p.sites.map(({ origin, perms }) => {
    const card = document.createElement('div');
    card.className = 'card';
    const head = document.createElement('div');
    head.className = 'perm-head';
    const name = document.createElement('span');
    name.className = 'origin';
    name.textContent = origin.replace(/^https:\/\//, '');
    name.title = origin;
    const rm = document.createElement('button');
    rm.className = 'remove';
    rm.title = t('Hapus semua izin situs ini');
    rm.append(xIcon());
    rm.onclick = () => call(api.removePermissionSite(origin), t('Izin {site} dihapus', { site: name.textContent }));
    head.append(name, rm);
    card.append(head);
    for (const tp of p.types) {
      if (!perms[tp.id]) continue;
      const row = document.createElement('div');
      row.className = 'row';
      const text = document.createElement('div');
      text.className = 'text label';
      text.textContent = t(tp.label);
      const sel = permSelect(perms[tp.id], [['allow', t('Izinkan')], ['deny', t('Tolak')], ['ask', t('Tanya')]]);
      sel.onchange = () => call(api.setPermission(origin, tp.id, sel.value));
      row.append(text, sel);
      card.append(row);
    }
    return card;
  }));
}

// ---- Hapus data saat Cell ditutup ----
const EXIT_KINDS = [
  ['cookies', 'Cookie & data situs', 'Login, keranjang belanja, preferensi, dan penyimpanan situs.'],
  ['cache', 'Cache', 'Gambar dan berkas sementara.'],
  ['history', 'Riwayat', 'Daftar situs yang pernah dibuka.'],
  ['downloads', 'Daftar unduhan', 'Hanya daftarnya; berkas yang sudah diunduh tidak dihapus.'],
];
function renderClearOnExit() {
  const { choices, keep } = data.clearOnExit;
  $('exitKinds').replaceChildren(...EXIT_KINDS.map(([kind, label, hint]) => {
    const row = document.createElement('div');
    row.className = 'row';
    const text = document.createElement('div');
    text.className = 'text';
    const l = document.createElement('div'); l.className = 'label'; l.textContent = t(label);
    const h = document.createElement('div'); h.className = 'hint'; h.textContent = t(hint);
    text.append(l, h);
    const sw = document.createElement('button');
    sw.className = 'switch';
    sw.setAttribute('role', 'switch');
    sw.append(document.createElement('span'));
    setSwitch(sw, choices[kind]);
    sw.onclick = () => call(api.setClearOnExit(kind, !choices[kind]));
    row.append(text, sw);
    return row;
  }));
  // Pengecualian hanya relevan kalau cookie dihapus
  $('exitKeepGroup').hidden = !choices.cookies;
  $('clearNow').disabled = !Object.values(choices).some(Boolean);
  if (!keep.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = t('Belum ada. Semua cookie akan dihapus.');
    $('exitKeepList').replaceChildren(empty);
  } else {
    $('exitKeepList').replaceChildren(...keep.map((s) => {
      const row = document.createElement('div');
      row.className = 'row site';
      const name = document.createElement('div'); name.className = 'label'; name.textContent = s;
      const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus {site}', { site: s }); rm.append(xIcon());
      rm.onclick = () => call(api.setClearOnExitKeep(keep.filter((x) => x !== s)));
      row.append(name, rm);
      return row;
    }));
  }
}
$('exitKeepForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('exitKeepInput').value.trim();
  if (!v) return;
  $('exitKeepInput').value = '';
  call(api.setClearOnExitKeep([...data.clearOnExit.keep, v]), t('Situs ditambahkan'));
};
$('clearNow').onclick = () => {
  if (confirm(t('Hapus data yang dipilih sekarang? Situs yang dikecualikan tetap login.'))) call(api.clearNow(), t('Data dihapus'));
};

// ---- Workspace ----
function renderWorkspaces() {
  const w = data.workspaces;
  setSwitch($('workspacesOn'), w.enabled);
  $('workspaceList').hidden = $('workspaceForm').hidden = !w.enabled;
  $('workspaceList').replaceChildren(...w.list.map((ws, i) => {
    const row = document.createElement('div');
    row.className = 'row site ws-row';
    const color = document.createElement('input');
    color.type = 'color'; color.value = ws.color; color.title = t('Warna');
    color.onchange = () => call(api.workspace('update', ws.id, { color: color.value }));
    const name = document.createElement('input');
    name.className = 'ws-name'; name.value = ws.name; name.maxLength = 40; name.spellcheck = false;
    name.onchange = () => call(api.workspace('update', ws.id, { name: name.value }));
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
    const key = document.createElement('span'); key.className = 'age'; key.textContent = i < 9 ? `⌃${i + 1}` : '';
    row.append(color, name, key);
    if (w.list.length > 1) {
      const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus {site}', { site: ws.name }); rm.append(xIcon());
      rm.onclick = () => {
        if (confirm(t('Hapus workspace "{name}"? Tab-nya dipindah ke workspace pertama.', { name: ws.name }))) call(api.workspace('remove', ws.id));
      };
      row.append(rm);
    }
    return row;
  }));
}
$('polesClear').onclick = () => {
  const n = data.poles.sites.length;
  if (confirm(t('Hapus data Poles untuk {n} situs? Semua situs kembali ke tampilan aslinya.', { n }))) call(api.clearPoles(), t('Semua data Poles dihapus'));
};
$('hideCookieBanners').onclick = () => call(api.setGeneral('hideCookieBanners', !isOn($('hideCookieBanners'))), t('Menyusun ulang filter…'));
$('polesOn').onclick = () => call(api.setGeneral('poles', !isOn($('polesOn'))));
$('tabSleep').onchange = () => call(api.setGeneral('tabSleep', Number($('tabSleep').value)), t('Tidurkan tab diperbarui'));
$('splitView').onclick = () => call(api.setGeneral('splitView', !isOn($('splitView'))));
$('workspacesOn').onclick = () => call(api.setGeneral('workspaces', !isOn($('workspacesOn'))));
$('workspaceForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('workspaceInput').value.trim();
  if (!v) return;
  $('workspaceInput').value = '';
  call(api.workspace('add', null, { name: v }));
};

// ---- Kunci jendela privat ----
function renderPrivateLock() {
  const l = data.privateLock;
  $('privateLock').value = l.mode;
  $('privateLock').disabled = !l.hasPassword;
  $('lockOld').hidden = !l.hasPassword;
  $('lockRemove').hidden = !l.hasPassword;
  $('lockForgotRow').hidden = !l.hasPassword;
  $('lockNew').placeholder = t(l.hasPassword ? 'Password baru (min. 4 karakter)' : 'Buat password (min. 4 karakter)');
  $('lockSave').textContent = t(l.hasPassword ? 'Ganti' : 'Simpan');
  $('lockHint').textContent = l.hasPassword
    ? t('Jendela & tab privat ditutup layar kunci sampai password Cell diketik.')
    : t('Buat password dulu di bawah untuk memakai kunci.');
}
$('privateLock').onchange = () => call(api.setPrivateLock($('privateLock').value), t('Kunci jendela privat diperbarui'));
$('lockForm').onsubmit = (e) => {
  e.preventDefault();
  const had = data.privateLock.hasPassword;
  call(api.setLockPassword($('lockOld').value, $('lockNew').value), t(had ? 'Password diganti' : 'Password dibuat, kunci aktif (5 menit)'))
    .then(() => { $('lockOld').value = ''; $('lockNew').value = ''; });
};
$('lockRemove').onclick = () => {
  if (!$('lockOld').value) { toast(t('Ketik password lama untuk menghapus'), 3000); $('lockOld').focus(); return; }
  call(api.removeLockPassword($('lockOld').value), t('Password dihapus, kunci dimatikan')).then(() => { $('lockOld').value = ''; });
};

$('lockForgot').onclick = () => {
  if (confirm(t('Semua jendela & tab privat akan ditutup (isinya hilang), lalu password dihapus. Lanjutkan?'))) {
    call(api.forgotLockPassword(), t('Password dihapus. Buat password baru untuk memakai kunci lagi.'));
  }
};

// ---- Impor & Backup ----
async function loadImportSources() {
  const list = await api.importSources();
  $('importSource').replaceChildren(
    ...list.map((s) => new Option(s.label, s.id)),
    new Option(t('File HTML markah…'), 'html'),
  );
  syncImportWhat();
}
function syncImportWhat() {
  // File HTML hanya berisi markah.
  $('importWhatRow').hidden = $('importSource').value === 'html';
}
$('importSource').onchange = syncImportWhat;
$('importBtn').onclick = async () => {
  const source = $('importSource').value;
  const what = { bookmarks: $('importBookmarks').checked, history: $('importHistory').checked };
  if (source !== 'html' && !what.bookmarks && !what.history) { toast(t('Pilih markah dan/atau riwayat'), 3000); return; }
  $('importBtn').disabled = true;
  toast(t('Mengimpor…'), 0);
  try {
    const r = await api.importFrom(source, what);
    if (!r) { toast(''); return; }
    toast(t('Diimpor: {b} markah, {h} riwayat', { b: r.bookmarks, h: r.history }), 5000);
  } catch (e) {
    toast(String(e.message).replace(/^.*Error: /, ''), 9000);
  } finally {
    $('importBtn').disabled = false;
  }
};
$('exportBookmarks').onclick = async () => {
  try { const f = await api.exportBookmarks(); if (f) toast(t('Markah diekspor'), 3000); }
  catch (e) { toast(String(e.message).replace(/^.*Error: /, ''), 6000); }
};
$('backupHistory').onclick = () => setSwitch($('backupHistory'), !isOn($('backupHistory')));
$('backupBtn').onclick = async () => {
  try { const f = await api.backup(isOn($('backupHistory'))); if (f) toast(t('Backup disimpan'), 3000); }
  catch (e) { toast(String(e.message).replace(/^.*Error: /, ''), 6000); }
};
$('restoreBtn').onclick = async () => {
  try { await api.restore(); }
  catch (e) { toast(String(e.message).replace(/^.*Error: /, ''), 6000); }
};
loadImportSources();

// ---- Zoom ----
function renderZoom() {
  const z = data.zoom;
  $('defaultZoom').replaceChildren(...z.steps.filter((s) => s >= 50 && s <= 200).map((s) => new Option(`${s}%`, s, false, s === z.default)));
  $('zoomSites').replaceChildren(...z.sites.map(({ host, percent }) => {
    const row = document.createElement('div');
    row.className = 'row site';
    const name = document.createElement('div'); name.className = 'label'; name.textContent = host;
    const val = document.createElement('span'); val.className = 'age'; val.textContent = `${percent}%`;
    const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus {site}', { site: host }); rm.append(xIcon());
    rm.onclick = () => call(api.removeSiteZoom(host));
    row.append(name, val, rm);
    return row;
  }));
}
$('defaultZoom').onchange = () => call(api.setDefaultZoom(Number($('defaultZoom').value)));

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
  renderZoom();
  renderWorkspaces();
  renderPrivateLock();
  setSwitch($('splitView'), data.splitView);
  setSwitch($('focusMode'), data.focusMode);
  renderToolbarLayout();
  $('tabSleep').value = String(data.tabSleep || 0);
  setSwitch($('hideCookieBanners'), data.hideCookieBanners);
  $('jsOffSites').replaceChildren(...data.jsOffSites.map((s) => {
    const row = document.createElement('div'); row.className = 'row site';
    const name = document.createElement('div'); name.className = 'label'; name.textContent = s;
    const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Nyalakan JavaScript di {site}', { site: s }); rm.append(xIcon());
    rm.onclick = () => call(api.jsOn(s), t('JavaScript dinyalakan di {site}', { site: s }));
    row.append(name, rm);
    return row;
  }));
  setSwitch($('polesOn'), data.poles.enabled);
  $('polesSites').hidden = !data.poles.enabled;
  // Hapus semua: tetap bisa walaupun Poles sedang mati (datanya masih tersimpan).
  $('polesClearRow').hidden = !data.poles.sites.length;
  $('polesSites').replaceChildren(...data.poles.sites.map((s) => {
    const row = document.createElement('div'); row.className = 'row site';
    const name = document.createElement('div'); name.className = 'label'; name.textContent = s;
    const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus {site}', { site: s }); rm.append(xIcon());
    rm.onclick = () => call(api.removePoles(s), t('Tampilan asli {site} dikembalikan', { site: s }));
    row.append(name, rm);
    return row;
  }));
  renderDoh();
  renderPermissions();
  renderClearOnExit();
  $('privateMode').value = data.general.privateMode;
  setSwitch($('stripTracking'), data.general.stripTracking);
  $('privateIsolation').value = data.general.privateIsolation;
  $('isolationHint').textContent = t({
    shared: 'Semua jendela & tab privat berbagi cookie dan login. Dihapus saat yang terakhir ditutup.',
    window: 'Setiap jendela privat punya data sendiri. Dihapus saat jendela itu ditutup.',
    tab: 'Setiap tab privat punya data sendiri; link dari sebuah tab ikut data tab itu. Ditandai warna.',
  }[data.general.privateIsolation]);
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
// Diubah dari tempat lain (misalnya panel ⚙︎ di tab baru): ambil ulang dan tampilkan.
api.onRefresh(() => api.get().then((d) => { data = d; render(); }));
