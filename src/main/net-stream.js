// Permintaan jaringan untuk unduhan buatan Cell (dipecah & video). Lewat session tabnya, jadi cookie, proxy, DNS aman,
// dan pemeriksaan sertifikat sama dengan halaman biasa. Juga batas kecepatan bersama.
const { net } = require('electron');
const settings = require('./settings');
const proxy = require('./proxy');

const STALL = 60_000; // tidak ada data selama ini: dianggap putus

// Asal halaman untuk server yang memeriksanya. Ke situs lain cukup nama situsnya, seperti kebiasaan browser.
function refererFor(page, url) {
  try {
    const from = new URL(page);
    const to = new URL(url);
    if (!/^https?:$/.test(from.protocol) || (from.protocol === 'https:' && to.protocol === 'http:')) return null;
    return from.origin === to.origin ? `${from.origin}${from.pathname}${from.search}` : `${from.origin}/`;
  } catch { return null; }
}

class HttpError extends Error { constructor(status) { super(`HTTP ${status}`); this.status = status; } }

// { status, header(nama), chunks(), abort() }. Isi dibaca sesuai kecepatan pemakainya.
async function open(ses, url, { headers = {}, page = null, cookies = true, signal = null } = {}) {
  if (!/^https?:\/\//i.test(url)) throw new Error('alamat tidak didukung');
  await proxy.pending(ses);
  if (signal?.aborted) throw new Error('dibatalkan');
  const req = net.request({ url, session: ses, useSessionCookies: cookies, credentials: cookies ? 'include' : 'omit', cache: 'no-store' });
  req.setHeader('User-Agent', ses.getUserAgent());
  const referer = refererFor(page, url);
  if (referer) req.setHeader('Referer', referer);
  for (const [k, v] of Object.entries(headers)) req.setHeader(k, v);
  let failed = null;
  let at = url; // alamat setelah pengalihan
  req.on('redirect', (_s, _m, to) => { at = to; });
  const cancel = () => req.abort();
  const res = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => { req.abort(); reject(new Error('waktu habis')); }, STALL);
    req.on('response', (r) => { clearTimeout(timer); resolve(r); });
    req.on('error', (err) => { clearTimeout(timer); failed = err; reject(err); });
    req.on('abort', () => { clearTimeout(timer); reject(new Error('dibatalkan')); });
    signal?.addEventListener('abort', cancel); // dijeda sebelum server menjawab
    req.end();
  }).finally(() => signal?.removeEventListener('abort', cancel));
  res.on('error', (err) => { failed = err; });
  const header = (name) => { const v = res.headers[name.toLowerCase()]; return Array.isArray(v) ? v[0] : v ?? null; };
  const abort = () => { failed ||= new Error('dibatalkan'); try { req.abort(); } catch { /* sudah selesai */ } res.destroy(); };
  async function* chunks() {
    const it = res[Symbol.asyncIterator]();
    for (;;) {
      let timer;
      const stalled = new Promise((_r, reject) => { timer = setTimeout(() => { reject(new Error('waktu habis')); abort(); }, STALL); });
      let step;
      try { step = await Promise.race([it.next(), stalled]); } finally { clearTimeout(timer); }
      if (step.done) { if (failed) throw failed; return; }
      yield step.value;
    }
  }
  return { url: at, status: res.statusCode, header, chunks, abort };
}

// ---- Batas kecepatan (KB per detik, 0 = tanpa batas), dibagi oleh semua unduhan buatan Cell ----
const RATES = [0, 512, 1024, 2048, 5120, 10240];
const SLICE = 256 * 1024;
const limited = () => settings.get('downloadLimit') > 0;
let freeAt = 0;
async function take(bytes) {
  const rate = settings.get('downloadLimit') * 1024;
  if (!(rate > 0)) return;
  const now = Date.now();
  freeAt = Math.min(Math.max(now, freeAt), now + 30_000) + (bytes / rate) * 1000;
  const wait = freeAt - now;
  if (wait > 5) await new Promise((r) => setTimeout(r, wait));
}
// Potongan kecil, supaya batasnya halus.
const slice = () => (limited() ? 32 * 1024 : SLICE);

// Seluruh isi satu berkas kecil (daftar putar, kunci, potongan video).
async function bytes(ses, url, { max = 256 * 1024 * 1024, limit = false, onOpen, ...options } = {}) {
  const r = await open(ses, url, options);
  onOpen?.(r);
  if (r.status < 200 || r.status > 299) { r.abort(); throw new HttpError(r.status); }
  const parts = [];
  let size = 0;
  for await (const chunk of r.chunks()) {
    if (limit) for (let i = 0; i < chunk.length; i += slice()) await take(Math.min(slice(), chunk.length - i));
    size += chunk.length;
    if (size > max) { r.abort(); throw new Error('terlalu besar'); }
    parts.push(chunk);
  }
  return Buffer.concat(parts);
}

module.exports = { open, bytes, take, slice, limited, RATES, HttpError };
