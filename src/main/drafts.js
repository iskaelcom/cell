// Pulihkan tulisan (opsional, Pengaturan → Privasi): tulisan di kolom isian yang belum terkirim diingat, lalu ditawarkan
// lagi saat halamannya dibuka kembali. Seluruh drafts.json (termasuk alamatnya) dienkripsi dengan safeStorage: kuncinya di
// Keychain. Tidak pernah: kata sandi, kartu, OTP, tab privat. Situsnya tidak bisa membaca simpanan ini.
const { app, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const history = require('./history');
const highlights = require('./highlights');
const { siteOf } = require('./site-data');
const { t } = require('./i18n');

const FILE = 'drafts.json';
const KEEP = 7 * 24 * 3600 * 1000;
const MAX_PAGES = 50;
const MAX_FIELDS = 10;
const MIN = 20;        // lebih pendek dari ini tidak diingat
const MAX = 20000;     // huruf per kolom

const enabled = () => settings.get('drafts') === true;
let pages = null; // { alamat: { at, fields: [{ f: { tag, id, name, label, n }, text }] } }
let timer = null;

const usable = () => safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text');

// Keychain baru disentuh kalau fiturnya dinyalakan.
function load() {
  if (pages) return pages;
  pages = {};
  const saved = settings.read(FILE);
  if (saved?.data) {
    try { pages = JSON.parse(safeStorage.decryptString(Buffer.from(saved.data, 'base64'))) || {}; } catch { /* kuncinya tidak bisa dibuka */ }
  }
  for (const [key, p] of Object.entries(pages)) if (!(Date.now() - p?.at < KEEP) || !Array.isArray(p.fields)) delete pages[key];
  return pages;
}

function flush() {
  if (!timer) return;
  clearTimeout(timer);
  timer = null;
  if (!Object.keys(pages || {}).length) { drop(); return; }
  if (usable()) settings.write(FILE, { v: 1, data: safeStorage.encryptString(JSON.stringify(pages)).toString('base64') });
}
const saveSoon = () => { timer ??= setTimeout(flush, 1500); };
function drop() { try { fs.rmSync(path.join(app.getPath('userData'), FILE), { force: true }); } catch { /* abaikan */ } }

const same = (a, b) => a.tag === b.tag && a.id === b.id && a.name === b.name && a.label === b.label && a.n === b.n;
const field = (f) => ({ tag: String(f?.tag || '').slice(0, 20), id: String(f?.id || '').slice(0, 100), name: String(f?.name || '').slice(0, 100), label: String(f?.label || '').slice(0, 100), n: Number(f?.n) || 0 });

// text kosong atau pendek: kolomnya sudah dikosongkan atau terkirim, lupakan.
function set(url, { f, text } = {}) {
  const key = enabled() && highlights.keyOf(url);
  if (!key || !f || !usable()) return;
  const all = load();
  const id = field(f);
  const rest = (all[key]?.fields || []).filter((x) => !same(x.f, id));
  const s = String(text || '').slice(0, MAX);
  if (s.trim().length >= MIN) rest.push({ f: id, text: s });
  else if (rest.length === (all[key]?.fields || []).length) return;
  if (rest.length) all[key] = { at: Date.now(), fields: rest.slice(-MAX_FIELDS) }; else delete all[key];
  const keys = Object.keys(all);
  if (keys.length > MAX_PAGES) keys.sort((a, b) => all[a].at - all[b].at).slice(0, keys.length - MAX_PAGES).forEach((k) => delete all[k]);
  saveSoon();
}

function get(url) {
  const p = enabled() && load()[highlights.keyOf(url)];
  return p && Date.now() - p.at < KEEP ? p.fields : [];
}

function forget(match) {
  if (!enabled()) return;
  const all = load();
  let hit = false;
  for (const key of Object.keys(all)) if (match(key)) { delete all[key]; hit = true; }
  if (hit) { saveSoon(); flush(); }
}
const remove = (url) => { const key = highlights.keyOf(url); if (key) forget((k) => k === key); };
const removeSite = (site) => forget((k) => siteOf(k) === site);
function clear() { clearTimeout(timer); timer = null; pages = null; drop(); }

history.events.on('cleared', clear);
history.events.on('removed', (urls) => { if (!enabled()) return; const gone = new Set(urls.map(highlights.keyOf)); forget((k) => gone.has(k)); });

// ---- Di dalam halaman (dunia terisolasi, tidak terlihat oleh situs) ----
function pageScript(saved, words, MIN_LEN) {
  if (window.__cellDraft) { window.__cellDraft(saved); return; }
  const TYPES = ['text', 'search', ''];
  const SECRET = /pass(word|code|phrase)?\b|sandi|\bpin\b|\bcvv?2?\b|\bcvc\b|card.?(num|no)|kartu|\botp\b|token|secret|rahasia|\bssn\b|\bnik\b|rekening|iban|one.?time|verif/i;
  const deep = (e) => e.composedPath()[0];
  // Kolom yang boleh diingat, atau null.
  function eligible(e) {
    if (!(e instanceof Element)) return null;
    let el = e.closest('textarea, input');
    if (el) {
      if (el.tagName === 'INPUT' && !TYPES.includes((el.getAttribute('type') || '').toLowerCase())) return null;
      if (/^(cc-|one-time-code|.*password)/i.test(el.autocomplete || '')) return null;
      const cs = getComputedStyle(el);
      if (cs.webkitTextSecurity && cs.webkitTextSecurity !== 'none') return null;
    } else {
      el = e.closest('[contenteditable]:not([contenteditable="false"])');
      while (el?.parentElement?.isContentEditable) el = el.parentElement;
      if (!el) return null;
    }
    const text = [el.id, el.getAttribute('name'), el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.labels?.[0]?.textContent].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ');
    return SECRET.test(text) ? null : el;
  }
  const valueOf = (el) => (el.isContentEditable ? el.innerText : el.value) || '';
  // Nomor kartu yang ditulis di kolom biasa (lolos pemeriksaan Luhn).
  function hasCard(s) {
    for (const [m] of s.matchAll(/\d(?:[ -]?\d){12,18}/g)) {
      const d = m.replace(/\D/g, '');
      let sum = 0;
      for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
      if (sum % 10 === 0) return true;
    }
    return false;
  }
  const fields = () => [...document.querySelectorAll('textarea, input, [contenteditable]:not([contenteditable="false"])')].filter((e) => eligible(e) === e);
  const describe = (el) => {
    const alike = fields().filter((x) => x.tagName === el.tagName);
    return { tag: el.tagName, id: el.id || '', name: el.getAttribute('name') || '', label: (el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').slice(0, 100), n: Math.max(0, alike.indexOf(el)) };
  };
  // Kolom yang sama di halaman yang baru dimuat: lewat nama, id, atau keterangannya; urutannya hanya kalau tidak punya ketiganya.
  function find(f) {
    const alike = fields().filter((x) => x.tagName === f.tag);
    const by = (get, v) => { const hit = v ? alike.filter((x) => get(x) === v) : []; return hit.length > 1 ? hit.find((x) => alike.indexOf(x) === f.n) || hit[0] : hit[0]; };
    return by((x) => x.getAttribute('name'), f.name) || by((x) => x.id, f.id) || by((x) => (x.getAttribute('aria-label') || x.getAttribute('placeholder') || '').slice(0, 100), f.label)
      || (!f.name && !f.id && !f.label ? alike[f.n] : null) || null;
  }

  // ---- Mengingat ----
  const known = new Map(); // elemen → keterangan kolomnya saat terakhir ditulis
  const waiting = new Map(); // elemen → timer
  function send(el) {
    clearTimeout(waiting.get(el));
    waiting.delete(el);
    const text = valueOf(el);
    const keep = text.trim().length >= MIN_LEN && !hasCard(text);
    if (!keep && !known.has(el)) return;
    const f = keep ? describe(el) : known.get(el);
    if (keep) known.set(el, f); else known.delete(el);
    cellSend('draft', { f, text: keep ? text : '' });
  }
  addEventListener('input', (e) => {
    const el = e.isTrusted && eligible(deep(e));
    if (!el) return;
    clearTimeout(waiting.get(el));
    waiting.set(el, setTimeout(() => send(el), 700));
  }, true);
  const flushAll = () => { for (const el of [...waiting.keys()]) send(el); };
  addEventListener('pagehide', flushAll, true);
  document.addEventListener('visibilitychange', flushAll);
  // Terkirim: formulirnya dikirim lalu halaman berikutnya terbuka (diperiksa Cell), atau situsnya mengosongkan kolomnya.
  addEventListener('submit', (e) => { flushAll(); if ([...known.keys()].some((el) => e.target.contains?.(el))) cellSend('draftSent', true); }, true);
  const check = () => setTimeout(() => { for (const el of [...known.keys()]) if (el.isConnected && !valueOf(el).trim()) send(el); }, 1500);
  addEventListener('click', check, true);
  addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); }, true);

  // ---- Menawarkan ----
  let offer = null;
  let poll = null;
  const close = () => { offer?.remove(); offer = null; };
  function put(el, text) {
    el.focus();
    if (el.isContentEditable) getSelection().selectAllChildren(el); else el.select();
    if (document.execCommand('insertText', false, text) && valueOf(el).trim()) return;
    if (el.isContentEditable) return;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function show(list) {
    const hits = list.map((x) => ({ ...x, el: find(x.f) })).filter((x) => x.el && x.el.getClientRects().length && !valueOf(x.el).trim());
    if (!hits.length || offer) return !!offer;
    offer = document.createElement('div');
    const root = offer.attachShadow({ mode: 'closed' });
    const css = new CSSStyleSheet();
    css.replaceSync(`.box{position:fixed;right:20px;bottom:20px;z-index:2147483647;width:320px;box-sizing:border-box;padding:14px 16px;border-radius:14px;background:rgba(30,30,32,.96);color:#fff;font:13px/1.4 -apple-system,'Segoe UI',sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35);text-align:left}
      b{display:block;font-weight:600}p{margin:5px 0 12px;color:rgba(255,255,255,.72);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
      .row{display:flex;gap:8px}button{height:28px;padding:0 14px;border:0;border-radius:8px;background:rgba(255,255,255,.16);color:inherit;font:inherit;font-weight:500;cursor:pointer}button:hover{background:rgba(255,255,255,.26)}button.main{background:#0a84ff}button.main:hover{background:#3b9cff}button.x{margin-left:auto;padding:0 10px}`);
    root.adoptedStyleSheets = [css];
    const make = (tag, cls, text, fn) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; if (fn) e.onclick = (ev) => { if (ev.isTrusted) fn(); }; return e; };
    const box = make('div', 'box', '');
    const row = make('div', 'row', '');
    row.append(
      make('button', 'main', words.restore, () => { close(); for (const h of hits) { put(h.el, h.text); known.set(h.el, h.f); } }),
      make('button', '', words.drop, () => { close(); for (const h of hits) cellSend('draft', { f: h.f, text: '' }); }),
      make('button', 'x', words.later, close),
    );
    box.append(make('b', '', words.title), make('p', '', `“${hits[0].text.trim().replace(/\s+/g, ' ').slice(0, 140)}”${hits.length > 1 ? ` +${hits.length - 1}` : ''}`), row);
    root.append(box);
    document.documentElement.append(offer);
    return true;
  }
  // Kolomnya bisa muncul belakangan (dibuat skrip, atau setelah tombol "Balas" diklik).
  let current = [];
  function begin(list) {
    clearInterval(poll);
    close();
    current = list;
    if (!list.length || show(list)) return;
    let left = 14;
    poll = setInterval(() => { if (show(current) || !--left) clearInterval(poll); }, 700);
  }
  addEventListener('focusin', (e) => {
    const el = current.length && !offer && eligible(deep(e));
    if (el && !known.has(el) && !valueOf(el).trim() && current.some((x) => find(x.f) === el)) { show(current); current = []; }
  }, true);
  // Mulai mengetik sendiri: tawarannya tidak perlu lagi.
  addEventListener('input', (e) => { if (e.isTrusted && offer && eligible(deep(e))) { close(); current = []; } }, true);
  window.__cellDraft = begin;
  begin(saved);
}

const script = (url) => `(${pageScript})(${JSON.stringify(get(url))}, ${JSON.stringify({ title: t('Pulihkan tulisanmu?'), restore: t('Pulihkan'), drop: t('Buang'), later: t('Nanti') })}, ${MIN})`;

const draftMethods = {
  // Dipanggil setiap halaman siap, dan saat berpindah tanpa memuat ulang.
  watchDrafts(tab, run) {
    if (!enabled() || tab.internal || tab.private || tab.reader || !/^https?:/.test(tab.url || '')) return;
    run(tab.view.webContents, script(tab.url));
  },
  draftMessage(tab, what, value, url) {
    if (tab.private || !url) return;
    if (what === 'draft') set(url, value);
    else if (what === 'draftSent' && enabled()) tab.draftSent = { url, at: Date.now() };
  },
  // Halaman setelah formulir dikirim terbuka dengan baik: tulisannya sudah sampai.
  draftArrived(tab, code) {
    const s = tab.draftSent;
    tab.draftSent = null;
    if (s && code < 400 && Date.now() - s.at < 60_000) remove(s.url);
  },
};

module.exports = { draftMethods, enabled, get, set, remove, removeSite, clear, flush };
