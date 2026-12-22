// Menerapkan warna tema ke popup & halaman Cell: aksen memakai warna tema,
// latar/kartu/sidebar diberi semburat tipis. Mode terang/gelap tetap dihormati.
(() => {
  const theme = window.cellTheme;
  if (!theme) return;
  const root = document.documentElement;
  const VARS = { '--bg': 8, '--card': 4, '--side': 12 }; // persen semburat warna
  const dark = matchMedia('(prefers-color-scheme: dark)');

  function lum(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }

  function apply(color) {
    for (const v of [...Object.keys(VARS), '--accent', '--sel']) root.style.removeProperty(v);
    delete root.dataset.themed;
    if (!color) return;
    const css = getComputedStyle(root);
    for (const [v, pct] of Object.entries(VARS)) {
      const base = css.getPropertyValue(v).trim();
      if (base) root.style.setProperty(v, `color-mix(in srgb, ${color} ${dark.matches ? pct + 4 : pct}%, ${base})`);
    }
    // Warna sangat terang (misalnya kuning) digelapkan sedikit supaya teks putih di atasnya terbaca.
    const accent = lum(color) > 0.72 ? `color-mix(in srgb, ${color} 62%, black)` : color;
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--sel', accent);
    root.dataset.themed = '';
  }

  let current = theme.color;
  apply(current);
  theme.onChange((c) => { current = c; apply(c); });
  dark.addEventListener('change', () => apply(current));
})();
