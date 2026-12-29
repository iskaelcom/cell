// Alamat tautan yang sedang disorot, kecil di kiri bawah halaman seperti di Chrome dan Safari.
// Digambar di halamannya sendiri (lapisan paling atas, shadow DOM tertutup), jadi tidak perlu proses tambahan.
const { domainToUnicode } = require('url');
const settings = require('./settings');
const lookalike = require('./lookalike');
const { t } = require('./i18n');

const enabled = () => settings.get('linkStatus') !== false;
// Karakter tak terlihat dan pembalik arah tulisan bisa dipakai menyamarkan alamat.
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const readable = (s) => { try { s = decodeURI(s); } catch { /* bukan UTF-8: tampilkan apa adanya */ } return s.replace(HIDDEN, (c) => encodeURIComponent(c)).slice(0, 300); };

// { before, host, after, warn }: hanya nama situsnya yang ditebalkan.
function parts(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (/^https?:$/.test(u.protocol)) {
    const like = lookalike.inspect(u.hostname);
    return {
      before: u.protocol === 'http:' ? 'http://' : '',
      host: ((!like && domainToUnicode(u.hostname)) || u.hostname) + // alamat tiruan: bentuk aslinya (xn--…)
        (u.port ? `:${u.port}` : ''),
      after: readable((u.pathname === '/' && !u.search && !u.hash ? '' : u.pathname) + u.search + u.hash),
      warn: like ? (like.like ? t('Mirip {site}', { site: like.like }) : t('Alamat mencurigakan')) : '',
    };
  }
  if (/^(mailto|tel|sms|file|ftp):$/.test(u.protocol)) return { before: '', host: '', after: readable(url), warn: '' };
  return null; // javascript:, data:, blob: tidak berarti apa-apa bagi pembaca
}

// Dipasang sekali per halaman. Elemennya hanya ada selama alamatnya tampil.
const SCRIPT = `window.__cellLink ||= (() => {
  let host, box, timer, side = 'left';
  const CSS = 'div{position:fixed;bottom:0;box-sizing:border-box;max-width:min(60vw,720px);padding:4px 10px 5px;font:12px/16px -apple-system,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;color:#55565a;background:#f4f4f6;box-shadow:0 0 0 .5px rgba(0,0,0,.18),0 1px 8px rgba(0,0,0,.12)}'
    + '.left{left:0;border-top-right-radius:7px}.right{right:0;border-top-left-radius:7px}b{font-weight:600;color:#1d1d1f}i{font-style:normal;font-weight:600;color:#fff;background:#d93025;border-radius:4px;padding:1px 6px;margin-right:7px}'
    + '@media(prefers-color-scheme:dark){div{color:#a6a6ab;background:#2b2b2e;box-shadow:0 0 0 .5px rgba(255,255,255,.16),0 1px 8px rgba(0,0,0,.4)}b{color:#f2f2f4}}';
  // Kursor mendekati sudut kiri bawah: pindah ke kanan supaya tidak menutupi yang sedang ditunjuk.
  const dodge = (e) => {
    const r = box.getBoundingClientRect();
    const near = e.clientY > r.top - 24 && (side === 'left' ? e.clientX < r.right + 24 : e.clientX > r.left - 24);
    if (near) { side = side === 'left' ? 'right' : 'left'; box.className = side; }
  };
  const remove = () => { removeEventListener('mousemove', dodge, true); host?.remove(); host = box = null; side = 'left'; };
  const show = (p, zoom) => {
    if (!host) {
      host = document.createElement('div');
      host.popover = 'manual';
      for (const [k, v] of Object.entries({ all: 'initial', position: 'fixed', inset: 'auto', width: '0', height: '0', margin: '0', padding: '0', border: '0', overflow: 'visible', background: 'none', 'pointer-events': 'none' })) host.style.setProperty(k, v, 'important');
      const root = host.attachShadow({ mode: 'closed' });
      const s = new CSSStyleSheet(); s.replaceSync(CSS); root.adoptedStyleSheets = [s];
      box = document.createElement('div'); box.className = side; root.append(box);
      document.documentElement.append(host);
      addEventListener('mousemove', dodge, { capture: true, passive: true });
    }
    try { host.showPopover(); } catch { /* sudah tampil */ }
    box.style.zoom = 1 / zoom;
    const name = document.createElement('b'); name.textContent = p.host;
    const warn = document.createElement('i'); warn.textContent = p.warn;
    box.replaceChildren(...(p.warn ? [warn] : []), p.before, name, p.after);
  };
  return {
    set(p, zoom) { clearTimeout(timer); timer = setTimeout(() => (p ? show(p, zoom) : remove()), p ? (host ? 0 : 80) : 150); },
    hide() { clearTimeout(timer); remove(); },
  };
})();`;

const linkStatusMethods = {
  showLinkStatus(tab, url) {
    const wc = tab.view.webContents;
    if (tab.internal || wc.isDestroyed()) return;
    const p = url && enabled() ? parts(url) : null;
    if (!p && !tab.linkShown) return; // tidak ada yang perlu dihapus
    tab.linkShown = !!p;
    const { run } = require('./page-tools');
    if (p) run(wc, `${SCRIPT}window.__cellLink.set(${JSON.stringify(p)}, ${wc.getZoomFactor() || 1})`);
    else run(wc, 'window.__cellLink?.set(null)');
  },
};

// Sebelum halaman difoto atau disimpan.
const HIDE = 'window.__cellLink?.hide()';

module.exports = { linkStatusMethods, parts, HIDE };
