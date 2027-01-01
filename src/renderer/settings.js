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
  shotBtn: ['Screenshot', '<path d="M2.5 5.5v-3h3M10.5 2.5h3v3M13.5 10.5v3h-3M5.5 13.5h-3v-3"/><circle cx="8" cy="8" r="2.4"/>'],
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

// ---- Macro ----
const openMacros = new Set(); // macro yang langkahnya sedang dibuka
const csvReady = {}; // CSV yang sudah dipilih per macro: ringkasan dari main process
const STEP_NAMES = { goto: 'Buka', click: 'Klik', type: 'Ketik', key: 'Tekan Enter', wait: 'Jeda', extract: 'Ambil ke CSV' };
function macroStepRow(m, s, i) {
  const row = document.createElement('div'); row.className = 'row site macro-step';
  const n = document.createElement('span'); n.className = 'step-n'; n.textContent = i + 1;
  const kind = document.createElement('span'); kind.className = 'step-kind'; kind.textContent = t(STEP_NAMES[s.type] || s.type);
  row.append(n, kind);
  const field = (value, key, attrs = {}) => {
    const inp = document.createElement('input'); inp.className = 'step-val'; inp.value = value; inp.spellcheck = false;
    Object.assign(inp, attrs);
    inp.onchange = () => call(api.macro('step', m.id, i, { [key]: inp.value }));
    inp.onkeydown = (e) => { if (e.key === 'Enter') inp.blur(); };
    return inp;
  };
  if (s.type === 'goto') row.append(field(s.url, 'url'));
  else if (s.type === 'type') row.append(field(s.value, 'value', s.secret ? { type: 'password', placeholder: t('Kata sandi (tidak direkam)') } : {}));
  else if (s.type === 'extract') {
    const f = field(s.col, 'col'); f.classList.add('short', 'col'); f.title = t('Nama kolom di CSV hasil');
    const tg = document.createElement('span'); tg.className = 'step-target'; tg.textContent = s.sample ? `“${s.sample}”` : s.sel; tg.title = s.sel;
    row.append(f, tg);
  }
  else if (s.type === 'wait') { const f = field(s.ms, 'ms', { type: 'number', min: 100, step: 100 }); f.classList.add('short'); const u = document.createElement('span'); u.className = 'step-target'; u.textContent = 'ms'; row.append(f, u); }
  else { const tg = document.createElement('span'); tg.className = 'step-target'; tg.textContent = s.text ? `“${s.text}”` : s.sel; tg.title = s.sel; row.append(tg); }
  const wait = document.createElement('button'); wait.className = 'btn small'; wait.textContent = t('+ Jeda'); wait.title = t('Tambah jeda setelah langkah ini');
  wait.onclick = () => call(api.macro('step', m.id, i, 'addWait'));
  const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus langkah'); rm.append(xIcon());
  rm.onclick = () => call(api.macro('step', m.id, i, 'delete'));
  row.append(wait, rm);
  return row;
}
// Panel CSV: nama file, jumlah baris, kolom yang cocok, pratinjau, jeda antarbaris, Mulai/Batal.
function csvPanel(m, c) {
  const box = document.createElement('div'); box.className = 'csv-panel';
  const head = document.createElement('div'); head.className = 'csv-head';
  head.textContent = t('{file} — {n} baris', { file: c.file, n: c.count });
  const cols = document.createElement('div'); cols.className = 'csv-cols';
  cols.append(...c.headers.map((h) => { const s = document.createElement('span'); s.textContent = h; s.className = c.columns.includes(h) ? 'used' : ''; return s; }));
  box.append(head, cols);
  if (!c.columns.length) {
    const w = document.createElement('div'); w.className = 'csv-warn';
    w.textContent = t('Macro ini belum memakai kolom apa pun. Ganti isi langkah Ketik dengan {{nama_kolom}}, misalnya {{example}}.', { example: c.headers[0] });
    box.append(w);
  }
  if (c.missing.length) {
    const w = document.createElement('div'); w.className = 'csv-warn';
    w.textContent = t('Kolom tidak ada di CSV: {cols}', { cols: c.missing.map((x) => `{{${x}}}`).join(', ') });
    box.append(w);
  }
  const table = document.createElement('table'); table.className = 'csv-preview';
  const tr = (cells, tag) => { const r = document.createElement('tr'); r.append(...cells.map((v) => { const td = document.createElement(tag); td.textContent = v; return td; })); return r; };
  table.append(tr(c.headers, 'th'), ...c.preview.map((row) => tr(c.headers.map((h) => row[h]), 'td')));
  const foot = document.createElement('div'); foot.className = 'csv-foot';
  const label = document.createElement('label'); label.textContent = t('Jeda antarbaris');
  const delay = document.createElement('input'); delay.type = 'number'; delay.min = 0; delay.max = 600; delay.step = 0.5; delay.value = 1; delay.className = 'step-val short';
  const unit = document.createElement('span'); unit.textContent = t('detik');
  const cancel = document.createElement('button'); cancel.className = 'btn'; cancel.textContent = t('Batal');
  cancel.onclick = () => { delete csvReady[m.id]; renderMacros(); };
  const start = document.createElement('button'); start.className = 'btn primary'; start.textContent = t('Mulai {n} baris', { n: c.count });
  start.disabled = !c.columns.length || c.missing.length > 0;
  start.onclick = async () => { delete csvReady[m.id]; await api.macroPlayCsv(m.id, Number(delay.value) || 0); renderMacros(); };
  label.append(delay, unit);
  foot.append(label, cancel, start);
  box.append(table, foot);
  return box;
}

// Hasil putaran CSV terakhir: jumlah berhasil/gagal, simpan baris yang gagal sebagai CSV baru.
function lastRunRow(m) {
  const r = m.lastRun;
  const row = document.createElement('div'); row.className = 'row macro-last';
  const text = document.createElement('div'); text.className = 'hint';
  text.textContent = (r.file ? t('Terakhir dengan {file}: {ok} berhasil, {fail} gagal', { file: r.file, ok: r.ok, fail: r.failed }) : t('Terakhir: {n} baris hasil', { n: r.results }))
    + (r.stopped ? ' · ' + t('dihentikan') : '');
  row.append(text);
  if (r.results) {
    const res = document.createElement('button'); res.className = 'btn primary small'; res.textContent = t('Simpan hasil ({n} baris)…', { n: r.results });
    res.onclick = async () => { const f = await api.macroSaveResults(m.id); if (f) toast(t('Tersimpan')); };
    row.append(res);
  }
  if (r.failed) {
    const save = document.createElement('button'); save.className = 'link'; save.textContent = t('Simpan baris yang gagal…');
    save.onclick = async () => { const f = await api.macroSaveFailed(m.id); if (f) toast(t('Tersimpan')); };
    row.append(save);
  }
  return row;
}

function renderMacros() {
  const M = data.macros;
  setSwitch($('macrosOn'), M.enabled);
  $('macroGroup').hidden = !M.enabled && !M.list.length;
  if (!M.list.length) {
    const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = t('Belum ada macro. Buka sebuah situs, lalu pilih Rekam Macro.');
    $('macroList').replaceChildren(empty);
    return;
  }
  // Dikelompokkan per situs; tiap situs bisa diekspor sendiri.
  const bySite = new Map();
  for (const m of M.list) bySite.set(m.site, [...(bySite.get(m.site) || []), m]);
  const sites = [...bySite.keys()].sort((a, b) => (a || '~').localeCompare(b || '~'));
  $('macroList').replaceChildren(...sites.flatMap((site) => [siteHead(site, bySite.get(site).length), ...bySite.get(site).flatMap(macroRows)]));
}

function siteHead(site, n) {
  const head = document.createElement('div'); head.className = 'macro-site';
  const name = document.createElement('span'); name.textContent = site || t('Tanpa situs');
  const count = document.createElement('span'); count.className = 'n'; count.textContent = t('{n} macro', { n });
  const exp = document.createElement('button'); exp.className = 'link'; exp.textContent = t('Ekspor situs ini…');
  exp.onclick = async () => { const f = await api.macroExport(null, site); if (f) toast(t('Macro diekspor')); };
  exp.hidden = !site;
  head.append(name, count, exp);
  return head;
}

function macroRows(m) {
  const M = data.macros;
  {
    const row = document.createElement('div'); row.className = 'row site ws-row macro-row';
    const name = document.createElement('input'); name.className = 'ws-name'; name.value = m.name; name.maxLength = 60; name.spellcheck = false;
    name.onchange = () => call(api.macro('rename', m.id, name.value));
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
    const count = document.createElement('button'); count.className = 'link age';
    count.textContent = t('{n} langkah', { n: m.steps.length }) + (openMacros.has(m.id) ? ' ▴' : ' ▾');
    count.onclick = () => { openMacros.has(m.id) ? openMacros.delete(m.id) : openMacros.add(m.id); renderMacros(); };
    const play = document.createElement('button'); play.className = 'btn'; play.textContent = t('Jalankan'); play.disabled = !M.enabled;
    play.onclick = () => call(api.macro('play', m.id));
    const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus {site}', { site: m.name }); rm.append(xIcon());
    rm.onclick = () => { if (confirm(t('Hapus macro "{name}"?', { name: m.name }))) call(api.macro('remove', m.id)); };
    const csv = document.createElement('button'); csv.className = 'btn'; csv.textContent = t('CSV…'); csv.disabled = !M.enabled || M.playing;
    csv.title = t('Jalankan sekali untuk setiap baris file CSV');
    csv.onclick = async () => {
      try { const r = await api.macroCsv(m.id); if (r) { csvReady[m.id] = r; renderMacros(); } } catch (e) { toast(t('Gagal: ') + e.message, 4000); }
    };
    const exp = document.createElement('button'); exp.className = 'remove'; exp.title = t('Ekspor macro ini');
    exp.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10.5v-8M5 5.5l3-3 3 3M3 10.5v2c0 .6.4 1 1 1h8c.6 0 1-.4 1-1v-2"/></svg>';
    exp.onclick = async () => { const f = await api.macroExport(m.id); if (f) toast(t('Macro diekspor')); };
    play.disabled = !M.enabled || M.playing;
    row.append(name, count, csv, play, exp, rm);
    const out = [row];
    if (csvReady[m.id]) out.push(csvPanel(m, csvReady[m.id]));
    if (m.lastRun) out.push(lastRunRow(m));
    if (openMacros.has(m.id)) out.push(...m.steps.map((s, i) => macroStepRow(m, s, i)));
    return out;
  }
}
$('macroImport').onclick = async () => {
  try { const n = await api.macroImport(); if (n != null) { data = await api.get(); render(); toast(t('{n} macro diimpor', { n })); } } catch (e) { toast(t('Gagal: ') + e.message, 4000); }
};
$('macroExportAll').onclick = async () => { const f = await api.macroExport(null); if (f) toast(t('Macro diekspor')); };
for (const k of ["tabAudio", "dupTabs", "linkPeek", "phoneView", "qrShare", "httpsOnly", "siteNotes", "hideWebrtcIp", "resumeReading", "linkStatus", "tabMru", "trails", "blockPopups", "jsonView", "downloadByType", "drafts", "tabRecord", "downloadSplit", "videoGrab", "floatPiece", "recall"]) $(k).onclick = () => call(api.setGeneral(k, !isOn($(k))));
$('macrosOn').onclick = () => call(api.setGeneral('macros', !isOn($('macrosOn'))));

// ---- Umum ----
function renderGeneral() {
  const g = data.general;
  $('language').replaceChildren(...g.languages.map((l) => new Option(l.label, l.id, false, l.id === g.language)));
  $('imageSearch').value = g.imageSearch;
  $('downloadMax').value = String(g.downloadMax);
  $('downloadLimit').value = String(g.downloadLimit);
  $('searchEngine').replaceChildren(...g.engines.map((e) => new Option(e.label, e.id, false, e.id === g.searchEngine)), new Option(t('Tambah mesin pencari…'), '+'));
  setSwitch($('restoreSession'), g.restoreSession);
  $('bookmarksBar').value = g.bookmarksBar;
  $('newTabPage').value = g.newTabPage;
  setSwitch($('prayerTimes'), g.prayer.enabled);
  setSwitch($('newtabNotes'), g.newtabNotes);
  setSwitch($('newtabSites'), g.newtabSites);
  $('newtabHiddenRow').hidden = !g.newTabHidden;
  $('newtabHiddenHint').textContent = t('{n} situs', { n: g.newTabHidden });
  $('clockMode').value = !g.clock.on ? 'off' : g.clock.format + (g.clock.seconds ? 's' : '');
  setSwitch($('newtabTodo'), g.newtabTodo);
  setSwitch($('readingList'), g.readingList);
  $('newtabBg').replaceChildren(...window.ntBg.TYPES.map(([v, label]) => new Option(t(label), v, false, v === g.newtabBg.type)));
  const bgOptions = window.ntBg.options(g.newtabBg, api.bg, bgDone, 'btn');
  $('newtabBgRow').hidden = !bgOptions;
  $('newtabBgRow').replaceChildren(...(bgOptions ? [bgOptions] : []));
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
  $('typeDirs').hidden = !data.extras.downloadByType;
  $('typeDirs').replaceChildren(...g.downloadFolders.map((f) => {
    const row = document.createElement('div');
    row.className = 'row';
    const text = document.createElement('div');
    text.className = 'text';
    text.append(Object.assign(document.createElement('div'), { className: 'label', textContent: f.name }), Object.assign(document.createElement('div'), { className: 'hint mono', textContent: f.dir }));
    const button = (label, fn) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = label; b.onclick = fn; return b; };
    row.append(text, ...(f.custom ? [button(t('Bawaan'), () => call(api.resetTypeDir(f.id)))] : []), button(t('Ubah…'), () => call(api.chooseTypeDir(f.id))));
    return row;
  }));
  setSwitch($('askWhereToSave'), g.askWhereToSave);
  setSwitch($('saveHistory'), g.saveHistory);
  $('historyCount').textContent = g.historyCount ? t('{n} halaman tercatat', { n: g.historyCount.toLocaleString(LOCALE) }) : t('Kosong');
  $('clearHistory').disabled = !g.historyCount;
}
for (const k of ['downloadMax', 'downloadLimit']) $(k).onchange = () => call(api.setGeneral(k, Number($(k).value)));
$('imageSearch').onchange = () => call(api.setGeneral('imageSearch', $('imageSearch').value), t('Mesin pencari gambar diganti'));
$('searchEngine').onchange = async () => {
  if ($('searchEngine').value === '+') { $('searchEngine').value = data.general.searchEngine; $('engineForm').hidden = false; $('engineForm').elements.name.focus(); return; }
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
$('newtabUnhide').onclick = () => call(api.setGeneral('newTabHidden', []), t('Situs favorit ditampilkan lagi'));
$('tintToolbar').onclick = () => call(api.setGeneral('tintToolbar', !isOn($('tintToolbar'))));
// Widget halaman tab baru: menyalakannya sekalian mengubah tab baru dari "Kosong" ke "Jam & situs favorit".
for (const key of ['newtabSites', 'prayerTimes', 'newtabNotes', 'newtabTodo', 'readingList']) {
  $(key).onclick = () => {
    const on = !isOn($(key));
    const needPage = on && $('newTabPage').value !== 'speed';
    call(api.setGeneral(key, on)).then(() => needPage && call(api.setGeneral('newTabPage', 'speed')));
  };
}
// Latar tab baru. Batal memilih file: hasilnya null, tampilan dikembalikan ke pilihan semula.
const bgDone = (snap) => call(snap || api.get());
$('newtabBg').onchange = async () => {
  const type = $('newtabBg').value;
  await bgDone(await window.ntBg.setType(type, data.general.newtabBg, api.bg));
  if (data.general.newtabBg.type !== 'none' && data.general.newTabPage !== 'speed') call(api.setGeneral('newTabPage', 'speed'));
};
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
function customSwatch(current, key = 'toolbarColor') {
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
    timer = setTimeout(() => api.setGeneral(key, input.value).then((d) => { data = d; }), 120);
  });
  input.addEventListener('change', () => call(api.setGeneral(key, input.value)));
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
  const broken = !off && d.provider === 'custom' && !/^https:\/\/\S+$/i.test(d.custom);
  $('dohHint').classList.toggle('bad', broken);
  $('dohHint').textContent = t(broken ? 'DNS aman sedang mati: alamat servernya belum diisi atau salah. Alamat harus diawali https://.' : d.mode === 'secure'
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
  $('permDefaults').replaceChildren(...p.types.filter((tp) => !['popups', 'copy'].includes(tp.id)).map((tp) => {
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
      const sel = permSelect(perms[tp.id], [['allow', t('Izinkan')], ['deny', t('Tolak')], ['ask', t(['popups', 'copy'].includes(tp.id) ? 'Bawaan' : 'Tanya')]]);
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
  setSwitch($('privateLockScreen'), l.onScreenLock);
  $('privateLockScreen').disabled = !l.hasPassword;
  $('privateLockIdle').value = String(l.idle);
  const h = l.hidden || { windows: 0, tabs: 0 };
  $('hiddenPrivateRow').hidden = !h.windows && !h.tabs;
  $('hiddenPrivateHint').textContent = [h.windows ? t('{n} jendela', { n: h.windows }) : '', h.tabs ? t('{n} tab', { n: h.tabs }) : ''].filter(Boolean).join(', ') + ' · ' + t('muncul lagi dalam keadaan terkunci');
  $('privateLockIdle').disabled = !l.hasPassword;
  $('lockOld').hidden = !l.hasPassword;
  $('lockRemove').hidden = !l.hasPassword;
  $('lockForgotRow').hidden = !l.hasPassword;
  $('lockNew').placeholder = t(l.hasPassword ? 'Password baru (min. 4 karakter)' : 'Buat password (min. 4 karakter)');
  $('lockSave').textContent = t(l.hasPassword ? 'Ganti' : 'Simpan');
  $('lockHint').textContent = l.hasPassword
    ? t('Jendela & tab privat ditutup layar kunci sampai password Cell diketik.')
    : t('Buat password dulu di bawah untuk memakai kunci.');
}
$('revealPrivate').onclick = () => call(api.revealPrivate(), t('Jendela privat ditampilkan'));
// Mematikan kunci butuh password yang diketik di kolom "Password lama". Gagal: pilihannya kembali seperti semula.
async function setLock(off, send, done) {
  const pw = $('lockOld').value;
  if (off && !pw) { renderPrivateLock(); toast(t('Ketik password lama di bawah dulu untuk mematikan kunci'), 4000); $('lockOld').focus(); return; }
  await call(send(off ? pw : undefined), done);
  renderPrivateLock();
  if (off) $('lockOld').value = '';
}
$('privateLockScreen').onclick = () => { const on = !isOn($('privateLockScreen')); setLock(!on, (pw) => api.setGeneral('privateLockScreen', on, pw)); };
$('privateLockIdle').onchange = () => { const n = Number($('privateLockIdle').value); setLock(!n, (pw) => api.setGeneral('privateLockIdle', n, pw)); };
$('privateLock').onchange = () => { const m = $('privateLock').value; setLock(m === 'off', (pw) => api.setPrivateLock(m, pw), t('Kunci jendela privat diperbarui')); };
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
  for (const k of ["tabAudio", "dupTabs", "linkPeek", "phoneView", "qrShare", "httpsOnly", "siteNotes", "hideWebrtcIp", "resumeReading", "linkStatus", "tabMru", "trails", "blockPopups", "jsonView", "downloadByType", "drafts", "tabRecord", "downloadSplit", "videoGrab", "floatPiece", "recall"]) setSwitch($(k), data.extras[k]);
  setSwitch($('focusMode'), data.focusMode);
  // Daftar catatan per situs (hanya kalau fiturnya menyala).
  $('siteNoteList').replaceChildren(...(data.extras.siteNotes ? data.siteNotes : []).map(({ site, text }) => {
    const row = document.createElement('div');
    row.className = 'row site';
    const box = document.createElement('div');
    box.className = 'text';
    const name = document.createElement('div');
    name.className = 'label';
    name.textContent = site;
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = text.replace(/\s+/g, ' ');
    box.append(name, hint);
    const rm = document.createElement('button');
    rm.className = 'remove';
    rm.title = t('Hapus catatan {site}', { site });
    rm.append(xIcon());
    rm.onclick = () => call(api.setGeneral('siteNoteRemove', site), t('Catatan dihapus'));
    row.append(box, rm);
    return row;
  }));
  renderExtras();
  renderShortcuts(); // settings-shortcuts.js
  renderMacros();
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
  $('cookieSites').replaceChildren(...data.cookieSites.map((s) => {
    const row = document.createElement('div'); row.className = 'row site';
    const name = document.createElement('div'); name.className = 'label'; name.textContent = s;
    const rm = document.createElement('button'); rm.className = 'remove'; rm.title = t('Hapus {site}', { site: s }); rm.append(xIcon());
    rm.onclick = () => call(api.setGeneral('cookieRemove', s), t('Cookie pihak ketiga diblokir lagi di {site}', { site: s }));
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

// Setelah semua skrip halaman siap (settings-extras.js dimuat sesudah file ini).
addEventListener('DOMContentLoaded', () => api.get().then((d) => {
  data = d;
  draft = null;
  render();
  showSection(location.hash.slice(1));
}));
// Diubah dari tempat lain (misalnya panel ⚙︎ di tab baru): ambil ulang dan tampilkan.
api.onRefresh(() => api.get().then((d) => { data = d; render(); }));
