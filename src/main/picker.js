// Pemilih elemen ala uBlock: sorot elemen di halaman, klik untuk memilih, lalu blokir.
// Skrip dijalankan di "isolated world", jadi tidak bisa diganggu atau dibaca skrip situs.
const PICKER_SOURCE = String.raw`window.__cellPick = undefined; (() => new Promise((resolve) => {
  if (document.getElementById('__cell_picker')) return resolve(null);
  const host = document.createElement('div');
  host.id = '__cell_picker';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = '<style>' +
    '.hl{position:fixed;pointer-events:none;z-index:2147483646;background:rgba(10,132,255,.18);outline:2px solid #0a84ff;border-radius:2px;display:none}' +
    '.bar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;width:min(680px,92vw);display:flex;gap:8px;align-items:center;' +
    'padding:10px;border-radius:12px;background:#1c1c1e;color:#eee;font:13px -apple-system,BlinkMacSystemFont,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.4)}' +
    '.hint{color:#98989d;font-size:11px;white-space:nowrap}' +
    'input{flex:1;min-width:0;font:12px ui-monospace,Menlo,monospace;background:#2c2c2e;color:#eee;border:1px solid #3a3a3c;border-radius:7px;padding:7px 9px;outline:none}' +
    'input.bad{border-color:#ff453a}' +
    'button{font:inherit;border:0;border-radius:7px;padding:7px 12px;background:#3a3a3c;color:#eee;cursor:default}' +
    'button.primary{background:#0a84ff;color:#fff}button:disabled{opacity:.4}' +
    '</style><div class="hl"></div><div class="bar"><span class="hint">' + T.hint + '</span>' +
    '<input spellcheck="false" placeholder="' + T.placeholder + '"><button class="cancel">' + T.cancel + '</button><button class="primary ok" disabled>' + T.block + '</button></div>';
  document.documentElement.appendChild(host);

  const hl = shadow.querySelector('.hl');
  const input = shadow.querySelector('input');
  const ok = shadow.querySelector('.ok');
  let hovered = null;
  let chosen = null;
  const trail = [];

  const esc = (s) => CSS.escape(s);
  const noisy = (s) => /\d{3,}|[:[\]]|^(active|hover|focus|show|open|visible|selected)$/i.test(s);
  function part(el) {
    if (el.id && !noisy(el.id)) return '#' + esc(el.id);
    let s = el.tagName.toLowerCase();
    const cls = [...el.classList].filter((c) => !noisy(c)).slice(0, 3);
    if (cls.length) s += '.' + cls.map(esc).join('.');
    return s;
  }
  function selectorFor(el) {
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && e !== document.documentElement && e !== document.body; e = e.parentElement) {
      const p = part(e);
      parts.unshift(p);
      const sel = parts.join(' > ');
      try { if (document.querySelectorAll(sel).length === 1) return sel; } catch {}
      if (p.startsWith('#')) break;
    }
    return parts.join(' > ');
  }
  function show(el) {
    if (!el) { hl.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    Object.assign(hl.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  }
  function choose(el) {
    chosen = el;
    input.value = selectorFor(el);
    validate();
    show(el);
  }
  function validate() {
    let n = 0;
    try { n = input.value.trim() ? document.querySelectorAll(input.value.trim()).length : 0; } catch { n = 0; }
    input.classList.toggle('bad', !!input.value.trim() && n === 0);
    ok.disabled = n === 0;
    ok.textContent = n > 1 ? T.blockN.replace('{n}', n) : T.block;
  }
  const ours = (e) => e.composedPath().includes(host);

  function onMove(e) {
    if (ours(e) || chosen) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== host) { hovered = el; show(el); }
  }
  function onClick(e) {
    if (ours(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    trail.length = 0;
    choose(document.elementFromPoint(e.clientX, e.clientY) || hovered);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); finish(null); return; }
    if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); e.stopPropagation(); finish(input.value.trim()); return; }
    if (!chosen || (ours(e) && e.target === input && !['ArrowUp', 'ArrowDown'].includes(e.key))) return;
    if (e.key === 'ArrowUp' && chosen.parentElement && chosen.parentElement !== document.documentElement) {
      e.preventDefault(); trail.push(chosen); choose(chosen.parentElement);
    } else if (e.key === 'ArrowDown' && trail.length) {
      e.preventDefault(); choose(trail.pop());
    }
  }
  function finish(result) {
    removeEventListener('mousemove', onMove, true);
    ['mousedown', 'mouseup', 'click', 'auxclick'].forEach((t) => removeEventListener(t, onClick, true));
    removeEventListener('keydown', onKey, true);
    host.remove();
    resolve(result);
  }

  addEventListener('mousemove', onMove, true);
  ['mousedown', 'mouseup', 'click', 'auxclick'].forEach((t) => addEventListener(t, onClick, true));
  addEventListener('keydown', onKey, true);
  input.addEventListener('input', () => { chosen = chosen || hovered; validate(); });
  shadow.querySelector('.cancel').addEventListener('click', () => finish(null));
  ok.addEventListener('click', () => finish(input.value.trim()));
}))().then((r) => { window.__cellPick = r === null ? '' : r; }); 'started'`;

const { t } = require('./i18n');

// Jalankan pemilih di halaman. Hasilnya selector CSS, atau null kalau dibatalkan.
// action: label tombol (bawaan "Blokir"; Poles memakai "Sembunyikan").
async function pickElement(webContents, { action = 'Blokir' } = {}) {
  webContents.focus();
  // executeJavaScriptInIsolatedWorld tidak menunggu Promise, jadi hasilnya ditanyakan berkala.
  const run = (code) => webContents.executeJavaScriptInIsolatedWorld(1001, [{ code }], true);
  try {
    const T = {
      hint: action === 'Blokir' ? t('Klik elemen · ↑ ↓ perluas/persempit · Enter blokir · Esc batal') : t('Klik elemen · ↑ ↓ perluas/persempit · Enter {action} · Esc batal', { action: t(action).toLowerCase() }),
      placeholder: t('Arahkan kursor ke elemen, lalu klik'),
      cancel: t('Batal'),
      block: t(action),
      blockN: t(`${action} ({n})`),
    };
    await run(`const T = ${JSON.stringify(T)};\n` + PICKER_SOURCE);
    for (;;) {
      await new Promise((r) => setTimeout(r, 200));
      if (webContents.isDestroyed()) return null;
      // null = masih memilih; string = selesai ('' berarti dibatalkan atau halaman sudah berganti).
      const result = await run("window.__cellPick !== undefined ? window.__cellPick : (document.getElementById('__cell_picker') ? null : '')");
      if (typeof result === 'string') return result || null;
    }
  } catch (e) {
    console.error('[picker]', e.message);
    return null;
  }
}

module.exports = { pickElement };
