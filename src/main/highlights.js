// Stabilo (opsional, Pengaturan → Tab & Jendela): kalimat yang ditandai, disimpan per halaman di highlights.json.
// Yang disimpan teksnya + sedikit teks di sekitarnya, lalu dicari lagi saat halaman dibuka. Tidak dipakai di tab privat.
const { EventEmitter } = require('events');
const settings = require('./settings');
const urlCleaner = require('./url-cleaner');

const COLORS = { yellow: 'Kuning', green: 'Hijau', blue: 'Biru', pink: 'Pink' };
const events = new EventEmitter(); // 'changed' (alamat)
let pages = null; // { alamat: { title, items: [{ id, text, before, after, color, at }] } }
let saveTimer = null;

const enabled = () => settings.get('highlights') === true;
const load = () => (pages ??= fromBackup(settings.read('highlights.json') || {}));

// Alamat halaman tanpa parameter pelacak dan #bagian (kecuali rute aplikasi seperti #/surat/1).
function keyOf(url) {
  let u;
  try { u = new URL(urlCleaner.clean(url) || url); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  if (!/^#[/!]/.test(u.hash)) u.hash = '';
  return u.href;
}

function changed(key) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 300);
  events.emit('changed', key);
}
function flush() { clearTimeout(saveTimer); if (pages) settings.write('highlights.json', pages); }

const itemsFor = (url) => (enabled() && load()[keyOf(url)]?.items) || [];

function add(url, title, mark, color) {
  const key = keyOf(url);
  if (!key || !mark?.text) return;
  const page = (load()[key] ||= { title: '', items: [] });
  page.title = String(title || key).slice(0, 300);
  const same = page.items.find((i) => i.text === mark.text && i.before === mark.before && i.nth === (mark.nth || 0));
  if (same) same.color = color;
  else page.items.push(cleanItem({ ...mark, color, at: Date.now() }));
  changed(key);
}

function remove(id) {
  for (const [key, page] of Object.entries(load())) {
    const i = page.items.findIndex((x) => x.id === id);
    if (i < 0) continue;
    page.items.splice(i, 1);
    if (!page.items.length) delete load()[key];
    changed(key);
    return;
  }
}

function cleanItem(i) {
  return {
    id: /^[a-z0-9]{6,16}$/.test(i.id || '') ? i.id : Math.random().toString(36).slice(2, 12).padEnd(6, '0'),
    text: String(i.text).slice(0, 5000), nth: Math.max(0, Math.floor(Number(i.nth)) || 0), before: String(i.before || '').slice(-40), after: String(i.after || '').slice(0, 40),
    color: COLORS[i.color] ? i.color : 'yellow', at: Number(i.at) || Date.now(),
  };
}
function fromBackup(data) {
  return Object.fromEntries(Object.entries(data || {})
    .filter(([key, p]) => /^https?:/.test(key) && Array.isArray(p?.items))
    .map(([key, p]) => [key, { title: String(p.title || key).slice(0, 300), items: p.items.filter((i) => typeof i?.text === 'string' && i.text).map(cleanItem) }])
    .filter(([, p]) => p.items.length));
}

const list = () => Object.entries(load())
  .map(([url, p]) => ({ url, title: p.title, items: p.items.map(({ id, text, color }) => ({ id, text: text.slice(0, 200), color })), at: Math.max(...p.items.map((i) => i.at)) }))
  .sort((a, b) => b.at - a.at).slice(0, 200);

// ---- Di dalam halaman (dunia terisolasi) ----
// CSS Custom Highlight API: hanya mewarnai, isi halaman (DOM) tidak diubah.
const CSS_TEXT = Object.entries({ yellow: '#ffe66b', green: '#a8eba0', blue: '#a6d4ff', pink: '#ffb8d4' })
  .map(([c, v]) => `::highlight(cell-${c}) { background-color: ${v}; color: #1d1d1f; }`).join('\n');

function pageScript() {
  if (window.__cellMark) return;
  const BLOCK = 'p,div,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,blockquote,pre,figcaption,section,article,header,footer,main,aside,nav,tr,ul,ol,table,body';
  let marks = []; // [{ id, range }]
  let watcher = null;

  // Seluruh teks halaman (spasi dirapatkan) beserta letak tiap hurufnya.
  function index() {
    const nodes = [], offs = [];
    let text = '', block = null;
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (n) => (n.parentElement?.closest('script,style,noscript,textarea,template') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const b = n.parentElement.closest(BLOCK);
      const s = n.nodeValue;
      let gap = b !== block;
      block = b;
      for (let i = 0; i < s.length; i++) {
        if (/\s/.test(s[i])) { gap = true; continue; }
        if (gap && text) { text += ' '; nodes.push(n); offs.push(i); }
        gap = false;
        text += s[i]; nodes.push(n); offs.push(i);
      }
      if (/\s$/.test(s)) block = null; // spasi di akhir node tetap dihitung sebagai jarak
    }
    return { text, nodes, offs };
  }

  // Teks yang sedang diblok → { text, before, after }.
  function capture() {
    const sel = getSelection();
    if (!sel.rangeCount || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0);
    const x = index();
    let a = -1, b = -1;
    for (let i = 0; i < x.text.length; i++) {
      if (x.text[i] === ' ' || !r.intersectsNode(x.nodes[i])) continue;
      if (r.comparePoint(x.nodes[i], x.offs[i]) === 0 && r.comparePoint(x.nodes[i], x.offs[i] + 1) === 0) { if (a < 0) a = i; b = i + 1; }
    }
    if (a < 0 || b - a > 5000) return null;
    sel.removeAllRanges();
    const text = x.text.slice(a, b);
    let nth = 0; // kemunculan ke berapa, kalau kalimat dan sekitarnya persis sama
    for (let i = x.text.indexOf(text); i >= 0 && i < a; i = x.text.indexOf(text, i + 1)) nth++;
    return { text, nth, before: x.text.slice(Math.max(0, a - 40), a), after: x.text.slice(b, b + 40) };
  }

  const common = (a, b, end) => { let n = 0; while (n < a.length && n < b.length && (end ? a.at(-1 - n) === b.at(-1 - n) : a[n] === b[n])) n++; return n; };
  // Teks yang sama muncul beberapa kali: pilih yang sekitarnya paling mirip.
  function find(x, item) {
    let best = null, score = -1;
    for (let i = x.text.indexOf(item.text), n = 0; i >= 0 && n < 500; i = x.text.indexOf(item.text, i + 1), n++) {
      const s = common(x.text.slice(Math.max(0, i - 40), i), item.before, true) + common(x.text.slice(i + item.text.length, i + item.text.length + 40), item.after, false);
      if (s > score || (s === score && n === item.nth)) { score = s; best = i; }
    }
    if (best === null) return null;
    const last = best + item.text.length - 1;
    const range = new Range();
    range.setStart(x.nodes[best], x.offs[best]);
    range.setEnd(x.nodes[last], x.offs[last] + 1);
    return range;
  }

  function paint(items) {
    const x = items.length ? index() : null;
    marks = [];
    const groups = {};
    for (const item of items) {
      const range = find(x, item);
      if (!range) continue;
      marks.push({ id: item.id, range });
      (groups[item.color] ||= []).push(range);
    }
    for (const c of ['yellow', 'green', 'blue', 'pink']) {
      if (groups[c]) CSS.highlights.set(`cell-${c}`, new Highlight(...groups[c])); else CSS.highlights.delete(`cell-${c}`);
    }
    return marks.length;
  }

  // Isi yang datang belakangan (aplikasi web): coba lagi selama 15 detik pertama, lalu berhenti memantau.
  function apply(items) {
    watcher?.stop();
    watcher = null;
    if (paint(items) === items.length) return;
    let timer = null;
    const mo = new MutationObserver(() => { timer ??= setTimeout(() => { timer = null; if (paint(items) === items.length) stop(); }, 500); });
    const end = setTimeout(() => stop(), 15000);
    const stop = () => { mo.disconnect(); clearTimeout(timer); clearTimeout(end); };
    watcher = { stop };
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  const at = (px, py) => marks.find((m) => [...m.range.getClientRects()].some((r) => px >= r.left && px <= r.right && py >= r.top && py <= r.bottom))?.id || null;
  window.__cellMark = { apply, capture, at };
}
const SCRIPT = `(${pageScript})()`;

module.exports = { COLORS, CSS_TEXT, SCRIPT, events, enabled, keyOf, itemsFor, add, remove, list, flush, fromBackup };
