// Screenshot area pilihan (⌥⌘S): halaman diredupkan, pengguna menyeret kotak, lalu bagian itu saja yang difoto.
// Kotaknya digambar di dunia terpisah (page-tools.js) dan sudah dilepas sebelum gambar diambil.
const { t } = require('./i18n');

const script = (hint) => `new Promise((done) => {
  window.__cellArea?.();
  const host = document.createElement('div'); const root = host.attachShadow({ mode: 'closed' });
  const s = new CSSStyleSheet(); s.replaceSync(\`
    #all{all:initial;position:fixed;inset:0;z-index:2147483647;cursor:crosshair;touch-action:none;user-select:none;overflow:hidden;background:rgba(0,0,0,.35)}
    #all.on{background:none}
    #box{position:absolute;display:none;box-sizing:border-box;border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.4),0 0 0 99999px rgba(0,0,0,.35)}
    .on #box{display:block}
    .tag{position:absolute;padding:4px 9px;border-radius:7px;background:rgba(30,30,32,.92);color:#fff;font:500 12px -apple-system,'Segoe UI',sans-serif;white-space:nowrap;pointer-events:none}
    #size{display:none}.on #size{display:block}
    #hint{left:50%;top:18px;transform:translateX(-50%);padding:9px 16px;border-radius:18px;font-size:13px}.on #hint{display:none}\`);
  root.adoptedStyleSheets = [s];
  const el = (id, cls, parent) => { const d = document.createElement('div'); d.id = id; if (cls) d.className = cls; parent.append(d); return d; };
  const all = el('all', '', root), box = el('box', '', all), size = el('size', 'tag', all), hint = el('hint', 'tag', all);
  hint.textContent = ${JSON.stringify(hint)};
  document.documentElement.append(host);
  let from = null, r = null;
  const key = (e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); finish(null); };
  const still = (e) => e.preventDefault(); // halaman tidak ikut bergulir selama memilih
  const finish = (v) => {
    window.removeEventListener('keydown', key, true); host.remove(); delete window.__cellArea;
    // Dua frame: kotaknya benar-benar sudah hilang dari layar sebelum difoto.
    requestAnimationFrame(() => requestAnimationFrame(() => done(v)));
  };
  window.__cellArea = () => finish(null);
  window.addEventListener('keydown', key, true);
  all.addEventListener('wheel', still, { passive: false });
  all.addEventListener('contextmenu', (e) => { e.preventDefault(); finish(null); });
  all.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); from = [e.clientX, e.clientY]; all.setPointerCapture(e.pointerId); });
  all.addEventListener('pointermove', (e) => {
    if (!from) return;
    const W = all.clientWidth, H = all.clientHeight;
    const x = Math.max(0, Math.min(W, e.clientX)), y = Math.max(0, Math.min(H, e.clientY));
    r = { x: Math.min(x, from[0]), y: Math.min(y, from[1]), width: Math.abs(x - from[0]), height: Math.abs(y - from[1]) };
    all.classList.add('on');
    Object.assign(box.style, { left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px' });
    size.textContent = Math.round(r.width) + ' × ' + Math.round(r.height);
    Object.assign(size.style, { left: Math.min(r.x, Math.max(0, W - 90)) + 'px', top: (r.y + r.height + 32 < H ? r.y + r.height + 6 : Math.max(4, r.y + r.height - 30)) + 'px' });
  });
  all.addEventListener('pointerup', () => {
    if (!from) return;
    from = null;
    // Hanya klik tanpa menyeret: tetap menunggu.
    if (!r || r.width < 5 || r.height < 5) { r = null; all.classList.remove('on'); return; }
    const v = visualViewport;
    finish({ x: (r.x - v.offsetLeft) * v.scale, y: (r.y - v.offsetTop) * v.scale, width: r.width * v.scale, height: r.height * v.scale });
  });
})`;

// Kotak dalam koordinat view (untuk capturePage), atau null kalau dibatalkan.
async function pick(tab, run, hint = t('Seret untuk memilih area · Esc untuk batal')) {
  const wc = tab.view.webContents;
  wc.focus(); // supaya Esc sampai ke halaman
  const r = await run(wc, script(hint));
  if (!r || wc.isDestroyed()) return null;
  const z = wc.getZoomFactor() || 1;
  const view = tab.view.getBounds();
  const x = Math.max(0, Math.round(r.x * z));
  const y = Math.max(0, Math.round(r.y * z));
  return { x, y, width: Math.max(1, Math.min(view.width - x, Math.round(r.width * z))), height: Math.max(1, Math.min(view.height - y, Math.round(r.height * z))) };
}

module.exports = { pick };
