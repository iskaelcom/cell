// Panel ⚙︎ di kanan bawah tab baru: atur isi tab baru langsung dari sini
// (tersimpan sama dengan Pengaturan → Umum, dan ikut berubah di sana).
(() => {
  const api = window.nt;
  const t = window.i18n.t;
  const gear = document.getElementById('ntGear');
  const panel = document.getElementById('ntPanel');
  let cfg = null;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const ICONS = {
    clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>',
    sites: '<rect x="2.8" y="2.8" width="4.2" height="4.2" rx="1.2"/><rect x="9" y="2.8" width="4.2" height="4.2" rx="1.2"/><rect x="2.8" y="9" width="4.2" height="4.2" rx="1.2"/><rect x="9" y="9" width="4.2" height="4.2" rx="1.2"/>',
    moon: '<path d="M13 9.6A5.4 5.4 0 0 1 6.4 3 5.4 5.4 0 1 0 13 9.6z"/>',
    note: '<path d="M3 4.2C3 3.5 3.5 3 4.2 3h7.6c.7 0 1.2.5 1.2 1.2V9l-4 4H4.2C3.5 13 3 12.5 3 11.8z"/><path d="M13 9H9v4"/>',
    check: '<path d="m2.5 4.5 1.2 1.2 2-2.2M2.5 10.8 3.7 12l2-2.2M8.5 4.8h5M8.5 11h5"/>',
    book: '<path d="M8 4.5C6.8 3.6 5 3.2 2.8 3.3v8.8c2.2-.1 4 .3 5.2 1.2 1.2-.9 3-1.3 5.2-1.2V3.3C11 3.2 9.2 3.6 8 4.5zM8 4.5v8.8"/>',
    image: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.6"/><circle cx="5.8" cy="6.6" r="1"/><path d="m3 11.2 3-2.7 2 1.7 2.5-2.7 2.8 2.8"/>',
  };
  const icon = (name) => `<svg viewBox="0 0 16 16">${ICONS[name]}</svg>`;

  // Kelompok: judul kecil + kartu berisi baris-barisnya (yang kosong dilewati).
  function group(label, ...items) {
    const card = el('div', 'nt-group');
    card.append(...items.filter(Boolean));
    return [el('div', 'nt-label', t(label)), card];
  }

  function toggleRow(label, key, iconName) {
    const row = el('label', 'nt-row');
    const ico = el('span', 'nt-ico');
    ico.innerHTML = icon(iconName);
    const name = el('span', '', t(label));
    const sw = el('button', 'nt-switch');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(!!cfg[key]));
    sw.append(el('span'));
    sw.onclick = () => { cfg[key] = !cfg[key]; sw.setAttribute('aria-checked', String(cfg[key])); api.set(key, cfg[key]); render(); };
    // Klik di tulisannya: <label> sendiri yang meneruskan klik ke sakelar.
    row.append(ico, name, sw);
    return row;
  }

  // Kolom kota dengan daftar saran (ketik untuk mencari).
  function cityRow() {
    const wrap = el('div', 'nt-city');
    const input = el('input');
    input.value = cfg.city || '';
    input.placeholder = t('Perkiraan: {city} — ketik nama kota', { city: cfg.autoCity });
    input.spellcheck = false;
    const list = el('div', 'nt-cities');
    list.hidden = true;
    let matches = [];
    let index = 0;
    const show = () => {
      const q = input.value.trim().toLowerCase();
      matches = q ? [...cfg.cities.filter((c) => c.toLowerCase().startsWith(q)), ...cfg.cities.filter((c) => !c.toLowerCase().startsWith(q) && c.toLowerCase().includes(q))] : cfg.cities;
      index = Math.min(index, Math.max(0, matches.length - 1));
      list.replaceChildren(...(matches.length ? matches.map((c, i) => {
        const o = el('div', 'opt' + (i === index ? ' active' : '') + (c === cfg.city ? ' chosen' : ''), c);
        o.onmousedown = (e) => { e.preventDefault(); pick(c); };
        o.onmousemove = () => { if (index !== i) { index = i; show(); } };
        return o;
      }) : [el('div', 'none', t('Kota tidak ditemukan'))]));
      list.hidden = false;
      list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    };
    const pick = (city) => {
      list.hidden = true;
      input.value = city || '';
      input.blur();
      if ((city || null) !== cfg.city) { cfg.city = city || null; api.set('city', cfg.city); }
    };
    input.onfocus = () => { input.select(); index = 0; show(); };
    input.oninput = () => { index = 0; show(); };
    input.onkeydown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        index = (index + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % Math.max(1, matches.length);
        show();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (!input.value.trim()) pick(null); else if (matches[index]) pick(matches[index]);
      } else if (e.key === 'Escape') { e.stopPropagation(); input.value = cfg.city || ''; list.hidden = true; input.blur(); }
    };
    input.onblur = () => {
      list.hidden = true;
      if (!input.value.trim() && cfg.city) pick(null);
      else input.value = cfg.city || '';
    };
    wrap.append(input, list);
    return wrap;
  }

  function render() {
    if (!cfg) return;
    const keepCityFocus = panel.contains(document.activeElement) && !!document.activeElement.closest('.nt-city');
    if (keepCityFocus) return; // jangan ganggu saat mengetik nama kota
    // Latar: kotak pratinjau, lalu pilihan warna/gradasi/gambar di bawahnya.
    const bg = cfg.bg;
    const previews = { color: bg.color, gradient: bg.gradients.find((g) => g.id === bg.gradient)?.css, image: bg.image && `url("${bg.image}") center / cover` };
    const tiles = el('div', 'nt-tiles');
    for (const [type, label] of window.ntBg.TYPES) {
      const b = el('button', 'nt-tile ' + type + (bg.type === type ? ' on' : ''));
      b.type = 'button';
      b.dataset.type = type;
      b.setAttribute('aria-pressed', String(bg.type === type));
      const box = el('span', 'nt-preview');
      if (previews[type]) box.style.background = previews[type];
      else if (type === 'image') box.innerHTML = icon('image');
      b.append(box, el('span', '', t(label)));
      b.onclick = () => Promise.resolve(window.ntBg.setType(type, bg, api.bg)).then(load);
      tiles.append(b);
    }
    const bgOptions = window.ntBg.options(bg, api.bg, load, 'nt-btn');

    // Jam: format dan detik dalam satu baris.
    const clockRow = el('div', 'nt-clock');
    const seg = el('div', 'nt-seg');
    for (const [v, label] of [['24', '24 jam'], ['12', '12 jam']]) {
      const b = el('button', cfg.clockFormat === v ? 'on' : '', t(label));
      b.type = 'button';
      b.onclick = () => { cfg.clockFormat = v; api.set('clockFormat', v); render(); };
      seg.append(b);
    }
    const seconds = el('button', 'nt-chip' + (cfg.seconds ? ' on' : ''), t('Detik'));
    seconds.type = 'button';
    seconds.title = t('Tampilkan detik');
    seconds.setAttribute('aria-pressed', String(cfg.seconds));
    seconds.onclick = () => { cfg.seconds = !cfg.seconds; api.set('seconds', cfg.seconds); render(); };
    clockRow.append(seg, seconds);

    const rows = [
      ...group('Latar belakang', tiles, bgOptions),
      ...group('Jam', toggleRow('Jam & tanggal', 'clock', 'clock'), cfg.clock && clockRow),
      ...group('Isi halaman',
        toggleRow('Situs favorit', 'sites', 'sites'),
        toggleRow('Jadwal sholat', 'prayer', 'moon'),
        cfg.prayer && cityRow(),
        toggleRow('Sticky note', 'notes', 'note'),
        toggleRow('Daftar tugas', 'todo', 'check'),
        toggleRow('Daftar Baca', 'reading', 'book')),
    ];
    const more = el('a', 'nt-more', t('Pengaturan lainnya…'));
    more.href = '#';
    more.onclick = (e) => { e.preventDefault(); close(); api.open('cell://settings#newtab', false); };
    const top = panel.scrollTop;
    panel.replaceChildren(...rows, more);
    panel.scrollTop = top;
  }

  const load = () => api.config().then((c) => { cfg = c; render(); });
  const open = () => { panel.hidden = false; gear.classList.add('on'); load(); };
  const close = () => { panel.hidden = true; gear.classList.remove('on'); };
  gear.onclick = (e) => { e.stopPropagation(); panel.hidden ? open() : close(); };
  document.addEventListener('mousedown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !gear.contains(e.target)) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  api.onRefresh(() => { if (!panel.hidden) load(); });
})();
