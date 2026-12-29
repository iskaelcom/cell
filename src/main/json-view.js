// Tampilan JSON rapi: halaman yang isinya JSON ditampilkan sebagai pohon yang bisa dilipat. Isi tidak dikirim ke mana pun.
const settings = require('./settings');
const { t } = require('./i18n');

const enabled = () => settings.get('jsonView') !== false;
const MAX = 8 * 1024 * 1024; // lebih besar dari ini: biarkan teks biasa

const code = (words) => `((T) => {
  if (!/[/+]json$/i.test(document.contentType) || window.__cellJson) return false;
  const pre = document.querySelector('pre');
  const text = pre?.textContent || '';
  if (!text || text.length > ${MAX}) return false;
  class Raw { constructor(s) { this.s = s; } } // angka yang terlalu besar untuk JavaScript: tampilkan persis seperti aslinya
  let data;
  try { data = JSON.parse(text, (k, v, c) => (typeof v === 'number' && c?.source && !Number.isSafeInteger(v) && /^-?\\d+$/.test(c.source) ? new Raw(c.source) : v)); } catch { return false; }
  window.__cellJson = true;
  const CHUNK = 200;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  const group = (v) => v !== null && typeof v === 'object' && !(v instanceof Raw);
  const value = (v) => {
    if (v instanceof Raw) return el('span', 'num', v.s);
    if (typeof v === 'string') {
      if (/^https?:\\/\\/\\S+$/.test(v)) { const a = el('a', 'str', JSON.stringify(v)); a.href = v; a.target = '_blank'; a.rel = 'noreferrer'; return a; }
      return el('span', 'str', JSON.stringify(v));
    }
    return el('span', v === null ? 'nil' : typeof v === 'number' ? 'num' : 'bool', String(v));
  };
  const setters = new Set();
  function row(key, v, depth) {
    const box = el('div', 'item');
    const line = el('div', 'line');
    box.append(line);
    const isGroup = group(v);
    const size = isGroup ? Object.keys(v).length : 0;
    const arrow = el('button', 'arrow'); arrow.textContent = '▸';
    if (!size) arrow.style.visibility = 'hidden';
    line.append(arrow);
    if (key !== null) line.append(el('span', typeof key === 'number' ? 'idx' : 'key', typeof key === 'number' ? String(key) : JSON.stringify(key)), el('span', 'p', ': '));
    if (!isGroup) { line.append(value(v)); return box; }
    const [a, b] = Array.isArray(v) ? '[]' : '{}';
    line.append(el('span', 'p', size ? a : a + b));
    if (!size) return box;
    const hint = el('span', 'hint', ' ' + size + ' ' + b);
    line.append(hint);
    const kids = el('div', 'kids'); kids.hidden = true;
    const end = el('div', 'line end', b); end.hidden = true;
    box.append(kids, end);
    let made = false;
    const entries = Array.isArray(v) ? v.map((x, i) => [i, x]) : Object.entries(v);
    const fill = (from, all) => {
      for (const [k, x] of entries.slice(from, from + CHUNK)) kids.append(row(k, x, depth + 1));
      const rest = entries.length - from - CHUNK;
      if (rest > 0) { const m = el('button', 'more', T.more.replace('{n}', rest)); m.onclick = () => { m.remove(); fill(from + CHUNK); }; kids.append(m); }
    };
    const set = (open) => {
      if (open && !made) { made = true; fill(0); }
      kids.hidden = end.hidden = !open; hint.hidden = open; arrow.classList.toggle('open', open); arrow.setAttribute('aria-expanded', open);
    };
    setters.add(set);
    line.onclick = (e) => { if (!e.target.closest('a') && !String(getSelection())) set(kids.hidden); };
    if (depth < 1 || (depth < 2 && size <= 20)) set(true);
    return box;
  }
  const host = el('div');
  const root = host.attachShadow({ mode: 'open' });
  const css = new CSSStyleSheet();
  css.replaceSync(\`:host{all:initial;color-scheme:light dark;display:block;font:13px/1.65 ui-monospace,Menlo,Consolas,monospace;color:light-dark(#1d1d1f,#e6e6ea)}
    .bar{position:sticky;top:0;display:flex;gap:6px;padding:9px 14px;background:light-dark(#f5f5f7ee,#2c2c2eee);border-bottom:1px solid light-dark(#0002,#fff2);font-family:-apple-system,"Segoe UI",sans-serif}
    .bar button{padding:4px 11px;border:1px solid light-dark(#0002,#fff3);border-radius:7px;background:light-dark(#fff,#3a3a3c);color:inherit;font:inherit;font-size:12px}
    .tree,.raw{padding:12px 14px 60px}.raw{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;font:inherit}[hidden]{display:none!important}
    .kids{margin-left:9px;padding-left:15px;border-left:1px solid light-dark(#0002,#fff2)}.line{overflow-wrap:anywhere;border-radius:4px;padding-left:18px;text-indent:-18px}.line>*{text-indent:0}.line.end{text-indent:0;color:light-dark(#777,#999)}.line:hover{background:light-dark(#0000000a,#ffffff0d)}
    .arrow{width:18px;padding:0;border:0;background:none;color:light-dark(#666,#aaa);font:inherit;font-size:12px;transition:transform .1s}.arrow.open{transform:rotate(90deg)}
    .key{color:light-dark(#8a2be2,#c9a4ff)}.idx,.p,.hint{color:light-dark(#777,#999)}.str{color:light-dark(#0a7a3f,#7fd6a0)}.num{color:light-dark(#0a5fd0,#7db7ff)}.bool,.nil{color:light-dark(#c2410c,#ffab70)}
    .more{margin:3px 0 3px 18px;border:0;background:none;color:light-dark(#0a6fe0,#5aa9ff);font:inherit;text-decoration:underline}\`);
  root.adoptedStyleSheets = [css];
  const bar = el('div', 'bar');
  const tree = el('div', 'tree'); tree.append(row(null, data, 0));
  const raw = el('pre', 'raw', text); raw.hidden = true;
  const button = (label, fn) => { const b = el('button', '', label); b.onclick = () => fn(b); bar.append(b); return b; };
  button(T.raw, (b) => { raw.hidden = !raw.hidden; tree.hidden = !raw.hidden; b.textContent = raw.hidden ? T.raw : T.neat; });
  // Buka satu tingkat demi satu supaya JSON besar tidak membuat halaman macet.
  button(T.open, () => { for (let i = 0; i < 12 && setters.size < 5000; i++) { const n = setters.size; for (const s of [...setters]) s(true); if (setters.size === n) break; } });
  button(T.close, () => { for (const s of setters) s(false); });
  button(T.copy, async (b) => {
    const area = el('textarea'); area.value = text; root.append(area); area.select(); document.execCommand('copy'); area.remove();
    b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1200);
  });
  root.append(bar, tree, raw);
  for (const c of [...document.body.children]) c.style.display = 'none';
  document.body.style.margin = '0';
  document.body.append(host);
  return true;
})(${JSON.stringify(words)})`;

function show(run, wc) {
  if (!enabled()) return;
  run(wc, code({ raw: t('Mentah'), neat: t('Rapi'), open: t('Buka semua'), close: t('Lipat semua'), copy: t('Salin'), copied: t('Tersalin'), more: t('Tampilkan {n} lagi') }));
}

module.exports = { show, enabled };
