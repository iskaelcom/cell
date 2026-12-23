// Panel ⚙︎ di kanan bawah tab baru: atur isi tab baru langsung dari sini
// (tersimpan sama dengan Pengaturan → Umum, dan ikut berubah di sana).
(() => {
  const api = window.nt;
  const t = window.i18n.t;
  const gear = document.getElementById('ntGear');
  const panel = document.getElementById('ntPanel');
  let cfg = null;

  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  function toggleRow(label, key) {
    const row = el('label', 'nt-row');
    const name = el('span', '', t(label));
    const sw = el('button', 'nt-switch');
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(!!cfg[key]));
    sw.append(el('span'));
    sw.onclick = () => { cfg[key] = !cfg[key]; sw.setAttribute('aria-checked', String(cfg[key])); api.set(key, cfg[key]); render(); };
    row.onclick = (e) => { if (e.target !== sw && !sw.contains(e.target)) sw.click(); };
    row.append(name, sw);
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
    const keepCityFocus = panel.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
    if (keepCityFocus) return; // jangan ganggu saat mengetik nama kota
    const title = el('div', 'nt-title', t('Tab baru'));
    const seg = el('div', 'nt-seg');
    for (const [v, label] of [['24', '24 jam'], ['12', '12 jam']]) {
      const b = el('button', cfg.clockFormat === v ? 'on' : '', t(label));
      b.type = 'button';
      b.onclick = () => { cfg.clockFormat = v; api.set('clockFormat', v); render(); };
      seg.append(b);
    }
    const seconds = toggleRow('Tampilkan detik', 'seconds');
    seconds.classList.add('sub');
    const rows = [
      toggleRow('Jam & tanggal', 'clock'),
      ...(cfg.clock ? [seg, seconds] : []),
      toggleRow('Situs favorit', 'sites'),
      toggleRow('Jadwal sholat', 'prayer'),
      ...(cfg.prayer ? [cityRow()] : []),
      toggleRow('Sticky note', 'notes'),
      toggleRow('Daftar tugas', 'todo'),
      toggleRow('Daftar Baca', 'reading'),
    ];
    const more = el('a', 'nt-more', t('Pengaturan lainnya…'));
    more.href = '#';
    more.onclick = (e) => { e.preventDefault(); close(); api.open('cell://settings#general', false); };
    panel.replaceChildren(title, ...rows, more);
  }

  const load = () => api.config().then((c) => { cfg = c; render(); });
  const open = () => { panel.hidden = false; gear.classList.add('on'); load(); };
  const close = () => { panel.hidden = true; gear.classList.remove('on'); };
  gear.onclick = (e) => { e.stopPropagation(); panel.hidden ? open() : close(); };
  document.addEventListener('mousedown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !gear.contains(e.target)) close(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  api.onRefresh(() => { if (!panel.hidden) load(); });
})();
