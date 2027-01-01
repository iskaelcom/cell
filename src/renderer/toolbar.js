// UI toolbar. Tab tampil dalam urutan tetap; tab aktif sekaligus menjadi kolom URL.
const $ = (id) => document.getElementById(id);
const api = window.cell;
const t = window.i18n.t;
const isMac = /Mac/i.test(navigator.platform);
const strip = $('tabs');
const address = $('address');
const url = $('url');
// Elemen di dalam kolom URL: disimpan sekarang, karena kolom URL bisa sesaat lepas dari dokumen
// (tab aktif ditutup / pindah workspace) sehingga getElementById tidak menemukannya.
const hostEl = $('host');
const lockEl = $('lock');
const insecureEl = $('insecure');

const TAB_MIN = 28;        // lebar tab pasif mode ikon
const ACTIVE_MIN = 160;    // lebar minimum tab aktif
const ACTIVE_WANT = 300;   // lebar ideal tab aktif saat menghitung ruang
const GAP = 4;
const COMPACT_BELOW = 80;  // tab pasif jadi ikon saja kalau lebarnya kurang dari ini

let state = { tabs: [], activeId: null, canBack: false, canForward: false };
const nodes = new Map();   // id tab -> elemen, dipakai ulang supaya kolom URL tidak kehilangan fokus

const activeTab = () => state.tabs.find((t) => t.id === state.activeId);
const isBlank = (u) => !u || u === 'about:blank' || String(u).startsWith('cell://newtab');
const isEditing = () => address.classList.contains('focused');

function hostOf(u) {
  try {
    const x = new URL(u);
    return /^https?:$/.test(x.protocol) ? x.host.replace(/^www\./, '') : u;
  } catch { return u; }
}

// Tampilan kolom URL saat tidak diedit: ikon gembok + domain, rata tengah.
function renderDisplay(tab) {
  const blank = !tab || isBlank(tab.url) || tab.url.startsWith('data:');
  hostEl.textContent = blank ? '' : hostOf(tab.url);
  // Tanda peringatan: alamat tiruan, sertifikat bermasalah, atau situs tanpa HTTPS.
  const fake = !blank && state.lookalike;
  const warn = fake || (!blank && state.certBad);
  insecureEl.lastElementChild.textContent = !fake ? t('Tidak aman') : fake.like ? t('Mirip {site}', { site: fake.like }) : t('Alamat mencurigakan');
  insecureEl.title = fake ? t('Alamat ini memakai huruf yang dimiripkan dengan situs lain. Pastikan ini benar situs yang kamu tuju sebelum memasukkan data.') : '';
  lockEl.classList.toggle('hidden', blank || !!warn || !tab.url.startsWith('https:'));
  // Situs tanpa HTTPS: tanda "Tidak aman" (kecuali alamat di jaringan lokal).
  insecureEl.classList.toggle('hidden', !warn && (blank || !String(tab?.url).startsWith('http:') || state.local));
  url.placeholder = blank ? t('Cari atau ketik alamat') : '';
}

// ---- Warna situs: latar setengah tembus + teks terang/gelap sesuai kecerahan ----
const tintCanvas = document.createElement('canvas').getContext('2d');
function applyTint(color) {
  const root = document.documentElement;
  if (!color) {
    delete root.dataset.tint;
    root.style.removeProperty('--bar');
    root.style.removeProperty('--bar-solid');
    root.style.removeProperty('--bar-glass');
    return;
  }
  tintCanvas.fillStyle = '#000';
  tintCanvas.fillStyle = color; // menormalkan warna CSS apa pun jadi #rrggbb / rgba()
  const v = tintCanvas.fillStyle;
  let r, g, b;
  if (v.startsWith('#')) [r, g, b] = [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16));
  else [r, g, b] = (v.match(/[\d.]+/g) || [0, 0, 0]).map(Number);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  root.dataset.tint = lum < 0.6 ? 'dark' : 'light';
  root.style.setProperty('--bar', `rgba(${r}, ${g}, ${b}, 0.78)`);
  root.style.setProperty('--bar-solid', `rgba(${r}, ${g}, ${b}, 0.94)`);
  root.style.setProperty('--bar-glass', `rgba(${r}, ${g}, ${b}, 0.25)`);
}

function render() {
  const tab = activeTab();
  if (!isEditing()) { url.value = ''; renderDisplay(tab); }
  $('back').disabled = !state.canBack;
  $('forward').disabled = !state.canForward;
  $('reload').classList.toggle('loading', !!tab?.loading);
  renderShield(state.shield);
  renderPoles(state.poles);
  renderDownloads(state.downloads);
  applyTint(state.tint);
  renderWorkspace(state.workspace);
  renderTabs();
  renderSplit(state.split);
  renderSplitTools();
  renderLayout(state.toolbarLayout);
  $('shotBtn').disabled = !state.canShot;
  renderMacro(state.macro);
  renderRecord(state.record);
  $('videoBtn').hidden = !state.videos;
  renderWatch(state.watch);
  $('dupBtn').hidden = !state.dup;
  $('dupBtn').querySelector('.dup-text').textContent = t('Sudah terbuka · Pindah');
  $('dupBtn').title = t('Alamat ini sudah terbuka di tab lain. Klik untuk pindah ke tab itu.');
  document.documentElement.classList.toggle('locked', !!state.locked);
}

// "Sedang menonton": tahan kunci-saat-diam jendela privat (pengguna menekannya sendiri saat menonton video).
function renderWatch(w) {
  const btn = $('watchBtn');
  btn.hidden = !w;
  if (!w) return;
  btn.classList.toggle('on', !!w.on);
  btn.querySelector('.watch-text').textContent = w.on ? t('Menonton') : '';
  btn.title = w.on
    ? t('Sedang menonton: kunci saat diam ditahan (maks. 4 jam). Klik untuk mematikan.')
    : t('Sedang menonton video? Klik supaya jendela privat tidak terkunci setelah diam {n} menit.', { n: w.minutes });
}

// Macro sedang direkam/diputar: tombol merah kecil, klik untuk berhenti.
function renderMacro(m) {
  const btn = $('macroBtn');
  btn.hidden = !m;
  if (!m) return;
  const paused = !!m.paused;
  btn.classList.toggle('playing', !!m.playing && !paused);
  btn.classList.toggle('paused', paused);
  // Banyak baris CSV: kemajuan dihitung per baris; satu putaran: per langkah.
  const csv = m.playing && m.rows > 0;
  btn.querySelector('.macro-text').textContent = m.recording ? t('Rekam') : paused ? t('Captcha · Lanjutkan') : csv ? t('Baris') : t('Macro');
  btn.querySelector('.macro-count').textContent = m.recording || paused ? (m.recording ? m.steps : '') : csv ? `${m.row}/${m.rows}` : `${m.index}/${m.total}`;
  btn.style.setProperty('--p', !m.playing ? 0 : csv ? (m.row - 1 + m.index / m.total) / m.rows : m.index / m.total);
  btn.title = m.recording ? t('Berhenti merekam & simpan macro')
    : paused ? t('Selesaikan captcha di halaman, lalu klik untuk melanjutkan (berhenti: menu Tampilan → Hentikan Macro)')
    : t('Hentikan macro');
}

// Tab sedang direkam jadi video: titik merah dan lamanya, klik untuk berhenti.
let recTimer = null;
function renderRecord(r) {
  const btn = $('recBtn');
  btn.hidden = !r;
  clearInterval(recTimer);
  if (!r) return;
  btn.disabled = r.saving;
  btn.classList.toggle('mic', !!r.mic);
  btn.title = r.mic ? t('Tab dan mikrofonmu sedang direkam. Klik untuk berhenti dan menyimpan.') : r.silent ? t('Tab sedang direkam tanpa suara. Klik untuk berhenti dan menyimpan.') : t('Tab sedang direkam. Klik untuk berhenti dan menyimpan.');
  const tick = () => {
    const s = Math.max(0, Math.floor((Date.now() - r.startedAt) / 1000));
    const two = (n) => String(n).padStart(2, '0');
    btn.querySelector('.rec-time').textContent = r.saving ? t('Menyimpan…') : `${s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`;
  };
  tick();
  if (!r.saving) recTimer = setInterval(tick, 1000);
}

// Susunan tombol toolbar dari Pengaturan → Tampilan: urutan per sisi & tombol yang disembunyikan.
let layoutKey = '';
function renderLayout(layout) {
  if (!layout) return;
  const key = JSON.stringify(layout);
  if (key === layoutKey) return;
  layoutKey = key;
  const left = document.querySelector('.group.left');
  const right = document.querySelector('.group.right');
  // Kiri: sebelum tombol workspace. Kanan: setelah tombol belah layar, sebelum menu ☰.
  for (const id of layout.left) left.insertBefore($(id), $('workspace'));
  for (const id of layout.right) right.insertBefore($(id), $('menu'));
  for (const id of [...layout.left, ...layout.right]) $(id).classList.toggle('user-hidden', layout.hidden.includes(id));
}

// Tombol belah layar di toolbar kanan (hanya kalau fiturnya aktif di Pengaturan).
function renderSplitTools() {
  const on = !!state.splitAvailable;
  const split = !!state.split;
  $('splitTools').hidden = !on;
  document.documentElement.classList.toggle('has-split-tools', on);
  $('splitBtn').hidden = split;
  for (const id of ['swapBtn', 'unsplitBtn', 'closePaneBtn']) $(id).hidden = !split;
  // Ikon "tutup halaman aktif": tanda × di sisi halaman yang aktif.
  $('closePaneBtn').classList.toggle('right', split && state.split.focus === 2);
}

// Tombol workspace (hanya kalau fitur aktif): titik warna + nama.
function renderWorkspace(ws) {
  const btn = $('workspace');
  btn.hidden = !ws;
  document.documentElement.classList.toggle('has-ws', !!ws);
  if (!ws) return;
  btn.querySelector('.ws-name').textContent = ws.name;
  btn.style.setProperty('--ws', ws.color);
  btn.title = t('Workspace: {name}', { name: ws.name });
}

// Tombol Poles: hanya kalau fiturnya aktif & tab berisi halaman web. Berwarna + titik kalau situs ini dipoles.
function renderPoles(p) {
  const btn = $('polesBtn');
  btn.hidden = !p?.available;
  if (!p?.available) return;
  btn.classList.toggle('on', !!p.active);
  btn.querySelector('.dot').hidden = !p.active;
  btn.title = p.active ? t('Poles aktif di {site} (⌥⌘L)', { site: p.site }) : t('Poles Situs Ini (⌥⌘L)');
}

function renderShield(shield) {
  const btn = $('shield');
  btn.disabled = !shield?.available;
  btn.classList.toggle('off', !!shield?.available && !shield.on);
  btn.title = !shield?.available
    ? t('Pemblokir iklan')
    : shield.on
      ? t('Pemblokir iklan {level} aktif di {site}', { level: shield.level, site: shield.site })
      : t('Pemblokir iklan mati di {site}', { site: shield.site });
  const count = shield?.available && shield.on ? shield.blocked : 0;
  $('badge').textContent = count > 99 ? '99+' : String(count);
  $('badge').hidden = !count;
}

function renderDownloads(d) {
  const btn = $('downloads');
  if (!d) return;
  btn.classList.toggle('active', d.active > 0);
  btn.classList.toggle('indeterminate', d.active > 0 && d.progress === null);
  if (d.progress !== null) btn.style.setProperty('--offset', String(75.4 * (1 - d.progress)));
  btn.querySelector('.dot').hidden = !(d.unseen > 0 && d.active === 0);
  btn.title = d.active ? t('{n} download berjalan', { n: d.active }) : t('Download (⇧⌘J)');
}

// ---- Seret tab untuk mengurutkan ----
// Urutannya diubah di sini selama diseret, dan baru dikirim ke Cell saat dilepas. Tab aktif juga bisa diseret dari kolom
// alamatnya, selama alamatnya tidak sedang diedit.
let drag = null; // { id, el, startX, grab, moved, before, out }
function dragOrder(tabs) {
  if (!drag?.moved || drag.out) return tabs;
  const tab = tabs.find((x) => x.id === drag.id);
  if (!tab) { endDrag(false); return tabs; }
  const rest = tabs.filter((x) => x !== tab);
  const at = rest.findIndex((x) => x.id === drag.before);
  rest.splice(at < 0 ? rest.length : at, 0, tab);
  return rest;
}
function startDrag(id, el, e) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || state.locked) return;
  if (isEditing() && address.contains(e.target)) return; // memilih teks alamat
  if (e.target.closest('.x, .star, .key, .note, .zoom, .popups, .capture, .audio, .book')) return;
  const r = el.getBoundingClientRect();
  drag = { id, el, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, grab: e.clientX - r.left, moved: false, before: null };
}
function moveDrag(e) {
  if (!drag || e.pointerId !== drag.pointer) return;
  if (!(e.buttons & 1)) { endDrag(true); return; } // tombolnya dilepas di luar toolbar
  if (!drag.moved) {
    if (Math.max(Math.abs(e.clientX - drag.startX), Math.abs(e.clientY - drag.startY)) < 6) return;
    const i = state.tabs.findIndex((x) => x.id === drag.id);
    drag.moved = true;
    drag.before = state.tabs[i + 1]?.id ?? null;
    strip.setPointerCapture(drag.pointer);
    drag.el.classList.add('dragging');
    api.send('tab:dragStart', drag.id); // dari sini Cell memantau kursor di luar toolbar (tab-drag.js)
  }
  if (drag.out) return;
  const { el } = drag;
  const order = dragOrder(state.tabs);
  const at = order.findIndex((x) => x.id === drag.id);
  const pinned = !!order[at]?.pinned;
  const left = e.clientX - drag.grab;
  const right = left + el.offsetWidth;
  const middle = (x) => { const n = nodes.get(x.id); if (!n?.isConnected || !!x.pinned !== pinned) return null; const r = n.getBoundingClientRect(); return r.left + r.width / 2; };
  let to = at;
  for (let i = at - 1; i >= 0; i--) { const m = middle(order[i]); if (m === null || left >= m) break; to = i; }
  for (let i = at + 1; to >= at && i < order.length; i++) { const m = middle(order[i]); if (m === null || right <= m) break; to = i; }
  if (to !== at) {
    drag.before = (to < at ? order[to] : order[to + 1])?.id ?? null;
    renderTabs();
  }
  // Tab mengikuti kursor, tapi tidak keluar dari deretan.
  el.style.transform = '';
  const home = el.getBoundingClientRect();
  const box = strip.getBoundingClientRect();
  const x = Math.min(Math.max(left, box.left), box.right - home.width);
  el.style.transform = `translateX(${x - home.left}px)`;
}
// 'out' = kursor keluar dari toolbar, 'in' = kembali, 'end' = tabnya sudah dilepas di luar.
api.onTabDrag((what) => {
  if (!drag?.moved) return;
  if (what === 'end') { endDrag(false, true); return; }
  drag.out = what === 'out';
  drag.el.style.transform = '';
  drag.el.classList.toggle('leaving', drag.out);
  renderTabs();
});
// Dipanggil dari Cell: tab yang akan berada di kanan tab yang dilepas di titik x (null = paling kanan).
window.tabAt = (x) => state.tabs.find((tab) => { const n = nodes.get(tab.id); if (!n?.isConnected) return false; const r = n.getBoundingClientRect(); return x < r.left + r.width / 2; })?.id ?? null;
function endDrag(keep, sent = false) {
  const d = drag;
  drag = null;
  if (!d?.moved) return;
  if (!sent) api.send('tab:dragEnd', keep);
  d.el.classList.remove('dragging', 'leaving');
  d.el.style.transform = '';
  if (strip.hasPointerCapture(d.pointer)) strip.releasePointerCapture(d.pointer);
  dropped = true; // klik yang menyusul seretan jangan memindahkan tab aktif
  setTimeout(() => { dropped = false; }, 0);
  if (keep && !d.out) {
    drag = d;
    state.tabs = dragOrder(state.tabs);
    drag = null;
    api.send('tab:move', d.id, d.before);
  }
  renderTabs();
}
let dropped = false;
strip.addEventListener('dragstart', (e) => { if (!(isEditing() && address.contains(e.target))) e.preventDefault(); }, true); // ikon situs berupa gambar: yang diseret tabnya, bukan gambarnya
strip.addEventListener('click', (e) => { if (dropped) e.stopPropagation(); }, true);
addEventListener('pointermove', moveDrag);
addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.pointer) endDrag(true); });
addEventListener('pointercancel', () => endDrag(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag?.moved) endDrag(false); });

function renderTabs() {
  const tabs = dragOrder(state.tabs);
  const n = tabs.length;
  const ai = Math.max(0, tabs.findIndex((t) => t.id === state.activeId));
  const width = strip.clientWidth;

  // Berapa tab pasif (atau chip "+N") yang muat di samping tab aktif.
  const slots = Math.max(0, Math.floor((width - ACTIVE_MIN + GAP) / (TAB_MIN + GAP)));
  let from = 0;
  let to = n;
  if (n - 1 > slots) {
    // Terlalu banyak: tampilkan tab di sekitar tab aktif, sisanya jadi chip "+N" di ujung.
    const keep = Math.max(0, slots - 2);
    from = Math.max(0, ai - Math.floor(keep / 2));
    to = Math.min(n, from + keep + 1);
    from = Math.max(0, to - keep - 1);
  }
  const hiddenLeft = from;
  const hiddenRight = n - to;
  const passiveCount = to - from - 1 + (hiddenLeft ? 1 : 0) + (hiddenRight ? 1 : 0);
  const compact = passiveCount > 0 && (width - ACTIVE_WANT - passiveCount * GAP) / passiveCount < COMPACT_BELOW;

  const wanted = [];
  if (hiddenLeft) wanted.push(chip('left', hiddenLeft));
  for (const t of tabs.slice(from, to)) wanted.push(updateNode(t, compact));
  if (hiddenRight) wanted.push(chip('right', hiddenRight));

  // Susun ulang hanya elemen yang posisinya berubah.
  wanted.forEach((el, i) => { if (strip.children[i] !== el) strip.insertBefore(el, strip.children[i] || null); });
  while (strip.children.length > wanted.length) strip.lastChild.remove();

  // Buang elemen tab yang sudah ditutup.
  for (const id of nodes.keys()) if (!tabs.some((t) => t.id === id)) nodes.delete(id);
}

function updateNode(tab, compact) {
  let el = nodes.get(tab.id);
  if (!el) {
    el = createNode(tab.id);
    nodes.set(tab.id, el);
  }
  const active = tab.id === state.activeId;
  el.className = 'tab' + (active ? ' active' : '') + (compact ? ' compact' : '') + (tab.loading ? ' loading' : '') + (tab.private ? ' private' : '') + (tab.asleep && !active ? ' asleep' : '') + (tab.pinned ? ' pinned' : '') + (drag?.moved && drag.id === tab.id ? (drag.out ? ' dragging leaving' : ' dragging') : '');
  if (tab.private && !el._mask) {
    el._mask = document.createElement('span');
    el._mask.className = 'mask';
    el._mask.append($('mask-icon').content.cloneNode(true));
    el.insertBefore(el._mask, el._title);
  }
  // Warna sandbox privat: tab dengan warna sama berbagi cookie & login, warna beda terpisah.
  if (tab.private && tab.sandboxColor) {
    el.style.setProperty('--sb', tab.sandboxColor);
    el._mask.title = tab.sandboxNumber ? t('Sandbox privat {n}', { n: tab.sandboxNumber }) : t('Sandbox privat bersama');
  } else {
    el.style.removeProperty('--sb');
  }
  el.title = active ? '' : (tab.title || tab.url || t('Tab Baru'));
  el._title.textContent = tab.title || hostOf(tab.url) || t('Tab Baru');
  setIcon(el, tab);
  // Ikon suara (opsional): 🔊 berbunyi, 🔇 dibisukan. Klik untuk mengubah.
  el._float.hidden = !tab.floating;
  el._audio.hidden = !tab.audio;
  if (tab.audio && el._audio._state !== tab.audio) {
    el._audio._state = tab.audio;
    el._audio.replaceChildren($(tab.audio === 'muted' ? 'muted-icon' : 'sound-icon').content.cloneNode(true));
    el._audio.classList.toggle('muted', tab.audio === 'muted');
  }
  if (tab.audio) el._audio.title = t(tab.audio === 'muted' ? 'Nyalakan suara tab' : 'Bisukan tab');
  // Kamera/mikrofon sedang dipakai: ikon merah, klik untuk menghentikan. Tab kecil (ringkas/disematkan): titik merah.
  el._capture.hidden = !tab.capture;
  if (tab.capture && el._capture._state !== tab.capture) {
    el._capture._state = tab.capture;
    el._capture.replaceChildren($(tab.capture === 'microphone' ? 'mic-icon' : 'camera-icon').content.cloneNode(true));
  }
  if (tab.capture) {
    el._capture.title = t({ camera: 'Kamera sedang dipakai', microphone: 'Mikrofon sedang dipakai', both: 'Kamera & mikrofon sedang dipakai' }[tab.capture]);
    if (!active) el.title += `\n${el._capture.title}`;
  }
  // Popup yang diblokir di halaman ini: tombol di kolom alamat, hanya di tab aktif.
  // Begitu juga halaman yang mencoba membelokkan diri ke situs lain.
  el._popups.hidden = !(tab.popups || tab.held) || !active;
  if (!el._popups.hidden && el._popups._held !== tab.held) {
    el._popups._held = tab.held;
    el._popups.firstElementChild.replaceWith($(tab.held ? 'held-icon' : 'popup-icon').content.firstElementChild.cloneNode(true));
    el._popups.lastElementChild.textContent = t(tab.held ? 'Pengalihan ditahan' : 'Popup diblokir');
  }
  if (tab.held) el._popups.title = t('Halaman ini mencoba pindah ke situs lain. Klik untuk pilihan.');
  else if (tab.popups) el._popups.title = t('{n} popup diblokir. Klik untuk mengizinkan.', { n: tab.popups });
  el._archive.hidden = !tab.gone || !active;
  // Tab dikunci: gembok menggantikan tanda ×.
  if (el._x._keep !== tab.keep) {
    el._x._keep = tab.keep;
    el._x.replaceChildren($(tab.keep ? 'keep-icon' : 'x-icon').content.cloneNode(true));
    el._x.title = t(tab.keep ? 'Tab dikunci. Klik kanan untuk membukanya.' : 'Tutup tab (⌘W)');
    el._x.classList.toggle('keep', tab.keep);
  }
  el.classList.toggle('picked', !!state.picked?.includes(tab.id));
  // Tab terbelah: favicon kecil halaman satunya, di samping ikon utama.
  if (tab.split) {
    if (!el._icon2) { el._icon2 = document.createElement('span'); el._icon2.className = 'icon2'; el.insertBefore(el._icon2, el._icon.nextSibling); }
    el._icon2.title = tab.split.title || '';
    el._icon2.dataset.side = tab.split.side;
    const key = tab.split.favicon || 'letter:' + (tab.split.title || '•').trim().charAt(0).toUpperCase();
    if (el._icon2._key !== key) {
      el._icon2._key = key;
      if (tab.split.favicon) { const img = document.createElement('img'); img.src = tab.split.favicon; img.onerror = () => img.remove(); el._icon2.replaceChildren(img); }
      else el._icon2.replaceChildren(key.slice(7));
    }
    el.classList.add('split');
  } else if (el._icon2) { el._icon2.remove(); el._icon2 = null; }

  if (active) {
    if (address.parentNode !== el) el.insertBefore(address, el._zoom);
    const zoomed = state.zoom && state.zoom !== state.defaultZoom;
    el._zoom.hidden = !zoomed;
    el._zoom.textContent = zoomed ? `${state.zoom}%` : '';
    el._zoom.title = t('Kembalikan zoom ke {n}% (⌘0)', { n: state.defaultZoom });
    el._book.hidden = !(tab.readerable || tab.reader);
    el._book.classList.toggle('on', !!tab.reader);
    el._book.title = t(tab.reader ? 'Keluar dari mode baca (⌥⌘R)' : 'Mode baca (⌥⌘R)');
    el._note.hidden = !state.siteNote;
    el._note.classList.toggle('has', !!state.siteNote?.has);
    el._note.title = t(state.siteNote?.has ? 'Catatan situs ini (ada catatan)' : 'Catatan situs ini');
    el._key.hidden = !state.password;
    el._key.classList.toggle('has', !!state.password?.has);
    el._key.title = t(state.password?.has ? 'Isi kata sandi (ada akun tersimpan)' : 'Isi kata sandi');
    const canMark = /^https?:/.test(tab.url || '');
    el._star.hidden = !canMark;
    el._star.classList.toggle('on', !!state.bookmarked);
    el._star.title = t(state.bookmarked ? 'Hapus dari markah (⌘D)' : 'Simpan ke markah (⌘D)');
  }
  return el;
}

function createNode(id) {
  const el = document.createElement('div');
  el._icon = document.createElement('span');
  el._title = document.createElement('span');
  el._title.className = 'title';
  el._zoom = document.createElement('span');
  el._zoom.className = 'zoom';
  el._book = document.createElement('span');
  el._book.className = 'book';
  el._book.append($('book-icon').content.cloneNode(true));
  el._note = document.createElement('span');
  el._note.className = 'note';
  el._note.hidden = true;
  el._note.append($('note-icon').content.cloneNode(true));
  el._key = document.createElement('span');
  el._key.className = 'key';
  el._key.hidden = true;
  el._key.append($('key-icon').content.cloneNode(true));
  el._star = document.createElement('span');
  el._star.className = 'star';
  el._star.append($('star-icon').content.cloneNode(true));
  el._x = document.createElement('span');
  el._x.className = 'x';
  el._capture = document.createElement('span');
  el._capture.className = 'capture';
  el._capture.hidden = true;
  el._popups = document.createElement('span');
  el._popups.className = 'popups';
  el._popups.hidden = true;
  const popupText = document.createElement('span');
  popupText.textContent = t('Popup diblokir');
  el._popups.append($('popup-icon').content.cloneNode(true), popupText);
  el._popups.addEventListener('click', (e) => { e.stopPropagation(); const r = el._popups.getBoundingClientRect(); api.send('ui:popups', id, r.left, r.bottom + 6); });
  el._popups.addEventListener('mousedown', (e) => e.stopPropagation());
  el._archive = document.createElement('span');
  el._archive.className = 'popups archive';
  el._archive.hidden = true;
  el._archive.title = t('Halaman ini sudah tidak ada. Cari salinannya di web.archive.org.');
  el._archive.append($('archive-icon').content.cloneNode(true), Object.assign(document.createElement('span'), { textContent: t('Lihat versi arsip') }));
  el._archive.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:archive'); });
  el._archive.addEventListener('mousedown', (e) => e.stopPropagation());
  el._audio = document.createElement('span');
  el._audio.className = 'audio';
  el._audio.hidden = true;
  el._audio.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:tabMute', id); });
  el._audio.addEventListener('mousedown', (e) => e.stopPropagation()); // jangan mulai menyeret tab
  // Potongan halamannya sedang melayang: klik ikonnya untuk menutup potongan itu.
  el._float = document.createElement('span');
  el._float.className = 'audio';
  el._float.hidden = true;
  el._float.title = t('Potongannya sedang melayang. Klik untuk menutup potongan.');
  el._float.append($('float-icon').content.cloneNode(true));
  el._float.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:floatEnd', id); });
  el._float.addEventListener('mousedown', (e) => e.stopPropagation());
  el.append(el._icon, el._capture, el._float, el._audio, el._book, el._title, el._archive, el._popups, el._zoom, el._key, el._note, el._star, el._x); // ikon mode baca di kiri kolom URL
  el._capture.addEventListener('click', (e) => { e.stopPropagation(); const r = el._capture.getBoundingClientRect(); api.send('ui:tabCapture', id, r.left, r.bottom + 6); });
  el._capture.addEventListener('mousedown', (e) => e.stopPropagation());
  el._zoom.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:zoomReset'); });
  el._book.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:reader'); });
  el._note.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:siteNote'); });
  el._key.addEventListener('click', (e) => { e.stopPropagation(); api.send('ui:password', el._key.getBoundingClientRect().right); });
  el._star.addEventListener('click', (e) => { e.stopPropagation(); const r = el._star.getBoundingClientRect(); api.send('ui:bookmark', r.right, r.bottom + 6); });

  el._x.addEventListener('click', (e) => { e.stopPropagation(); api.send('tab:close', id); });
  el.addEventListener('click', (e) => {
    if (id === state.activeId) { 
      if (state.picked?.length && !address.contains(e.target)) api.send('ui:unpick');
      else if (!isEditing()) { url.focus(); justFocused = false; } // ikon situs & tepi tab: sama seperti kolom alamat
      return;
    }
    // ⌘+klik (Ctrl di Windows) memilih beberapa tab, ⇧+klik memilih sampai tab ini.
    if (isMac ? e.metaKey : e.ctrlKey) api.send('ui:pick', id);
    else if (e.shiftKey) api.send('ui:pickRange', id);
    else api.send('tab:activate', id);
  });
  el.addEventListener('pointerdown', (e) => startDrag(id, el, e));
  el.addEventListener('auxclick', (e) => { if (e.button === 1) api.send('tab:close', id); });
  el.addEventListener('contextmenu', (e) => {
    if (id === state.activeId && address.contains(e.target)) return; // klik kanan di kolom URL: menu edit biasa
    e.preventDefault();
    api.send('ui:tabMenu', id, e.clientX, e.clientY);
  });
  return el;
}

function setIcon(el, tab) {
  const internal = String(tab.url).startsWith('cell://');
  const key = internal ? tab.url : tab.favicon || 'letter:' + (tab.title || hostOf(tab.url) || '•').trim().charAt(0).toUpperCase();
  if (el._iconKey === key) return;
  el._iconKey = key;
  let icon;
  if (internal) {
    icon = document.createElement('span');
    const tpl = tab.url.startsWith('cell://history') ? 'clock-icon' : tab.url.startsWith('cell://bookmarks') ? 'star-icon' : 'gear-icon';
    icon.append($(tpl).content.cloneNode(true));
  } else if (tab.favicon) {
    icon = document.createElement('img');
    icon.src = tab.favicon;
    icon.onerror = () => { el._iconKey = null; tab.favicon = null; setIcon(el, tab); };
  } else {
    icon = document.createElement('span');
    icon.textContent = key.slice(7);
  }
  icon.className = internal ? 'icon gear' : 'icon';
  el._icon.replaceWith(icon);
  el._icon = icon;
}

const chips = {};
function chip(side, count) {
  let el = chips[side];
  if (!el) {
    el = chips[side] = document.createElement('div');
    el.className = 'more';
    el.title = t('Semua tab');
    el.addEventListener('click', () => {
      const r = el.getBoundingClientRect();
      api.send('ui:overflow', r.left, r.bottom + 4);
    });
  }
  el.textContent = `+${count}`;
  return el;
}

// ---- Kolom URL ----
let justFocused = false;
// Ketikan yang "tercuri": halaman tab baru yang selesai dimuat bisa merebut fokus sesaat setelah ⌘T,
// lalu Cell mengembalikannya. Ketikan & posisi kursor disimpan saat blur dan dipulihkan kalau fokus
// kembali dengan cepat di tab yang sama, supaya huruf yang sudah diketik tidak hilang.
let draft = null;
url.addEventListener('focus', () => {
  const tab = activeTab();
  address.classList.add('focused');
  api.send('ui:editing', true);
  if (draft && draft.tabId === state.activeId && (draft.keep || Date.now() - draft.at < 2000)) {
    url.value = draft.value;
    url.setSelectionRange(draft.start, draft.end);
    draft = null;
    if (url.value) api.send('ui:suggest', url.value, false, anchorRect());
    return;
  }
  if (!(draft?.keep && draft.tabId !== state.activeId)) draft = null; // simpanan tab lain tetap
  url.value = tab && !isBlank(tab.url) && !tab.url.startsWith('data:') ? tab.url : '';
  url.select();
  justFocused = true;
});
// Kolom alamat baru diberi fokus saat kliknya selesai, supaya menekan lalu menggeser berarti menyeret tab.
address.addEventListener('mousedown', (e) => { if (e.button === 0 && !isEditing()) e.preventDefault(); });
address.addEventListener('click', () => { if (!isEditing()) { url.focus(); justFocused = false; } });
url.addEventListener('mouseup', (e) => {
  if (justFocused) e.preventDefault(); // pertahankan seleksi teks setelah klik pertama
  justFocused = false;
});
url.addEventListener('blur', () => {
  // Ada ketikan yang belum dikirim: simpan sebentar (lihat focus di atas).
  // Kolom kosong tidak menimpa ketikan tersimpan milik tab lain (misalnya setelah ⌘T lalu klik tab lama).
  if (url.value && url.value !== (activeTab()?.url || '')) {
    draft = { value: url.value, start: url.selectionStart, end: url.selectionEnd, tabId: state.activeId, at: Date.now() };
  } else if (!(draft?.keep && draft.tabId !== state.activeId)) {
    draft = null;
  }
  // Jendela kehilangan fokus (pindah aplikasi/jendela): simpan ketikan sampai kembali ke tab ini, seperti Chrome.
  const d = draft;
  setTimeout(() => { if (d && draft === d && !document.hasFocus()) d.keep = true; }, 0);
  api.send('ui:suggestHide', true);
  address.classList.remove('focused');
  api.send('ui:editing', false);
  url.value = '';
  renderDisplay(activeTab());
});
// ---- Saran otomatis ----
function anchorRect() {
  const r = (address.parentNode || address).getBoundingClientRect();
  return { left: r.left, width: r.width };
}
url.addEventListener('input', (e) => {
  api.send('ui:suggest', url.value, String(e.inputType || '').startsWith('delete'), anchorRect());
});
// Pelengkap otomatis: tambahkan sisa nama situs dan seleksi bagian tambahannya.
api.onInline(({ typed, completion }) => {
  if (!isEditing() || url.value !== typed || url.selectionStart !== typed.length) return;
  const base = typed.trimEnd();
  if (!completion.toLowerCase().startsWith(base.toLowerCase())) return;
  url.value = base + completion.slice(base.length);
  url.setSelectionRange(base.length, url.value.length);
});
// Panah atas/bawah: isi address bar dengan saran yang dipilih.
api.onFill((text) => {
  if (!isEditing()) return;
  url.value = text;
  url.setSelectionRange(text.length, text.length);
});

url.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    api.send('ui:suggestMove', e.key === 'ArrowDown' ? 1 : -1);
    return;
  }
  if (e.key === 'Enter' && url.value.trim()) {
    api.send('tab:navigate', url.value);
    url.blur();
    draft = null; // Enter/Esc: sengaja selesai, jangan pulihkan ketikan
  } else if (e.key === 'Escape') {
    api.send('ui:suggestHide', false);
    url.blur();
    draft = null; // Enter/Esc: sengaja selesai, jangan pulihkan ketikan
    api.send('ui:focusPage');
  }
});

// ---- Tombol ----
// Klik: satu halaman. Klik kanan atau tahan: daftar halaman untuk dilompati langsung.
for (const dir of ['back', 'forward']) {
  const btn = $(dir);
  let held = false;
  let timer = null;
  const menu = () => { held = true; const r = btn.getBoundingClientRect(); api.send('ui:navHistory', dir, r.left, r.bottom + 4); };
  btn.addEventListener('pointerdown', (e) => { held = false; clearTimeout(timer); if (e.button === 0 && !(isMac && e.ctrlKey)) timer = setTimeout(menu, 450); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => clearTimeout(timer));
  btn.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimeout(timer); menu(); });
  btn.onclick = () => { if (!held) api.send(`nav:${dir}`); held = false; };
}
$('reload').onclick = () => api.send(activeTab()?.loading ? 'nav:stop' : 'nav:reload');
$('new').onclick = () => api.send('tab:new');
$('splitBtn').onclick = () => { const r = $('splitBtn').getBoundingClientRect(); api.send('ui:split', r.left, r.bottom + 4); };
$('swapBtn').onclick = () => api.send('ui:splitSwap');
$('unsplitBtn').onclick = () => api.send('ui:unsplit');
$('closePaneBtn').onclick = () => api.send('ui:closePane');
$('workspace').onclick = () => { const r = $('workspace').getBoundingClientRect(); api.send('ui:workspace', r.left, r.bottom + 4); };
$('downloads').onclick = () => api.send('ui:downloads', $('downloads').getBoundingClientRect().right);
api.onOpenDownloads(() => $('downloads').click());
$('shield').onclick = () => api.send('ui:shield', $('shield').getBoundingClientRect().right);
$('dupBtn').onclick = () => api.send('ui:dupSwitch');
$('watchBtn').onclick = () => api.send('ui:watch');
$('videoBtn').onclick = () => { const r = $('videoBtn').getBoundingClientRect(); api.send('ui:videos', r.left, r.bottom + 4); };
$('recBtn').onclick = () => api.send('ui:recStop');
$('macroBtn').onclick = () => api.send('ui:macroStop');
$('polesBtn').onclick = () => api.send('ui:poles', $('polesBtn').getBoundingClientRect().right);
$('shotBtn').onclick = () => { const r = $('shotBtn').getBoundingClientRect(); api.send('ui:shot', r.left, r.bottom + 4); };
$('menu').onclick = () => {
  // Buka dari tepi kanan tombol: macOS membalik menu yang tidak muat ke kanan,
  // jadi tepi kanan menu sejajar dengan tepi kanan tombol ☰.
  const r = $('menu').getBoundingClientRect();
  api.send('ui:menu', r.right, r.bottom + 4);
};

api.onState((s) => {
  // Tab berganti saat sedang mengetik (misalnya ketik "ka" lalu ⌘T): ketikan disimpan untuk tab lama,
  // kolom alamat tab baru dimulai dari isinya sendiri, dan saran lama ditutup.
  const switched = s.activeId !== state.activeId && isEditing();
  if (switched) {
    if (url.value && url.value !== (activeTab()?.url || '')) {
      draft = { value: url.value, start: url.selectionStart, end: url.selectionEnd, tabId: state.activeId, at: Date.now(), keep: true };
    }
    api.send('ui:suggestHide', false);
  }
  state = s;
  if (switched) {
    const tab = activeTab();
    if (draft?.keep && draft.tabId === state.activeId) {
      url.value = draft.value; url.setSelectionRange(draft.start, draft.end); draft = null;
    } else {
      url.value = tab && !isBlank(tab.url) && !tab.url.startsWith('data:') ? tab.url : '';
      url.select();
    }
  }
  render();
});

// ---- Belah layar: pembatas di celah antara dua halaman (toolbar menggambar di belakang halaman) ----
const divider = document.createElement('div');
divider.id = 'splitDivider';
divider.hidden = true;
divider.append(Object.assign(document.createElement('span'), { className: 'grip' }));
document.body.append(divider);
function renderSplit(g) {
  divider.hidden = !g;
  if (!g) return;
  Object.assign(divider.style, { left: `${g.left}px`, top: `${g.y}px`, width: `${g.gap}px`, height: `${g.height}px` });
  divider.dataset.focus = g.focus === 2 ? 'right' : 'left';
}
api.onSplit(renderSplit);
divider.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  divider.setPointerCapture(e.pointerId);
  divider.classList.add('dragging');
  api.send('ui:splitDragStart');
  // Selama kursor masih di atas toolbar/celah, posisi dikirim dari sini; di atas halaman, Cell membaca event mouse halaman.
  const move = (ev) => api.send('ui:splitDrag', ev.clientX);
  const up = () => {
    divider.classList.remove('dragging');
    divider.removeEventListener('pointermove', move);
    divider.removeEventListener('pointerup', up);
    api.send('ui:splitDragEnd');
  };
  divider.addEventListener('pointermove', move);
  divider.addEventListener('pointerup', up);
});
// Tampilan HP: latar di sekeliling halaman, pilihan ukuran, tombol tutup, dan pegangan di tepi halaman.
const phones = new Map(); // id tab → elemen (dipakai terus, supaya seretan tidak terputus saat ukurannya berubah)
function createPhone(id) {
  const el = Object.assign(document.createElement('div'), { className: 'phoneArea' });
  const bar = Object.assign(document.createElement('div'), { className: 'phoneBar' });
  el._size = Object.assign(document.createElement('button'), { className: 'size', title: t('Pilih perangkat') });
  el._size.append(document.createElement('span'));
  el._size.onclick = () => { const r = el._size.getBoundingClientRect(); api.send('ui:phoneMenu', id, r.left, r.bottom + 4); };
  const off = Object.assign(document.createElement('button'), { className: 'off', textContent: t('Tutup Tampilan HP') });
  off.onclick = () => api.send('ui:phoneOff', id);
  // Ukuran sendiri: ketik lebar × tinggi, lalu Enter.
  const number = (label) => Object.assign(document.createElement('input'), { type: 'text', inputMode: 'numeric', maxLength: 4, spellcheck: false, title: label, ariaLabel: label });
  el._w = number(t('Lebar layar'));
  el._h = number(t('Tinggi layar'));
  const apply = () => {
    if (el._w.value === String(el._now.width) && el._h.value === String(el._now.height)) return;
    el._now = { width: parseInt(el._w.value, 10), height: parseInt(el._h.value, 10) }; // Cell membalas dengan ukuran yang berlaku
    api.send('ui:phoneSize', id, el._now.width, el._now.height);
  };
  const reset = () => { el._w.value = el._now.width; el._h.value = el._now.height; };
  for (const input of [el._w, el._h]) {
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => { input.value = input.value.replace(/\D/g, ''); });
    input.addEventListener('blur', apply);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { apply(); input.blur(); }
      else if (e.key === 'Escape') { reset(); input.blur(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); input.value = Math.max(1, (parseInt(input.value, 10) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)); }
    });
  }
  const rotate = Object.assign(document.createElement('button'), { className: 'turn', title: t('Putar Layar') });
  rotate.append($('rotate-icon').content.cloneNode(true));
  rotate.onclick = () => api.send('ui:phoneRotate', id);
  const fields = Object.assign(document.createElement('span'), { className: 'fields' });
  fields.append(el._w, '×', el._h);
  bar.append(el._size, fields, rotate, off);
  el._grips = Object.fromEntries(['left', 'right', 'bottom', 'corner'].map((edge) => {
    const grip = Object.assign(document.createElement('div'), { className: `phoneGrip ${edge}`, title: t('Seret untuk mengubah ukuran') });
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('dragging');
      api.send('ui:phoneDragStart', id, edge, e.clientX, e.clientY);
      // Di atas halamannya sendiri, Cell membaca event mouse halaman itu (sama seperti pembatas belah layar).
      const move = (ev) => api.send('ui:phoneDrag', ev.clientX, ev.clientY);
      const up = (ev) => {
        if (ev.type === 'pointerup') move(ev);
        grip.classList.remove('dragging');
        grip.removeEventListener('pointermove', move);
        for (const ev of ['pointerup', 'pointercancel']) grip.removeEventListener(ev, up);
        api.send('ui:phoneDragEnd');
      };
      grip.addEventListener('pointermove', move);
      for (const ev of ['pointerup', 'pointercancel']) grip.addEventListener(ev, up);
    });
    return [edge, grip];
  }));
  el.append(bar, ...Object.values(el._grips));
  document.body.append(el);
  return el;
}
api.onPhones((list) => {
  for (const [id, el] of phones) if (!list.some((p) => p.id === id)) { el.remove(); phones.delete(id); }
  for (const p of list) {
    if (!phones.has(p.id)) phones.set(p.id, createPhone(p.id));
    const el = phones.get(p.id);
    const px = (node, left, top, width, height) => Object.assign(node.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    px(el, p.x, p.y, p.width, p.height);
    el.style.paddingTop = `${p.top}px`;
    el._size.firstChild.textContent = p.name || t('Ukuran Sendiri');
    // Ukurannya diingat utuh walau jendela Cell terlalu kecil untuk menampilkan semuanya.
    if (el._now?.width !== p.size.width || el._now?.height !== p.size.height || !el.contains(document.activeElement)) {
      el._now = p.size;
      el._w.value = p.size.width;
      el._h.value = p.size.height;
    }
    const cut = p.page.width < p.size.width || p.page.height < p.size.height;
    el.classList.toggle('cut', cut);
    el._w.parentNode.title = cut ? t('Jendela Cell terlalu kecil: yang tampil {w} × {h}', { w: p.page.width, h: p.page.height }) : '';
    const x = p.page.x - p.x;
    const y = p.page.y - p.y;
    const { width: w, height: h } = p.page;
    px(el._grips.left, x - 20, y, 20, h);
    px(el._grips.right, x + w, y, 20, h);
    px(el._grips.bottom, x, y + h, w, 20);
    px(el._grips.corner, x + w - 10, y + h - 10, 30, 30);
  }
});
api.onFocusAddress(() => url.focus());
// Pesan singkat di kolom alamat (misalnya "Tautan bersih tersalin"), lalu kembali menampilkan domain.
let flashTimer;
api.onFlash((text) => {
  if (isEditing()) return;
  clearTimeout(flashTimer);
  address.classList.add('flash');
  url.value = ''; // hitungan yang baru disalin tidak tertinggal di bawah pesan
  hostEl.textContent = text.startsWith('!') ? '⚠ ' + text.slice(1) : '✓ ' + text;
  flashTimer = setTimeout(() => { address.classList.remove('flash'); renderDisplay(activeTab()); }, 1600);
});
// ⌘D: buka menu markah dari posisi bintang.
api.onClickStar(() => { const star = document.querySelector('.tab.active .star'); if (star && !star.hidden) star.click(); });
// Huruf dari halaman tab baru: fokus ke kolom alamat (pulihkan ketikan sebelumnya) lalu sisipkan di posisi kursor.
api.onTypeAddress((text) => {
  if (document.activeElement !== url) url.focus();
  justFocused = false;
  url.setRangeText(text, url.selectionStart, url.selectionEnd, 'end');
  url.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: text }));
});
api.onBlurAddress(() => { if (document.activeElement === url) url.blur(); });
// ---- Kaca buram: gambar bagian atas halaman sebagai latar buram ----
const backdropClip = document.createElement('div');
backdropClip.id = 'backdropClip';
const backdrop = document.createElement('div');
backdrop.id = 'backdrop';
backdropClip.append(backdrop);
document.body.prepend(backdropClip);
api.onBackdrop((url) => {
  document.documentElement.classList.toggle('glass', !!url);
  if (url) backdrop.style.backgroundImage = `url("${url}")`;
});

window.addEventListener('resize', render);
// Kursor di toolbar: munculkan bilah markah yang sedang tersembunyi (mode "Selalu" di tab berisi halaman).
document.documentElement.addEventListener('mouseenter', () => api.send('ui:toolbarHover', true));
document.documentElement.addEventListener('mouseleave', () => api.send('ui:toolbarHover', false));
