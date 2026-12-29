// Pengaturan: shortcut keyboard & blokir putar otomatis. Dimuat setelah settings-extras.js.
/* global $, api, t, data, call, attempt, make, removeButton, setSwitch, isOn */
let recording = null; // { id, stop } selama menunggu kombinasi baru
let shortcutsChanged = false;

// Tombol keyboard → nama di shortcuts.js. e.code dipakai kalau ⌥ mengubah hurufnya (⌥S = ß).
const PUNCT = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`', Minus: '-', Equal: '=' };
const MAC_KEYS = /Mac/i.test(navigator.platform);
function comboOf(e) {
  let k = /^[a-z0-9]$/i.test(e.key) && !e.altKey ? e.key.toUpperCase() : null;
  k ??= /^(?:Key|Digit)(.)$/.exec(e.code)?.[1] ?? PUNCT[e.code] ?? (/^F\d+$/.test(e.key) ? e.key : null);
  if (!k) return null;
  const main = MAC_KEYS ? e.metaKey : e.ctrlKey;
  return [MAC_KEYS && e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', main && 'CmdOrCtrl', k].filter(Boolean).join('+');
}

const change = (id, keys) => { shortcutsChanged = true; attempt(api.shortcut(id, keys)); };

function record(button, id) {
  recording?.stop();
  const onKey = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return; // tunggu tombol utamanya
    if (e.key === 'Escape') { stop(); return; }
    const combo = comboOf(e);
    stop();
    change(id, combo || '?');
  };
  const stop = () => {
    if (recording?.stop !== stop) return;
    recording = null;
    removeEventListener('keydown', onKey, true);
    removeEventListener('blur', stop);
    button.removeEventListener('blur', stop);
    api.shortcutRecord(false);
    renderShortcuts();
  };
  recording = { id, stop };
  button.classList.add('recording');
  button.textContent = t('Tekan kombinasi…');
  addEventListener('keydown', onKey, true);
  addEventListener('blur', stop);
  button.addEventListener('blur', stop);
  api.shortcutRecord(true);
}

function shortcutRow(item) {
  const row = make('div', 'row sc-row');
  const text = make('div', 'text');
  text.append(make('div', 'label', item.name));
  row.append(text);
  if (item.changed && item.hasDefault) {
    const back = make('button', 'link', t('Atur ulang'));
    back.setAttribute('aria-label', `${t('Atur ulang')}: ${item.name}`);
    back.onclick = () => change(item.id, 'default');
    row.append(back);
  }
  const key = make('button', 'sc-key' + (item.keys ? '' : ' empty'), item.keys || t('Belum ada'));
  key.title = t('Klik, lalu tekan kombinasi baru');
  key.onclick = () => { key.focus(); record(key, item.id); };
  row.append(key);
  if (item.keys) row.append(removeButton(t('Kosongkan shortcut {name}', { name: item.name }), () => change(item.id, null)));
  return row;
}

function renderShortcuts() {
  if (recording) return; // jangan ganti tombol yang sedang menunggu
  $('shortcutGroups').replaceChildren(...data.shortcuts.map((g) => {
    const group = make('div', 'group');
    const card = make('div', 'card');
    card.append(...g.items.map(shortcutRow));
    group.append(make('h2', '', g.name), card);
    return group;
  }));
  $('shortcutReset').disabled = !data.shortcuts.some((g) => g.items.some((i) => i.changed));
  setSwitch($('blockAutoplay'), data.autoplay.block);
  $('autoplaySites').replaceChildren(...(data.autoplay.block ? data.autoplay.sites : []).map((s) => {
    const row = make('div', 'row site');
    row.append(make('div', 'label', s), removeButton(t('Hapus {site}', { site: s }), () => call(api.setGeneral('autoplayRemove', s))));
    return row;
  }));
}
$('shortcutReset').onclick = () => { shortcutsChanged = true; call(api.shortcut(null), t('Semua shortcut dikembalikan')); };
$('blockAutoplay').onclick = () => call(api.setGeneral('blockAutoplay', !isOn($('blockAutoplay'))));

// Bagian lain halaman ini juga menyebut shortcut: dimuat ulang begitu pindah bagian.
addEventListener('hashchange', () => { if (shortcutsChanged) location.reload(); });
