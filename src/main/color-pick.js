// Ambil warna dari halaman: halaman dibekukan jadi gambar, kaca pembesar mengikuti kursor, klik mengambil warnanya.
const { t } = require('./i18n');

const script = (png) => `new Promise(async (done) => {
  window.__cellColor?.();
  const bytes = Uint8Array.from(atob('${png}'), (c) => c.charCodeAt(0));
  const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  const host = document.createElement('div'); const root = host.attachShadow({ mode: 'closed' });
  const s = new CSSStyleSheet(); s.replaceSync(\`
    #all{all:initial;position:fixed;inset:0;z-index:2147483647;cursor:crosshair;touch-action:none;user-select:none;overflow:hidden}
    #page{position:absolute}
    #lens{position:absolute;display:none;width:132px;height:132px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 8px 24px rgba(0,0,0,.35);image-rendering:pixelated;box-sizing:border-box;pointer-events:none}
    .tag{position:absolute;padding:5px 10px;border-radius:8px;background:rgba(30,30,32,.94);color:#fff;font:500 13px ui-monospace,Menlo,Consolas,monospace;white-space:nowrap;pointer-events:none;display:flex;align-items:center;gap:7px}
    #dot{width:12px;height:12px;border-radius:50%;box-shadow:0 0 0 1px rgba(255,255,255,.6)}
    #code{display:none}
    #hint{left:50%;top:18px;transform:translateX(-50%);padding:9px 16px;border-radius:18px;font-family:-apple-system,'Segoe UI',sans-serif}\`);
  root.adoptedStyleSheets = [s];
  const el = (tag, id, cls, parent) => { const d = document.createElement(tag); if (id) d.id = id; if (cls) d.className = cls; parent.append(d); return d; };
  const all = el('div', 'all', '', root), page = el('canvas', 'page', '', all), lens = el('canvas', 'lens', '', all), code = el('div', 'code', 'tag', all), hint = el('div', 'hint', 'tag', all);
  const dot = el('span', 'dot', '', code), label = el('span', '', '', code);
  hint.textContent = ${JSON.stringify(t('Klik untuk mengambil warna · Esc untuk batal'))};
  // Gambarnya menutupi bagian yang sedang terlihat (juga saat halaman diperbesar dengan cubitan).
  const v = visualViewport, W = v.scale === 1 ? innerWidth : v.width, H = v.scale === 1 ? innerHeight : v.height;
  page.width = img.width; page.height = img.height;
  Object.assign(page.style, { left: v.offsetLeft + 'px', top: v.offsetTop + 'px', width: W + 'px', height: H + 'px' });
  const c = page.getContext('2d', { willReadFrequently: true });
  c.drawImage(img, 0, 0);
  const N = 11; lens.width = lens.height = N * 12;
  const l = lens.getContext('2d'); l.imageSmoothingEnabled = false;
  document.documentElement.append(host);
  const at = (e) => [Math.max(0, Math.min(img.width - 1, Math.floor((e.clientX - v.offsetLeft) / W * img.width))), Math.max(0, Math.min(img.height - 1, Math.floor((e.clientY - v.offsetTop) / H * img.height)))];
  const hex = (x, y) => '#' + [...c.getImageData(x, y, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('');
  const finish = (value) => { window.removeEventListener('keydown', key, true); host.remove(); delete window.__cellColor; done(value); };
  const key = (e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); finish(null); };
  window.__cellColor = () => finish(null);
  window.addEventListener('keydown', key, true);
  all.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  all.addEventListener('contextmenu', (e) => { e.preventDefault(); finish(null); });
  all.addEventListener('pointermove', (e) => {
    const [x, y] = at(e), half = (N - 1) / 2;
    hint.style.display = 'none'; lens.style.display = 'block'; code.style.display = 'flex';
    l.fillStyle = '#888'; l.fillRect(0, 0, lens.width, lens.height);
    l.drawImage(page, x - half, y - half, N, N, 0, 0, N * 12, N * 12);
    l.lineWidth = 2; l.strokeStyle = '#000'; l.strokeRect(half * 12 - 1, half * 12 - 1, 14, 14);
    l.lineWidth = 1.5; l.strokeStyle = '#fff'; l.strokeRect(half * 12 + 1, half * 12 + 1, 10, 10);
    // Di samping kursor, pindah sisi kalau mentok tepi.
    const right = e.clientX + 170 < all.clientWidth, below = e.clientY + 190 < all.clientHeight;
    const left = right ? e.clientX + 18 : e.clientX - 150, top = below ? e.clientY + 18 : e.clientY - 185;
    Object.assign(lens.style, { left: left + 'px', top: top + 'px' });
    Object.assign(code.style, { left: left + 16 + 'px', top: top + 138 + 'px' });
    label.textContent = dot.style.background = hex(x, y);
  });
  all.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); finish(hex(...at(e))); });
})`;

// Kode warna '#rrggbb', atau null kalau dibatalkan.
async function pick(tab, run) {
  const wc = tab.view.webContents;
  const image = await wc.capturePage();
  if (wc.isDestroyed() || image.isEmpty()) return null;
  wc.focus(); // supaya Esc sampai ke halaman
  return run(wc, script(image.toPNG().toString('base64')));
}

module.exports = { pick };
