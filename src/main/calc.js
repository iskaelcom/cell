// Hitung di kolom alamat (opsional, Pengaturan → Umum). Pengurai kecil sendiri: hanya angka, + − × ÷ ^ % dan kurung.
// Angka dibaca menurut bahasa tampilan: Indonesia 1.500.000 dan 2,5; Inggris 1,500,000 dan 2.5.

function number(raw, lang) {
  const thousands = lang === 'en' ? ',' : '.';
  let dec = null; // pemisah desimal pada angka ini
  const dots = raw.split('.').length - 1;
  const commas = raw.split(',').length - 1;
  if (dots && commas) dec = raw.lastIndexOf('.') > raw.lastIndexOf(',') ? '.' : ',';
  else if (dots + commas === 1) {
    const sep = dots ? '.' : ',';
    if (!(sep === thousands && /^[1-9]\d{0,2}[.,]\d{3}$/.test(raw))) dec = sep;
  }
  const [whole, frac = '', extra] = dec ? raw.split(dec) : [raw];
  if (extra !== undefined || /[.,]/.test(frac)) return null;
  if (/[.,]/.test(whole) && !/^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(whole)) return null; // pemisah ribuan harus tiap 3 angka
  const digits = whole.replace(/[.,]/g, '');
  return digits || frac ? Number(`${digits || 0}.${frac || 0}`) : null;
}

function tokenize(text, lang) {
  const out = [];
  const re = /\s*(?:([\d.,]+)|([+\-−–*×xX/÷:^%()]))/gy;
  let at = 0;
  for (let m; at < text.length && (m = re.exec(text)); at = re.lastIndex) {
    if (m[1]) { const n = number(m[1], lang); if (n === null) return null; out.push(n); }
    else out.push({ '−': '-', '–': '-', '×': '*', x: '*', X: '*', '÷': '/', ':': '/' }[m[2]] || m[2]);
  }
  return at >= text.length ? out : null;
}

// Hasil hitungan, atau null kalau bukan hitungan yang lengkap.
function evaluate(input, lang = 'id') {
  const text = String(input).trim().replace(/\s*=$/, '');
  if (text.length > 200 || !/\d/.test(text) || !/[+\-−–*×xX/÷:^%]/.test(text)) return null;
  if (/^\d{1,4}([/-])\d{1,2}\1\d{1,4}$/.test(text)) return null; // tanggal
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(text)) return null; // jam
  if (/^\+/.test(text) || /^\(?0\d[\d\s()-]*$/.test(text) || /^\d+(-\d+){2,}$/.test(text)) return null; // nomor telepon / rekening
  const toks = tokenize(text, lang);
  if (!toks || toks.length < 2) return null;
  let i = 0;
  let depth = 0;
  const fail = () => { throw new Error('bukan hitungan'); };
  // Tiap fungsi mengembalikan { v, pct }: pct = angka persen berdiri sendiri (untuk 200.000 - 10%).
  const atom = () => {
    const t = toks[i++];
    if (typeof t === 'number') return { v: t };
    if (t !== '(' || ++depth > 50) fail();
    const r = sum();
    if (toks[i++] !== ')') fail();
    return { v: r.v };
  };
  const postfix = () => { let r = atom(); while (toks[i] === '%') { i++; r = { v: r.v / 100, pct: true }; } return r; };
  const power = () => { const a = postfix(); if (toks[i] !== '^') return a; i++; return { v: a.v ** unary().v }; };
  const unary = () => { if (toks[i] !== '-') return power(); i++; return { v: -unary().v }; };
  const product = () => { let a = unary(); while (toks[i] === '*' || toks[i] === '/') { const op = toks[i++]; const b = unary(); a = { v: op === '*' ? a.v * b.v : a.v / b.v }; } return a; };
  const sum = () => {
    let a = product();
    while (toks[i] === '+' || toks[i] === '-') { const sign = toks[i++] === '+' ? 1 : -1; const b = product(); a = { v: a.v + sign * (b.pct ? a.v * b.v : b.v) }; }
    return a;
  };
  let value;
  try { value = sum().v; } catch { return null; }
  if (i !== toks.length || !Number.isFinite(value)) return null;
  value = Number(value.toPrecision(14)) || 0; // 0,1+0,2 = 0,3
  const locale = lang === 'en' ? 'en-US' : 'id-ID';
  const show = (useGrouping) => (Math.abs(value) >= 1e15 || (value && Math.abs(value) < 1e-8)
    ? String(value).replace('.', lang === 'en' ? '.' : ',') : value.toLocaleString(locale, { maximumFractionDigits: 10, useGrouping }));
  // "24/7" atau "9-5" lebih mungkin kata pencarian: hasilnya tetap tampil, tapi bukan pilihan utama.
  return { value, text: show(true), copy: show(false), unsure: /^\d{1,2}[/-]\d{1,2}$/.test(text) };
}

module.exports = { evaluate };
