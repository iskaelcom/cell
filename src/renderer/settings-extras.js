// Pengaturan: hitung & kata kunci pencarian, bacakan, stabilo, rem situs. Dimuat setelah settings.js.
/* global $, api, t, data, call, setSwitch, isOn, xIcon, renderPasswords */
const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const removeButton = (title, fn) => { const b = make('button', 'remove'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.append(xIcon()); b.onclick = fn; return b; };
const errorText = (e) => e.message.replace(/^.*?Error: /, ''); // tanpa awalan "Error invoking remote method…"
// Seperti call(), tapi pesan salahnya bisa dibaca dan tampilan dikembalikan ke data semula.
const attempt = (promise, done) => call(promise.catch((e) => { renderExtras(); throw new Error(errorText(e)); }), done);

for (const k of ['searchKeywords', 'addressCalc', 'readAloud', 'highlights', 'siteLimits']) $(k).onclick = () => call(api.setGeneral(k, !isOn($(k))));
$('readAloudRate').onchange = () => call(api.setGeneral('readAloudRate', Number($('readAloudRate').value)));

const showForm = (id, on) => { $(id).hidden = !on; };
$('keywordForm').onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  attempt(api.keyword('put', null, { key: f.key.value, name: f.elements.name.value, url: f.url.value }).then((d) => { f.reset(); return d; }));
};
$('limitForm').onsubmit = (e) => {
  e.preventDefault();
  if ($('limitInput').value.trim()) attempt(api.limit('add', $('limitInput').value.trim()).then((d) => { e.target.reset(); return d; }));
};

$('engineForm').onsubmit = (e) => {
  e.preventDefault();
  const f = e.target;
  attempt(api.engine('put', null, { name: f.elements.name.value, url: f.url.value }).then((d) => { f.reset(); f.hidden = true; return d; }), t('Search engine diganti'));
};
$('engineForm').onkeydown = (e) => { if (e.key === 'Escape') { e.currentTarget.reset(); e.currentTarget.hidden = true; } };
function engineRow(item) {
  const row = make('div', 'row kw-row');
  const input = (cls, field) => {
    const i = make('input', cls);
    i.value = item[field];
    i.spellcheck = false;
    i.setAttribute('aria-label', field);
    i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
    i.onchange = () => attempt(api.engine('put', item.id, { ...item, [field]: i.value }));
    return i;
  };
  row.append(input('kw-name', 'name'), input('kw-url', 'url'), removeButton(t('Hapus {name}', { name: item.name }), () => attempt(api.engine('remove', item.id))));
  return row;
}

function keywordRow(item) {
  const row = make('div', 'row kw-row');
  const input = (cls, field) => {
    const i = make('input', cls);
    i.value = item[field];
    i.spellcheck = false;
    i.setAttribute('aria-label', field);
    i.onkeydown = (e) => { if (e.key === 'Enter') i.blur(); };
    i.onchange = () => attempt(api.keyword('put', item.key, { ...item, [field]: i.value }));
    return i;
  };
  row.append(input('kw-key', 'key'), input('kw-name', 'name'), input('kw-url', 'url'), removeButton(t('Hapus {name}', { name: item.name }), () => attempt(api.keyword('remove', item.key))));
  return row;
}

const DAYS = [['off', 'Tanpa jam blokir'], ['all', 'Setiap hari'], ['work', 'Senin–Jumat'], ['weekend', 'Sabtu–Minggu']];
function limitRow(rule) {
  const row = make('div', 'row limit-row');
  const change = (patch) => attempt(api.limit('update', rule.site, patch));
  const text = make('div', 'text');
  text.append(make('div', 'label', rule.site), make('div', 'hint', rule.minutes ? t('Terpakai {used} dari {n} menit hari ini', { used: Math.min(rule.used, rule.minutes), n: rule.minutes }) : t('Terpakai {used} menit hari ini', { used: rule.used })));
  const minutes = make('select');
  minutes.append(...data.siteLimits.minutes.map((n) => new Option(n ? t('{n} menit sehari', { n }) : t('Tanpa batas menit'), n, false, n === rule.minutes)));
  minutes.onchange = () => change({ minutes: Number(minutes.value) });
  const days = make('select');
  days.append(...DAYS.map(([v, label]) => new Option(t(label), v, false, v === rule.days)));
  days.onchange = () => change({ days: days.value });
  const controls = make('div', 'limit-controls');
  controls.append(minutes, days);
  if (rule.days !== 'off') {
    const time = (field) => { const i = make('input'); i.type = 'time'; i.required = true; i.value = rule[field]; i.onblur = () => { if (i.value && i.value !== rule[field]) change({ [field]: i.value }); }; return i; };
    controls.append(time('from'), make('span', '', '–'), time('to'));
  }
  row.append(text, controls, removeButton(t('Hapus {name}', { name: rule.site }), () => attempt(api.limit('remove', rule.site))));
  return row;
}

function highlightPage(page) {
  const box = make('div', 'row hl-page');
  const link = make('a', 'label', page.title);
  link.href = page.url;
  link.title = page.url;
  const rows = page.items.map((i) => {
    const r = make('div', 'hl-item');
    r.append(make('span', `hl-text ${i.color}`, i.text), removeButton(t('Hapus Stabilo Ini'), () => call(api.setGeneral('highlightRemove', i.id))));
    return r;
  });
  box.append(link, ...rows);
  return box;
}

// ---- Proxy ----
function renderProxy(p) {
  $('proxyMode').value = p.mode;
  $('proxyForm').hidden = p.mode === 'off';
  if (document.activeElement !== $('proxyServer')) $('proxyServer').value = p.server;
  $('proxyHint').textContent = t(p.mode === 'off'
    ? 'Buka semua halaman lewat server perantara, hanya untuk Cell.'
    : p.active
      ? 'Aktif, termasuk untuk tab privat. Alamat di jaringan lokal tetap langsung. Kalau proxy-nya mati, halaman tidak akan terbuka.'
      : 'Belum dipakai: isi alamat proxy-nya dulu.')
    + (p.mode === 'socks5' ? ` ${t('SOCKS5 dengan nama pengguna dan kata sandi tidak didukung.')}` : '');
}
$('proxyMode').onchange = () => attempt(api.setGeneral('proxyMode', $('proxyMode').value));
$('proxyForm').onsubmit = (e) => { e.preventDefault(); $('proxyServer').blur(); attempt(api.setGeneral('proxyServer', $('proxyServer').value), t('Proxy disimpan')); };

function renderExtras() {
  const typing = document.activeElement?.closest('#keywordList, #limitList input') ? document.activeElement.closest('#keywordList, #limitList') : null; // jangan ganti kolom yang sedang diketik
  setSwitch($('addressCalc'), data.addressCalc);
  if (!document.activeElement?.closest('#engineList')) $('engineList').replaceChildren(...data.general.customEngines.map(engineRow));
  setSwitch($('searchKeywords'), data.searchKeywords.enabled);
  showForm('keywordForm', data.searchKeywords.enabled);
  if (typing !== $('keywordList')) $('keywordList').replaceChildren(...(data.searchKeywords.enabled ? data.searchKeywords.list : []).map(keywordRow));
  renderShotFrame(data.shotFrame);
  renderProxy(data.proxy);
  setSwitch($('readAloud'), data.readAloud.enabled);
  $('readAloudRateRow').hidden = !data.readAloud.enabled;
  $('readAloudRate').replaceChildren(...data.readAloud.rates.map((r) => new Option(`${r.toLocaleString(LOCALE)}×`, r, false, r === data.readAloud.rate)));
  setSwitch($('highlights'), data.highlights.enabled);
  $('highlightList').replaceChildren(...data.highlights.pages.map(highlightPage));
  setSwitch($('siteLimits'), data.siteLimits.enabled);
  showForm('limitForm', data.siteLimits.enabled);
  if (typing !== $('limitList')) $('limitList').replaceChildren(...(data.siteLimits.enabled ? data.siteLimits.list : []).map(limitRow));
  renderPasswords(); // settings-passwords.js
}

// ---- Bingkai screenshot: pilihan warna & contoh hasilnya ----
$('shotFrameSize').onchange = () => call(api.setGeneral('shotFrameSize', $('shotFrameSize').value));
$('shotFrameBar').onclick = () => call(api.setGeneral('shotFrameBar', !isOn($('shotFrameBar'))));
function renderShotFrame(f) {
  const fill = (c) => (c ? `linear-gradient(135deg, ${c[0]}, ${c[1]})` : 'repeating-conic-gradient(#c8c8cc 0 25%, #fff 0 50%) 0 0 / 10px 10px');
  $('shotFrames').replaceChildren(...[{ id: null, name: t('Tanpa bingkai') }, ...f.list].map((x) => {
    const b = document.createElement('button');
    b.className = 'swatch' + (x.id ? '' : ' none') + (x.id === f.id ? ' active' : '');
    if (x.id) b.style.background = fill(x.colors);
    b.title = x.name;
    b.setAttribute('aria-label', x.name);
    b.onclick = () => call(api.setGeneral('shotFrame', x.id));
    return b;
  }), customSwatch(f.id, 'shotFrame'));
  for (const id of ['shotFramePreviewRow', 'shotFrameSizeRow', 'shotFrameBarRow']) $(id).hidden = !f.id;
  if (!f.id) return;
  const known = f.list.find((x) => x.id === f.id);
  $('shotFramePreview').style.background = fill(known ? known.colors : [f.id, f.id]);
  $('shotFramePreview').style.padding = `${f.pad * 0.6}px`;
  $('shotFrameDots').hidden = !f.bar;
  $('shotFrameSize').value = f.size;
  setSwitch($('shotFrameBar'), f.bar);
}
