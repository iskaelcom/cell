// Panel Poles.
const $ = (id) => document.getElementById(id);
const api = window.pl;
const t = window.i18n.t;
const COLORS = ['#e5484d', '#f76b15', '#f5c344', '#46a758', '#12a594', '#0a84ff', '#5b5bd6', '#d6409f'];
const FONTS = [[null, 'Bawaan'], ['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono']];
// Nuansa: [id, nama, warna latar contoh, warna teks contoh]
const TONES = [
  [null, 'Asli', '#ffffff', '#1d1d1f'],
  ['dark', 'Gelap', '#1c1c1e', '#f2f2f7'],
  ['darkWarm', 'Gelap Hangat', '#2a241d', '#f1e6d4'],
  ['sepia', 'Sepia', '#f4ecd8', '#5b4636'],
  ['warm', 'Hangat', '#fff3dc', '#3b2f22'],
  ['dim', 'Redup', '#c9c9cc', '#2a2a2c'],
  ['gray', 'Abu-abu', '#e9e9e9', '#3a3a3a'],
  ['custom', 'Sendiri', null, null], // contohnya memakai warna pilihan
];
let state = null;
let cssTimer;

const update = (patch) => api.send('pl:update', patch);
const fit = () => requestAnimationFrame(() => api.send('pl:resize', $('panel').getBoundingClientRect().height));

function render(s) {
  state = s;
  const p = s.poles;
  $('site').textContent = s.site;
  const blocked = !s.enabled ? t('Poles sedang mati. Nyalakan di Pengaturan → Poles.') : s.private ? t('Poles tidak bisa diubah di tab privat.') : '';
  $('note').hidden = !blocked;
  $('note').textContent = blocked;
  $('body').hidden = !s.enabled;
  for (const el of $('body').querySelectorAll('button, textarea')) el.disabled = !!s.private;
  $('tones').replaceChildren(...TONES.map(([id, label, bg, fg]) => {
    const b = document.createElement('button');
    b.className = 'tone' + ((p.tone || null) === id ? ' on' : '');
    b.onclick = () => update({ tone: id });
    const sample = document.createElement('span');
    sample.className = 'sample';
    if (id === 'custom') {
      // Belum dipilih: roda warna; sudah dipilih: warna pilihan.
      if (p.tone === 'custom') { sample.style.background = p.customBg; sample.style.color = p.customFg; }
      else { sample.classList.add('wheel'); }
    } else {
      sample.style.background = bg;
      sample.style.color = fg;
    }
    sample.textContent = 'Aa';
    const name = document.createElement('span');
    name.className = 'tname';
    name.textContent = t(label);
    b.append(sample, name);
    return b;
  }));
  // Nuansa sendiri: dua tombol color wheel (latar & teks)
  $('customTone').hidden = p.tone !== 'custom';
  if (document.activeElement !== $('customBg')) $('customBg').value = p.customBg;
  if (document.activeElement !== $('customFg')) $('customFg').value = p.customFg;
  $('swatches').replaceChildren(
    Object.assign(document.createElement('button'), { className: 'sw none' + (!p.link ? ' on' : ''), textContent: '∅', title: t('Bawaan situs'), onclick: () => update({ link: null }) }),
    ...COLORS.map((c) => { const b = document.createElement('button'); b.className = 'sw' + (p.link === c ? ' on' : ''); b.style.background = c; b.onclick = () => update({ link: c }); return b; }),
  );
  $('fonts').replaceChildren(...FONTS.map(([id, label]) => {
    const b = document.createElement('button');
    b.textContent = t(label);
    if (id) b.dataset.f = id;
    b.className = (p.font || null) === id ? 'on' : '';
    b.onclick = () => update({ font: id });
    return b;
  }));
  $('hidden').replaceChildren(...p.hide.map((sel) => {
    const chip = document.createElement('div'); chip.className = 'chip';
    const code = document.createElement('code'); code.textContent = sel; code.title = sel;
    const x = document.createElement('button'); x.title = t('Tampilkan lagi');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 16 16');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'm4 4 8 8M12 4l-8 8'); svg.append(path); x.append(svg);
    x.onclick = () => update({ removeHide: sel });
    chip.append(code, x);
    return chip;
  }));
  if (document.activeElement !== $('css')) $('css').value = p.css || '';
  if (p.css) $('cssBox').open = true;
  fit();
}

$('pick').onclick = () => api.send('pl:pick');
// Color wheel: perbarui langsung saat warna digeser (dibatasi supaya halaman tidak terus dimuat ulang gayanya).
let colorTimer;
for (const id of ['customBg', 'customFg']) {
  $(id).addEventListener('input', () => {
    clearTimeout(colorTimer);
    colorTimer = setTimeout(() => update({ tone: 'custom', [id]: $(id).value }), 120);
  });
}
$('css').addEventListener('input', () => { clearTimeout(cssTimer); cssTimer = setTimeout(() => update({ css: $('css').value }), 400); });
$('cssBox').addEventListener('toggle', fit);
$('reset').onclick = () => { if (confirm(t('Kembalikan tampilan asli {site}?', { site: state.site }))) api.send('pl:reset'); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.activeElement !== $('css')) api.send('pl:close'); });
api.onState(render);
