// Salin tautan ke teks yang diblok: alamat#:~:text=… (Text Fragments). Browser penerima menggulir ke teks itu
// dan menandainya. Teks panjang ditulis sebagai "awal,akhir"; teks yang muncul berkali-kali diberi kata di sekitarnya.
const urlCleaner = require('./url-cleaner');

// Dijalankan di halaman: bagian-bagian fragmen, atau null.
const SCRIPT = `(() => {
  const sel = getSelection();
  if (!sel.rangeCount || !String(sel).trim()) return null;
  const flat = (s) => s.replace(/\\s+/g, ' ').trim();
  const letter = /[\\p{L}\\p{N}_]/u;
  const range = sel.getRangeAt(0).cloneRange();
  // Kata yang terpotong dilengkapi: browser hanya mencocokkan kata utuh.
  const a = range.startContainer, b = range.endContainer;
  if (a.nodeType === 3) { let i = range.startOffset; if (letter.test(a.data[i] || '')) while (i > 0 && letter.test(a.data[i - 1])) i--; range.setStart(a, i); }
  if (b.nodeType === 3) { let i = range.endOffset; if (i > 0 && letter.test(b.data[i - 1])) while (i < b.length && letter.test(b.data[i])) i++; range.setEnd(b, i); }
  const mine = [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset];
  sel.removeAllRanges(); sel.addRange(range);
  const text = String(sel); // seperti yang terlihat: baris baru di antara paragraf
  sel.setBaseAndExtent(...mine);
  const lines = text.split(/[\\n\\t]+/).map(flat).filter(Boolean);
  if (!lines.length) return null;
  const first = lines[0].split(' '), last = lines[lines.length - 1].split(' ');
  const long = lines.length > 1 || lines[0].length > 120;
  const start = long ? first.slice(0, lines.length > 1 ? 6 : Math.min(6, Math.floor(first.length / 2))).join(' ') : lines[0];
  const end = long ? last.slice(-6).join(' ') : '';
  if (long && !start) return { start: lines[0] };
  const page = flat(document.body.innerText).toLowerCase();
  const count = (s) => page.split(s.toLowerCase()).length - 1;
  const out = { start, end };
  if (count(start) > 1) {
    const block = (n) => { let e = n.nodeType === 1 ? n : n.parentElement; while (e.parentElement && /^(inline|contents)/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
    const near = (before) => {
      const r = document.createRange();
      if (before) { r.selectNodeContents(block(range.startContainer)); r.setEnd(range.startContainer, range.startOffset); }
      else { r.selectNodeContents(block(range.endContainer)); r.setStart(range.endContainer, range.endOffset); }
      return flat(r.toString()).split(' ').filter(Boolean);
    };
    const pre = near(true), post = near(false);
    for (const n of [3, 6, 12]) {
      out.prefix = pre.slice(-n).join(' ');
      if (!long) out.suffix = post.slice(0, n).join(' ');
      if (count([out.prefix, start, out.suffix].filter(Boolean).join(' ')) <= 1) break;
    }
  }
  return out;
})()`;

// Tanda "-" dan "," punya arti di dalam fragmen, jadi ikut dikodekan.
const enc = (s) => encodeURIComponent(s).replace(/-/g, '%2D');

function build(pageUrl, { prefix, start, end, suffix }) {
  const base = (urlCleaner.clean(pageUrl) || pageUrl).replace(/:~:.*$/, '');
  const text = [prefix && enc(prefix) + '-', enc(start), end && enc(end), suffix && '-' + enc(suffix)].filter(Boolean).join(',');
  return `${base}${base.includes('#') ? '' : '#'}:~:text=${text}`;
}

module.exports = { SCRIPT, build };
