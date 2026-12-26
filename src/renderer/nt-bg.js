// Pilihan latar tab baru, dipakai panel ⚙︎ di tab baru dan Pengaturan → Tab Baru.
(() => {
  const t = window.i18n.t;
  const MAX_SIDE = 2560;

  // Kecilkan gambar (arah foto ikut diperbaiki) dan ambil warna rata-ratanya.
  async function shrink(bytes) {
    const bmp = await createImageBitmap(new Blob([bytes]));
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const draw = (w, h) => {
      const c = new OffscreenCanvas(w, h);
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff'; // bagian transparan
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0, w, h);
      return { c, ctx };
    };
    const big = draw(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
    const px = draw(16, 16).ctx.getImageData(0, 0, 16, 16).data;
    bmp.close();
    const sum = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) for (let j = 0; j < 3; j++) sum[j] += px[i + j];
    const base = '#' + sum.map((v) => Math.round(v / 256).toString(16).padStart(2, '0')).join('');
    const blob = await big.c.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
    return { bytes: new Uint8Array(await blob.arrayBuffer()), base };
  }

  // api: { set(patch), pick(), save(hasil), remove() } — masing-masing mengembalikan promise.
  async function choose(api) {
    const bytes = await api.pick();
    if (!bytes) return null;
    return api.save(await shrink(bytes).catch(() => null));
  }

  function dot(css, title, active, onclick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bg-dot' + (active ? ' active' : '');
    b.style.background = css;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.setAttribute('aria-pressed', String(active));
    b.onclick = onclick;
    return b;
  }

  function freeColor(bg, pick) {
    const active = !bg.colors.includes(bg.color);
    const wrap = document.createElement('label');
    wrap.className = 'bg-dot free' + (active ? ' active' : '');
    wrap.title = t('Warna bebas…');
    if (active) wrap.style.background = bg.color;
    const input = document.createElement('input');
    input.type = 'color';
    input.value = bg.color;
    input.setAttribute('aria-label', t('Warna bebas…'));
    input.onchange = () => pick(input.value);
    wrap.append(input);
    return wrap;
  }

  // Isi baris kedua sesuai jenis latar: bulatan warna/gradasi, atau tombol gambar. null = tidak perlu.
  function options(bg, api, done, buttonClass) {
    const box = document.createElement('div');
    box.className = 'bg-options';
    const run = (p) => Promise.resolve(p).then(done);
    if (bg.type === 'color') {
      const pick = (color) => run(api.set({ color }));
      box.append(...bg.colors.map((c) => dot(c, c, c === bg.color, () => pick(c))), freeColor(bg, pick));
    } else if (bg.type === 'gradient') {
      box.append(...bg.gradients.map((g) => dot(g.css, g.name, g.id === bg.gradient, () => run(api.set({ gradient: g.id })))));
    } else if (bg.type === 'image') {
      const button = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = buttonClass; b.textContent = t(text); b.onclick = () => run(fn()); return b; };
      box.append(button('Ganti gambar…', () => choose(api)), button('Hapus gambar', () => api.remove()));
    } else return null;
    return box;
  }

  // Ganti jenis latar; "Gambar" yang belum punya gambar langsung membuka pemilih file.
  const setType = (type, bg, api) => (type === 'image' && !bg.hasImage ? choose(api) : api.set({ type }));

  const TYPES = [['none', 'Polos'], ['color', 'Warna'], ['gradient', 'Gradasi'], ['image', 'Gambar']];
  window.ntBg = { TYPES, options, setType };
})();
