// Pemblokir popup. Electron tidak punya bawaan seperti Chrome, jadi setiap window.open diperiksa di sini.
// Aturannya: popup diblokir, kecuali
//   - situsnya diizinkan pengguna, atau termasuk situs terkenal di TRUSTED;
//   - yang dibuka adalah tautan yang diklik (target=_blank); atau
//   - pengguna mengklik, dan yang dibuka situs terkenal (misalnya "Masuk dengan Google").
// Satu klik hanya bisa membuka satu halaman. Alamat yang ada di daftar filter popup selalu diblokir.
// Halaman yang membelokkan dirinya sendiri ke situs lain (iklan yang menumpang di klik) ditahan juga, tapi hanya kalau
// tujuannya ada di daftar filter popup, atau halaman itu baru saja mencoba membuka popup. Pengalihan biasa tidak disentuh.
const settings = require('./settings');
const permissions = require('./permissions');
const adblock = require('./adblock');
const { site } = require('./site');
const { t } = require('./i18n');

const GESTURE_MS = 5000; // sama dengan batas Chromium
const MAX_KEPT = 10;

// Situs terkenal. Dicocokkan per nama situs utuh dan hanya https; subdomain berisi buatan pengguna dikecualikan.
const TRUSTED = new Set(['google.com', 'google.co.id', 'youtube.com', 'gmail.com', 'microsoft.com', 'microsoftonline.com', 'live.com', 'office.com',
  'outlook.com', 'bing.com', 'apple.com', 'icloud.com', 'github.com', 'gitlab.com', 'facebook.com', 'instagram.com', 'whatsapp.com', 'x.com',
  'twitter.com', 'linkedin.com', 'telegram.org', 'discord.com', 'slack.com', 'zoom.us', 'amazon.com', 'paypal.com', 'stripe.com', 'yahoo.com',
  'dropbox.com', 'adobe.com', 'atlassian.com', 'trello.com', 'notion.so', 'notion.com', 'figma.com', 'canva.com', 'openai.com', 'chatgpt.com',
  'claude.ai', 'anthropic.com', 'spotify.com', 'wikipedia.org', 'tokopedia.com', 'shopee.co.id', 'gojek.com', 'midtrans.com', 'xendit.co',
  'klikbca.com', 'bca.co.id', 'bankmandiri.co.id', 'bri.co.id', 'bni.co.id']);
const NOT_TRUSTED = new Set(['sites.google.com', 'script.google.com']);

const enabled = () => settings.get('blockPopups') !== false;
const parse = (url) => { try { return new URL(url); } catch { return null; } };
const siteOf = (url) => { const u = parse(url); return u && /^https?:$/.test(u.protocol) ? site(u.hostname) : null; };
const originOf = (url) => { const u = parse(url); return u && /^https?:$/.test(u.protocol) ? u.origin : null; };
const noHash = (url) => String(url || '').split('#')[0];
function trusted(url) {
  const u = parse(url);
  return !!u && u.protocol === 'https:' && !NOT_TRUSTED.has(u.hostname) && TRUSTED.has(site(u.hostname));
}

const states = new WeakMap(); // webContents → { hover, at, link, used, free }
const stateOf = (wc) => { if (!states.has(wc)) states.set(wc, { hover: '', at: 0, link: '', used: false, free: 0 }); return states.get(wc); };

// Catat klik/ketikan asli pengguna (termasuk di dalam iframe) dan tautan yang sedang ditunjuk.
function watch(wc) {
  const s = stateOf(wc);
  const press = () => { Object.assign(s, { at: Date.now(), link: s.hover, used: false }); };
  wc.on('update-target-url', (_e, url) => { s.hover = url; });
  wc.on('before-mouse-event', (_e, m) => { if (m.type === 'mouseDown') press(); else if (m.type === 'mouseUp' && s.at) s.at = Date.now(); });
  wc.on('before-input-event', (_e, i) => { if (i.type === 'keyDown' && !i.isAutoRepeat && !['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(i.key)) press(); });
  wc.on('did-navigate', () => { s.at = 0; s.link = ''; });
}

// Macro mengklik atas nama pengguna.
const grant = (wc) => { stateOf(wc).free = Date.now(); };

// Tautan yang diklik boleh dialihkan lewat situs yang sama (misalnya google.com/url?…), tidak ke situs lain.
const isLink = (link, url) => !!link && (noHash(link) === noHash(url) || (!!siteOf(link) && siteOf(link) === siteOf(url)));

// href="#" bukan tautan sungguhan.
const realLink = (s, page) => (noHash(s.link) === noHash(page) ? '' : s.link);

// { ok } atau { ok: false, pressed }. pressed: pengguna baru saja mengklik, jadi perlu diberi tahu.
function check(wc, url, page = wc.getURL()) {
  if (!enabled()) return { ok: true };
  const s = stateOf(wc);
  const now = Date.now();
  if (now - s.free < GESTURE_MS) { s.free = 0; return { ok: true }; }
  const own = permissions.get(originOf(page), 'popups', wc.session);
  if (own === 'allow' || (!own && trusted(page))) return { ok: true };
  const pressed = now - s.at < GESTURE_MS;
  const link = realLink(s, page);
  const clicked = isLink(link, url);
  const ad = adblock.isPopupAd(url, page, wc.session, clicked);
  const ok = pressed && !s.used && (clicked || (own !== 'deny' && trusted(url))) && !ad;
  if (ok) s.used = true;
  // Popup tanpa diklik, menumpang di tautan lain, atau iklan: situs ini tidak lagi dipercaya soal pengalihan sampai
  // Cell ditutup. Popup biasa yang ditekan pengguna: hanya sebentar.
  else markPushy(wc, page, !pressed || (link && !clicked) || ad ? Infinity : now + GESTURE_MS);
  return { ok, pressed };
}

const pushy = new WeakMap(); // session → Map(situs → sampai kapan)
function markPushy(wc, page, until) {
  const name = siteOf(page);
  if (!name) return;
  if (!pushy.has(wc.session)) pushy.set(wc.session, new Map());
  const sites = pushy.get(wc.session);
  sites.set(name, Math.max(until, sites.get(name) || 0));
}
const isPushy = (wc, page) => (pushy.get(wc.session)?.get(siteOf(page)) || 0) > Date.now();

// Alamat ini berasal dari tautan yang baru saja diklik.
function fromLink(wc, url, page) {
  const s = stateOf(wc);
  return Date.now() - s.at < GESTURE_MS && isLink(realLink(s, page), url);
}

// Halaman mau berpindah sendiri ke alamat lain di tab yang sama: true = tahan.
function holdRedirect(wc, url, page) {
  if (!enabled() || !siteOf(url) || !siteOf(page) || siteOf(url) === siteOf(page)) return false;
  const s = stateOf(wc);
  const now = Date.now();
  if (now - s.free < GESTURE_MS) return false;
  const own = permissions.get(originOf(page), 'popups', wc.session);
  if (own === 'allow' || (!own && trusted(page)) || trusted(url)) return false;
  if (fromLink(wc, url, page)) return false;
  return isPushy(wc, page) || adblock.isPopupAd(url, page, wc.session, true);
}

// Izinkan / lupakan untuk sebuah situs (sandbox privat: hanya di memori).
const allowSite = (wc, page) => { const origin = originOf(page); if (origin) permissions.set(origin, 'popups', 'allow', wc.session); };

const popupMethods = {
  // true = boleh dibuka. Kalau tidak, dicatat di tab supaya bisa dibuka dari kolom alamat.
  popupAllowed(tab, wc, url) {
    if (tab.internal) return true;
    const r = check(wc, url, wc === tab.view.webContents ? tab.url : wc.getURL());
    if (r.ok) return true;
    const kept = (tab.popups ||= []);
    if (r.pressed && !tab.popupTold) { tab.popupTold = true; this.flash(t('Popup diblokir. Izinkan lewat tombol di kolom alamat.')); }
    if (kept.at(-1) !== url) kept.push(url);
    if (kept.length > MAX_KEPT) kept.shift();
    this.emit();
    return false;
  },

  // true = ditahan; alamatnya bisa dilanjutkan dari kolom alamat.
  redirectHeld(tab, url) {
    const wc = tab.view.webContents;
    if (tab.internal || !holdRedirect(wc, url, tab.url)) return false;
    if (!tab.held) this.flash(t('Halaman ini mencoba pindah ke {site}. Ditahan.', { site: siteOf(url) }), true);
    tab.held = url;
    this.emit();
    return true;
  },

  popupMenu(strip) {
    const tab = strip?.pane2 && strip.focus === 2 ? strip.pane2 : strip;
    if (!tab?.popups?.length && !tab?.held) return [];
    const wc = tab.view.webContents;
    const page = tab.url;
    const open = (url) => { this.create(url, { private: tab.private, opener: tab }); };
    const urls = [...new Set(tab.popups || [])].filter((u) => /^https?:/.test(u)).reverse();
    const short = (u) => { const x = u.replace(/^https?:\/\/(www\.)?/, ''); return (x.length > 55 ? `${x.slice(0, 54)}…` : x).replace(/&/g, '&&'); };
    const { held } = tab;
    return [
      ...(held ? [{ label: t('Lanjutkan ke {site}', { site: siteOf(held) }), click: () => { tab.held = null; wc.loadURL(held).catch(() => {}); } }, { label: short(held), enabled: false }, { type: 'separator' }] : []),
      ...(originOf(page) ? [{ label: t(held ? 'Selalu Izinkan Popup & Pengalihan di {site}' : 'Selalu Izinkan Popup di {site}', { site: new URL(page).host }).replace(/&/g, '&&'), click: () => { allowSite(wc, page); tab.popups = tab.held = null; this.flash(t('Popup diizinkan. Klik lagi tombol di halamannya.')); this.emit(); } }] : []),
      ...(urls.length ? [{ type: 'separator' }, { label: t('Buka Sekali Saja'), enabled: false }, ...urls.map((u) => ({ label: short(u), click: () => open(u) }))] : []),
      { type: 'separator' },
      { label: t('Atur Popup…'), click: () => this.openSettings('privacy') },
    ];
  },
};

module.exports = { popupMethods, watch, grant, check, fromLink, enabled, trusted };
