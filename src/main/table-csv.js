// Simpan tabel di halaman ke CSV.
const { app } = require('electron');

// Tabel di titik (x, y) halaman diingat di dunia terpisah; hasilnya true kalau ada tabel berisi data.
const find = (x, y) => `(() => {
  const size = (t) => { const r = t.matches('table') ? [...t.rows] : [...t.querySelectorAll('[role=row]')]; return [r.length, Math.max(0, ...r.slice(0, 50).map((q) => q.matches('tr') ? q.cells.length : q.querySelectorAll('[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]').length))]; };
  window.__cellTable = null;
  for (let e = document.elementFromPoint(${x}, ${y})?.closest('table,[role=table],[role=grid]'); e; e = e.parentElement?.closest('table,[role=table],[role=grid]')) {
    const [rows, cols] = size(e);
    if (rows > 1 && cols > 1) { window.__cellTable = e; return true; }
  }
  return false;
})()`;

// Isi tabel yang diingat: baris berisi teks. Sel gabungan ditulis sekali, sisanya kosong.
const EXTRACT = `(() => {
  const t = window.__cellTable;
  if (!t?.isConnected) return null;
  const rows = t.matches('table') ? [...t.rows] : [...t.querySelectorAll('[role=row]')];
  const cells = (r) => (r.matches('tr') ? [...r.cells] : [...r.querySelectorAll('[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]')]);
  const grid = [];
  rows.forEach((r, y) => {
    const line = (grid[y] ??= []);
    let x = 0;
    for (const c of cells(r)) {
      while (line[x] !== undefined) x++;
      const w = Math.min(c.colSpan || 1, 200), h = Math.min(c.rowSpan || 1, rows.length - y);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) (grid[y + j] ??= [])[x + i] = '';
      line[x] = c.innerText.replace(/\\s+/g, ' ').trim();
      x += w;
    }
  });
  // Baris yang disembunyikan halaman (misalnya hasil saringan) dan baris kosong tidak ikut.
  const shown = grid.filter((g, y) => rows[y].getClientRects().length && g.some((v) => v));
  const width = Math.max(0, ...shown.map((g) => g.length));
  return { rows: shown.map((g) => Array.from({ length: width }, (_, i) => g[i] ?? '')), name: t.caption?.innerText.trim() || document.title };
})()`;

// Excel memakai titik koma di wilayah yang memakai koma untuk desimal (termasuk Indonesia).
function separator(locale = app.getSystemLocale()) {
  try {
    const { region, language } = new Intl.Locale(locale);
    const lang = region ? new Intl.Locale('und', { region }).maximize().language : language;
    return new Intl.NumberFormat(region ? `${lang}-${region}` : lang).format(1.5).includes(',') ? ';' : ',';
  } catch { return ','; }
}

// Isi dari situs yang diawali = @ + - bisa dijalankan Excel sebagai rumus: diberi tanda petik supaya tetap teks.
const safe = (v) => (/^[=@]/.test(v) || (/^[+-]/.test(v) && !/^[+-]?[\d.,\s%]+$/.test(v) && v.length > 1) ? `'${v}` : v);

function toCsv(rows, sep = separator()) {
  const cell = (v) => { const s = safe(v); return s.includes(sep) || /["\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + rows.map((r) => r.map(cell).join(sep)).join('\r\n') + '\r\n'; // BOM: huruf khusus terbaca benar di Excel
}

module.exports = { find, EXTRACT, separator, safe, toCsv };
