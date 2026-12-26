// Rem situs (opsional, Pengaturan → Tab & Jendela): batas menit per hari dan/atau jam blokir per situs.
// Waktu hanya dihitung saat halamannya aktif di jendela yang fokus. Yang disimpan cuma jumlah detik per situs hari ini.
const { powerMonitor } = require('electron');
const settings = require('./settings');
const { t } = require('./i18n');

const TICK = 5000;
const AWAY = 120; // detik tanpa sentuhan = ditinggal (kecuali halamannya sedang berbunyi)
const EXTRA = 5 * 60; // tombol "+5 menit", sekali sehari per situs
const MINUTES = [0, 5, 10, 15, 30, 45, 60, 90, 120, 180];
const DAYS = { off: [], all: [0, 1, 2, 3, 4, 5, 6], work: [1, 2, 3, 4, 5], weekend: [0, 6] };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const on = () => settings.get('siteLimits') === true;
const hostOf = (url) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase() : null; } catch { return null; } };

function clean(r) {
  const site = hostOf(/^https?:/i.test(r?.site || '') ? r.site : `https://${String(r?.site || '').trim()}`)?.replace(/^www\./, '');
  if (!site || !(site.includes('.') || site === 'localhost')) return null;
  return {
    site,
    minutes: MINUTES.includes(Number(r.minutes)) ? Number(r.minutes) : 30,
    days: DAYS[r.days] ? r.days : 'off',
    from: TIME.test(r.from) ? r.from : '09:00',
    to: TIME.test(r.to) ? r.to : '17:00',
  };
}
const list = () => (Array.isArray(settings.get('siteLimitList')) ? settings.get('siteLimitList') : []).map(clean).filter(Boolean);
const save = (rules) => settings.set('siteLimitList', rules.slice(0, 100));

function add(site) {
  const rule = clean({ site });
  if (!rule) throw new Error('Alamat situs tidak dikenali');
  if (list().some((r) => r.site === rule.site)) throw new Error('Situs itu sudah ada di daftar');
  save([...list(), rule]);
}
const update = (site, patch) => save(list().map((r) => (r.site === site ? clean({ ...r, ...patch, site }) : r)));
const remove = (site) => save(list().filter((r) => r.site !== site));

// ---- Pemakaian hari ini ----
let usage = null; // { date, used: { situs: detik }, extra: { situs: berlaku sampai (ms) } }
let dirty = false;
const dateOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function today(now = new Date()) {
  const date = dateOf(now);
  usage ??= settings.read('site-limits.json');
  if (usage?.date !== date) { usage = { date, used: {}, extra: {} }; dirty = true; }
  return usage;
}
function flush() { if (dirty && usage) { settings.write('site-limits.json', usage); dirty = false; } }

// ---- Aturan ----
// Aturan paling spesifik: "music.youtube.com" menang atas "youtube.com".
function ruleFor(url) {
  const host = on() && hostOf(url);
  if (!host) return null;
  return list().filter((r) => host === r.site || host.endsWith('.' + r.site)).sort((a, b) => b.site.length - a.site.length)[0] || null;
}

// Di dalam jam blokir? "Sampai" yang lebih kecil dari "dari" berarti melewati tengah malam (dihitung dari hari mulainya).
function inSchedule(r, now) {
  const days = DAYS[r.days];
  if (!days.length) return false;
  const mins = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const [from, to, m, day] = [mins(r.from), mins(r.to), now.getHours() * 60 + now.getMinutes(), now.getDay()];
  if (from < to) return days.includes(day) && m >= from && m < to;
  return (days.includes(day) && m >= from) || (days.includes((day + 6) % 7) && m < to);
}

function reasonOf(r, now) {
  if (inSchedule(r, now)) return 'schedule';
  return r.minutes && (today(now).used[r.site] || 0) >= r.minutes * 60 ? 'time' : null;
}

// Alamat ini sedang diblokir? null = boleh dibuka.
function state(url, now = new Date()) {
  const rule = ruleFor(url);
  if (!rule || (today(now).extra[rule.site] || 0) > now.getTime()) return null;
  const reason = reasonOf(rule, now);
  return reason ? { rule, reason, extra: !today(now).extra[rule.site] } : null;
}

// Detik tersisa sebelum diblokir (Infinity = masih lama).
function secondsLeft(rule, now) {
  const until = today(now).extra[rule.site] || 0;
  if (until > now.getTime() && reasonOf(rule, now)) return (until - now.getTime()) / 1000;
  const time = rule.minutes ? rule.minutes * 60 - (today(now).used[rule.site] || 0) : Infinity;
  return Math.min(time, inSchedule(rule, new Date(now.getTime() + 60_000)) ? 60 : Infinity);
}

// ---- Pemantau: hanya berjalan kalau fiturnya nyala dan daftarnya berisi ----
let timer = null;
let last = 0;
let ticks = 0;
let windows = () => [];
const warned = new Set();

const urlOf = (tabs) => (tabs.peek?.page ? tabs.peek.page.webContents.getURL() : tabs.active?.url);

function tick() {
  const now = new Date();
  const passed = Math.min((now.getTime() - last) / 1000, 2 * TICK / 1000); // komputer habis tidur: jangan dihitung semua
  last = now.getTime();
  const tabs = windows().find((x) => !x.win.isDestroyed() && x.win.isFocused() && !x.locked);
  const rule = tabs && !(tabs.privateLocked && tabs.active?.private) && ruleFor(urlOf(tabs));
  if (rule && !state(urlOf(tabs), now)) {
    const wc = (tabs.peek?.page || tabs.active.view).webContents;
    if (powerMonitor.getSystemIdleTime() < AWAY || wc.isCurrentlyAudible()) {
      today(now).used[rule.site] = (today(now).used[rule.site] || 0) + passed;
      dirty = true;
    }
    const key = `${today(now).date}|${rule.site}|${today(now).extra[rule.site] || 0}`;
    if (secondsLeft(rule, now) <= 60 && !warned.has(key)) {
      warned.add(key);
      tabs.pageToast(wc, t('{site}: waktumu tinggal 1 menit', { site: rule.site }));
    }
  }
  for (const x of windows()) check(x, now);
  if (++ticks % 12 === 0) flush();
}

// Halaman yang tampil: blokir yang waktunya habis, buka lagi yang sudah boleh.
function check(tabs, now = new Date()) {
  if (tabs.win.isDestroyed() || tabs.locked) return;
  const peek = tabs.peek?.page && state(tabs.peek.page.webContents.getURL(), now);
  if (peek) { tabs.peek.close(); tabs.flash(t('Waktu untuk {site} habis', { site: peek.rule.site }), true); }
  for (const pane of [tabs.activeStrip, tabs.activeStrip?.pane2].filter(Boolean)) {
    if (pane.internal || pane.slept || pane.sleeping || pane.view.webContents.isDestroyed()) continue;
    const s = state(pane.url, now);
    if (s && !pane.limitBlocked) block(tabs, pane, s);
    else if (!s && pane.limitBlocked) release(pane);
  }
}

function release(pane) {
  pane.limitBlocked = null;
  pane.view.webContents.loadURL(pane.url).catch(() => {});
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function block(tabs, pane, s) {
  // Pengguna memilih "Tetap di Sini" karena ada yang belum disimpan: tanya lagi semenit kemudian.
  if (Date.now() - (pane.limitTriedAt || 0) < 60_000) return;
  pane.limitTriedAt = Date.now();
  const { rule } = s;
  const why = s.reason === 'time'
    ? t('Batas {n} menit untuk hari ini sudah terpakai. Dihitung ulang tengah malam nanti.', { n: rule.minutes })
    : t('Situs ini diblokir pukul {from}–{to}.', { from: rule.from.replace(':', '.'), to: rule.to.replace(':', '.') });
  const send = (what) => `document.dispatchEvent(new CustomEvent('cell-reader',{detail:{limit:'${what}'}}))`;
  const html = `<!DOCTYPE html><meta charset="utf-8"><title>${esc(t('Waktu habis'))}</title>
    <style>body{font:15px -apple-system,sans-serif;background:#fff;color:#666;display:grid;place-items:center;height:92vh;margin:0;text-align:center}
    .box{max-width:420px;padding:0 24px}.ico{font-size:44px}h2{color:#222;font-weight:600;margin:12px 0 8px}p{line-height:1.5;margin:0}
    .btns{margin-top:24px;display:flex;gap:10px;justify-content:center}button{font:500 14px -apple-system,sans-serif;padding:9px 18px;border-radius:9px;border:1px solid rgba(127,127,127,.35);background:none;color:inherit}
    .main{background:#0a84ff;border-color:#0a84ff;color:#fff}.link{border:0;margin-top:16px;font-size:12px;opacity:.75}
    @media(prefers-color-scheme:dark){body{background:#1e1e1e;color:#aaa}h2{color:#eee}}</style>
    <div class="box"><div class="ico">⏳</div><h2>${esc(t('Waktu untuk {site} habis', { site: rule.site }))}</h2><p>${esc(why)}</p>
    <div class="btns"><button class="main" onclick="${send('close')}">${esc(t('Tutup Tab'))}</button>
    ${s.extra ? `<button onclick="${send('extra')}">${esc(t('+5 menit (sekali sehari)'))}</button>` : ''}</div>
    <button class="link" onclick="${send('settings')}">${esc(t('Ubah batasnya di Pengaturan'))}</button></div>`;
  pane.limitPending = rule.site; // jadi limitBlocked begitu halamannya terpasang (tabs.js, did-navigate)
  pane.view.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
    .then(() => { pane.limitTriedAt = 0; }).catch(() => {});
}

// Tombol di halaman "Waktu habis".
function action(tabs, pane, what) {
  if (!pane.limitBlocked) return;
  if (what === 'close') {
    const strip = tabs.stripOf(pane);
    if (strip?.pane2) tabs.closePane(strip, strip.pane2 === pane ? 2 : 1);
    else if (strip) tabs.close(strip.id);
  }
  if (what === 'settings') tabs.openSettings('tabs');
  if (what === 'extra') {
    const u = today();
    if (u.extra[pane.limitBlocked]) return;
    u.extra[pane.limitBlocked] = Date.now() + EXTRA * 1000;
    dirty = true;
    flush();
    release(pane);
  }
}

// Dipanggil saat Cell dibuka dan setiap pengaturan berubah.
function sync(getWindows) {
  if (getWindows) windows = getWindows;
  const run = on() && list().length > 0;
  if (run && !timer) { last = Date.now(); timer = setInterval(tick, TICK); }
  if (!run && timer) { clearInterval(timer); timer = null; flush(); }
  for (const x of windows()) check(x);
}

const snapshot = () => ({
  enabled: on(), minutes: MINUTES,
  list: list().map((r) => ({ ...r, used: Math.floor((today().used[r.site] || 0) / 60) })),
});

module.exports = { state, check, block, action, sync, flush, add, update, remove, snapshot, inSchedule };
