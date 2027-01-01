// Unduh video dari halaman (opsional, Pengaturan → Umum → Download). Cell mencatat video yang dimuat halaman: file langsung
// (MP4, WebM), HLS (.m3u8), dan DASH (.mpd). Yang dicatat hanya alamatnya, di memori, dan hilang saat halamannya berganti.
const { Menu } = require('electron');
const { EventEmitter } = require('events');
const path = require('path');
const settings = require('./settings');
const downloads = require('./downloads');
const thirdParty = require('./third-party-cookies');
const { parseMaster, parseMedia, read } = require('./hls');
const dash = require('./dash');
const { t } = require('./i18n');

const MAX = 12;
const MIN_BYTES = 300 * 1024; // di bawah ini biasanya hiasan halaman
const events = new EventEmitter(); // 'changed' (webContents)
const seen = new Map(); // webContents.id -> [{ url, kind: 'file' | 'hls' | 'dash', size }]
const sessions = new Set();

const enabled = () => settings.get('videoGrab') === true;
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
// YouTube sengaja tidak didukung: alamat videonya diacak, dan ketentuannya melarang unduhan seperti ini.
const excluded = (...urls) => urls.some((u) => /(^|\.)(youtube(-nocookie)?\.com|youtu\.be|googlevideo\.com)$/.test(hostOf(u)));

const headerOf = (d, name) => { const k = Object.keys(d.responseHeaders || {}).find((x) => x.toLowerCase() === name); return k ? String(d.responseHeaders[k][0] || '') : ''; };

function note(d) {
  const wc = d.webContents;
  if (!wc || wc.isDestroyed() || (d.statusCode !== 200 && d.statusCode !== 206) || !/^https?:/.test(d.url)) return;
  const mime = headerOf(d, 'content-type').toLowerCase();
  let ext = '';
  try { ext = path.extname(new URL(d.url).pathname).toLowerCase(); } catch { return; }
  const hls = /mpegurl/.test(mime) || ext === '.m3u8';
  const mpd = !hls && (/dash\+xml/.test(mime) || ext === '.mpd');
  // File yang diambil skrip halaman (xhr) biasanya hanya potongan, jadi hanya yang diputar langsung.
  const file = !hls && !mpd && d.resourceType === 'media' && /^video\/(?!mp2t|iso\.segment)/.test(mime);
  if ((!hls && !mpd && !file) || excluded(d.url, wc.getURL())) return;
  const size = Number(/\/(\d+)$/.exec(headerOf(d, 'content-range'))?.[1] || (d.statusCode === 200 && headerOf(d, 'content-length'))) || 0;
  if (file && size && size < MIN_BYTES) return;
  if (!seen.has(wc.id)) {
    const { id } = wc;
    seen.set(id, []);
    wc.on('did-start-navigation', (n) => { if (n.isMainFrame && !n.isSameDocument && seen.get(id)?.length) { seen.set(id, []); events.emit('changed', wc); } });
    wc.once('destroyed', () => seen.delete(id));
  }
  const list = seen.get(wc.id);
  if (list.some((x) => x.url === d.url)) return;
  list.push({ url: d.url, kind: hls ? 'hls' : mpd ? 'dash' : 'file', size });
  if (list.length > MAX) list.shift();
  events.emit('changed', wc);
}

// Pendengarnya hanya dipasang selama fiturnya menyala.
function apply(ses) { if (enabled()) ses.webRequest.onResponseStarted({ urls: ['<all_urls>'], types: ['media', 'xhr'] }, note); else ses.webRequest.onResponseStarted(null); }
function watch(ses) { sessions.add(ses); if (enabled()) apply(ses); }
function applyAll() { for (const ses of sessions) apply(ses); if (!enabled()) seen.clear(); events.emit('changed', null); }

const count = (tab) => (enabled() && tab && !tab.internal ? seen.get(tab.view.webContents.id)?.length || 0 : 0);

const sizeText = (n) => (n ? ` · ${n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1048576))} MB`}` : '');
const nameOf = (url) => { try { const u = new URL(url); return decodeURIComponent(u.pathname.split('/').pop()) || u.hostname; } catch { return url; } };

// Baca daftar putar yang ditemukan: kualitas apa saja yang ada, dan bisa diunduh atau tidak.
async function inspect(ses, page, x) {
  const options = { page, cookies: !thirdParty.strips(x.url, page, ses) };
  const { text, at } = await read(ses, x.url, options, x.kind);
  if (x.kind === 'dash') { const found = dash.describe(text, at); if (!found.qualities.length) throw new Error('tanpa gambar'); return { ...x, options, ...found, qualities: found.qualities.map((q) => ({ ...q, url: x.url })) }; }
  const master = parseMaster(text, at);
  const first = master?.qualities[0];
  const media = master ? parseMedia((await read(ses, first.url, options)).text, first.url) : parseMedia(text, at);
  return { ...x, options, live: media.live, locked: media.locked, duration: media.duration, children: master?.urls || [], qualities: master ? master.qualities : [{ url: x.url, height: 0, bandwidth: 0, audio: null }] };
}

function startStream(tab, video, q) {
  const ses = tab.view.webContents.session;
  const page = tab.view.webContents.getURL();
  downloads.startVideo(ses, { url: q.url, audio: q.audio, dash: q.dash, page, cookies: video.options.cookies }, { title: tab.title, page, ephemeral: !!tab.private });
}

const videoMethods = {
  // Dari ⌘K: menunya muncul di tempat kursor.
  async popVideoMenu() { const items = await this.videoMenu(); if (items.length && !this.win.isDestroyed()) Menu.buildFromTemplate(items).popup({ window: this.win }); },
  // Menu di ikon video: satu baris per kualitas, dikelompokkan kalau videonya lebih dari satu.
  async videoMenu(tab = this.active) {
    if (!count(tab)) return [];
    const wc = tab.view.webContents;
    const page = wc.getURL();
    const list = [...seen.get(wc.id)];
    const read = await Promise.all(list.map((x) => (x.kind === 'file' ? x : inspect(wc.session, page, x).catch(() => ({ ...x, failed: true })))));
    const children = new Set(read.flatMap((x) => x.children || []));
    const groups = [];
    for (const x of read.filter((y) => !children.has(y.url)).reverse()) {
      if (x.kind === 'file') {
        groups.push({ name: nameOf(x.url), items: [{ label: `${t('Unduh Video')}${sizeText(x.size)}`, click: () => downloads.from(wc.session, x.url, page) }] });
      } else if (x.failed || x.live || x.locked) {
        groups.push({ name: nameOf(x.url), items: [{ label: t(x.failed ? 'Video tidak bisa dibaca' : x.locked ? 'Video dilindungi (DRM), tidak bisa diunduh' : 'Siaran langsung tidak bisa diunduh'), enabled: false }] });
      } else {
        groups.push({ name: nameOf(x.url), items: x.qualities.map((q) => ({
          label: `${q.height ? t('Unduh Video {p}p', { p: q.height }) : t('Unduh Video')}${sizeText((q.bandwidth / 8) * x.duration).replace(' · ', ' · ± ')}`,
          click: () => { if (!wc.isDestroyed()) startStream(tab, x, q); },
        })) });
      }
    }
    if (groups.length === 1) return groups[0].items;
    return groups.map((g) => ({ label: g.name.length > 50 ? `${g.name.slice(0, 48)}…` : g.name, submenu: g.items }));
  },
};

module.exports = { enabled, watch, applyAll, count, events, videoMethods };
