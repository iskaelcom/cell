// Video HLS (.m3u8): membaca daftar potongan, mengunduhnya lewat session tabnya, lalu menyusunnya jadi satu MP4 tanpa
// mengubah kualitas (media-mux.js). Yang dilindungi DRM dan siaran langsung ditolak.
const { EventEmitter } = require('events');
const { Worker } = require('worker_threads');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const stream = require('./net-stream');

const PARALLEL = 4;
const TRIES = 4;

// KUNCI=nilai,KUNCI="nilai, dengan koma"
function attributes(text) {
  const out = {};
  for (const m of text.matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)) out[m[1]] = m[2].replace(/^"|"$/g, '');
  return out;
}
const linesOf = (text) => String(text).split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const join = (base, uri) => new URL(uri, base).href;
const isPlaylist = (text) => /^\uFEFF?\s*#EXTM3U/.test(text);

// Daftar kualitas, dari yang terbesar. null = ini daftar potongan, bukan daftar kualitas.
function parseMaster(text, base) {
  if (!/#EXT-X-STREAM-INF/.test(text)) return null;
  const sounds = [];
  const found = [];
  let info = null;
  for (const line of linesOf(text)) {
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = attributes(line.slice(13));
      if (a.TYPE === 'AUDIO') sounds.push({ group: a['GROUP-ID'], url: a.URI ? join(base, a.URI) : null, main: a.DEFAULT === 'YES' });
    } else if (line.startsWith('#EXT-X-STREAM-INF:')) info = attributes(line.slice(18));
    else if (!line.startsWith('#') && info) {
      const [width, height] = (info.RESOLUTION || '').split('x').map(Number);
      const mine = sounds.filter((x) => x.group === info.AUDIO);
      found.push({ url: join(base, line), width: width || 0, height: height || 0, bandwidth: Number(info.BANDWIDTH) || 0, audio: (mine.find((x) => x.main) || mine[0])?.url || null });
      info = null;
    }
  }
  found.sort((a, b) => b.height - a.height || b.bandwidth - a.bandwidth);
  const qualities = found.filter((v, i) => !v.height || found.findIndex((x) => x.height === v.height) === i);
  return { qualities, urls: [...found.map((v) => v.url), ...sounds.map((x) => x.url)].filter(Boolean) };
}

// Daftar potongan: groups dipisah di tanda "discontinuity" (misalnya sisipan), karena waktunya mulai lagi dari awal.
function parseMedia(text, base) {
  const groups = [[]];
  let live = true;
  let locked = false;
  let key = null;
  let map = null;
  let range = null;
  let rangeEnd = 0;
  let seconds = 0;
  let duration = 0;
  let number = 0;
  const bytesOf = (v, from) => { const [n, o] = v.split('@').map(Number); const start = Number.isFinite(o) ? o : from; return { start, end: start + n }; };
  for (const line of linesOf(text)) {
    if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) number = Number(line.slice(22)) || 0;
    else if (line === '#EXT-X-ENDLIST') live = false;
    else if (line === '#EXT-X-DISCONTINUITY') { if (groups.at(-1).length) groups.push([]); }
    else if (line.startsWith('#EXTINF:')) seconds = parseFloat(line.slice(8)) || 0;
    else if (line.startsWith('#EXT-X-BYTERANGE:')) range = bytesOf(line.slice(17), rangeEnd);
    else if (line.startsWith('#EXT-X-KEY:')) {
      const a = attributes(line.slice(11));
      if (a.METHOD === 'NONE') key = null;
      else if (a.METHOD === 'AES-128' && (!a.KEYFORMAT || a.KEYFORMAT === 'identity') && a.URI) key = { url: a.URI.startsWith('data:') ? a.URI : join(base, a.URI), iv: a.IV || null };
      else locked = true; // SAMPLE-AES, FairPlay, Widevine
    } else if (line.startsWith('#EXT-X-MAP:')) {
      const a = attributes(line.slice(11));
      map = { url: join(base, a.URI), range: a.BYTERANGE ? bytesOf(a.BYTERANGE, 0) : null, key, number };
    } else if (!line.startsWith('#')) {
      if (range) rangeEnd = range.end;
      groups.at(-1).push({ url: join(base, line), range, key, number, map });
      duration += seconds;
      number++;
      range = null;
    }
  }
  return { groups: groups.filter((g) => g.length), live, locked, duration };
}

async function read(ses, url, options) {
  let at = url; // alamat setelah pengalihan: dasar untuk alamat di dalamnya
  const text = (await stream.bytes(ses, url, { ...options, max: 8 * 1024 * 1024, onOpen: (r) => { at = r.url; } })).toString('utf8');
  if (!isPlaylist(text)) throw new Error('bukan daftar putar');
  return { text, at };
}

class HlsDownload extends EventEmitter {
  // { url, audio, page, cookies, path }: url & audio = daftar potongan gambar dan (kalau terpisah) suaranya
  constructor(ses, source) {
    super();
    this.ses = ses;
    this.s = source;
    this.state = 'progressing';
    this.received = 0;
    this.done = 0;
    this.count = 0;
    this.paused = true;
    this.broken = false;
    this.turn = 0;
    this.open = new Set();
    this.keys = new Map();
    this.settled = Promise.resolve();
    this.tracks = null; // [{ kind, list, next, files }]
  }

  getURL() { return this.s.url; }
  getURLChain() { return [this.s.url]; }
  getSavePath() { return this.s.path; }
  getMimeType() { return 'video/mp4'; }
  getTotalBytes() { return this.state === 'completed' ? this.received : 0; }
  getReceivedBytes() { return this.received; }
  // Ukuran akhirnya tidak diketahui, jadi kemajuannya dihitung dari jumlah potongan.
  getProgress() { return this.count ? this.done / this.count : null; }
  isPaused() { return this.paused; }
  canResume() { return this.state === 'progressing'; }
  getState() { return this.state; }

  halt() { this.turn++; for (const r of this.open) r.abort(); this.worker?.terminate(); this.worker = null; }
  pause() { this.halt(); this.paused = true; this.emit('updated', {}, 'progressing'); }
  resume() {
    if (this.state !== 'progressing' || (!this.paused && !this.broken)) return;
    this.halt();
    this.paused = false;
    this.broken = false;
    const turn = this.turn;
    this.emit('updated', {}, 'progressing');
    this.settled = this.settled.then(() => (turn === this.turn ? this.run(turn) : null)).catch((err) => this.fail(err, turn));
  }

  cancel() {
    if (this.state !== 'progressing') return;
    this.state = 'cancelled';
    this.halt();
    this.settled.finally(() => { this.clean(); this.emit('done', {}, 'cancelled'); });
  }

  close() { this.state = 'interrupted'; this.halt(); this.clean(); }
  clean() { for (const t of this.tracks || []) for (const f of t.files) fs.rmSync(f, { force: true }); fs.rmSync(`${this.s.path}.cellpart`, { force: true }); }

  fail(err, turn) {
    if (turn !== this.turn || this.state !== 'progressing') return;
    console.error('[unduh video]', err?.message || err);
    this.halt();
    if (err.final) { this.state = 'interrupted'; this.clean(); this.emit('done', {}, 'interrupted'); return; }
    this.broken = true;
    this.emit('updated', {}, 'interrupted');
  }

  async run(turn) {
    const { s, ses } = this;
    if (!this.tracks) {
      const lists = [];
      for (const [kind, url] of [['video', s.url], ['audio', s.audio]]) {
        if (!url) continue;
        const { text, at } = await read(ses, url, s);
        const media = parseMedia(text, at);
        if (media.locked || media.live || !media.groups.length) throw Object.assign(new Error('video tidak bisa diunduh'), { final: true });
        lists.push({ kind, list: media.groups.flatMap((g, group) => g.map((x, i) => ({ ...x, group, first: i === 0 }))), next: 0, files: media.groups.map((_g, i) => `${s.path}.${kind}${i}.cellpart`) });
      }
      if (turn !== this.turn) return;
      this.tracks = lists;
      this.count = lists.reduce((n, t) => n + t.list.length, 0);
    }
    for (const track of this.tracks) { await this.fetchTrack(track, turn); if (turn !== this.turn) return; }
    await this.mux(turn);
    if (turn !== this.turn) return;
    this.received = fs.statSync(s.path).size;
    this.state = 'completed';
    this.clean();
    this.emit('done', {}, 'completed');
  }

  // Beberapa potongan diambil bersamaan, tapi ditulis menurut urutannya.
  async fetchTrack(track, turn) {
    const waiting = new Map();
    while (track.next < track.list.length) {
      for (let i = track.next; i < Math.min(track.list.length, track.next + PARALLEL); i++) if (!waiting.has(i)) { const job = this.piece(track.list, i, turn); job.catch(() => {}); waiting.set(i, job); }
      const data = await waiting.get(track.next);
      if (turn !== this.turn) return;
      const { group, first } = track.list[track.next];
      fs.writeFileSync(track.files[group], data, { flag: first ? 'w' : 'a' });
      waiting.delete(track.next);
      track.next++;
      this.done++;
      this.received += data.length;
      this.emit('updated', {}, 'progressing');
    }
  }

  async piece(list, i, turn) {
    const x = list[i];
    // Bagian pembuka (fMP4) ditulis sekali di awal, dan lagi kalau berganti.
    const head = x.map && (x.first || list[i - 1].map?.url !== x.map.url || list[i - 1].map?.range?.start !== x.map.range?.start) ? await this.get(x.map, turn) : null;
    const body = await this.get(x, turn);
    return head ? Buffer.concat([head, body]) : body;
  }

  async get({ url, range, key, number }, turn) {
    for (let tries = 1; ; tries++) {
      let mine = null;
      try {
        let data = await stream.bytes(this.ses, url, { page: this.s.page, cookies: this.s.cookies, limit: true, headers: range ? { Range: `bytes=${range.start}-${range.end - 1}` } : {}, onOpen: (r) => { mine = r; this.open.add(r); if (turn !== this.turn) r.abort(); } });
        if (range && data.length > range.end - range.start) data = data.subarray(range.start, range.end); // server mengabaikan Range
        return key ? this.decrypt(data, key, number) : data;
      } catch (err) {
        if (turn !== this.turn || tries >= TRIES) throw err;
        await new Promise((r) => setTimeout(r, 400 * 2 ** tries));
        if (turn !== this.turn) throw err;
      } finally { this.open.delete(mine); }
    }
  }

  // AES-128 biasa: kuncinya dibagikan server ke setiap penonton, bukan DRM.
  async decrypt(data, key, number) {
    if (!this.keys.has(key.url)) this.keys.set(key.url, key.url.startsWith('data:') ? Promise.resolve(Buffer.from(key.url.split(',')[1] || '', 'base64')) : stream.bytes(this.ses, key.url, { page: this.s.page, cookies: this.s.cookies, max: 1024 }));
    let secret;
    try { secret = await this.keys.get(key.url); } catch (err) { this.keys.delete(key.url); throw err; }
    const iv = Buffer.alloc(16);
    if (key.iv) Buffer.from(key.iv.replace(/^0x/i, '').padStart(32, '0'), 'hex').copy(iv); else iv.writeUInt32BE(number, 12);
    const d = crypto.createDecipheriv('aes-128-cbc', secret, iv);
    return Buffer.concat([d.update(data), d.final()]);
  }

  // Penyusunan di thread sendiri, supaya Cell tidak tersendat.
  async mux(turn) {
    const { path: target } = this.s;
    const out = `${target}.cellpart`;
    const files = Object.fromEntries(this.tracks.map((t) => [t.kind, t.files]));
    await new Promise((resolve, reject) => {
      const w = this.worker = new Worker(path.join(__dirname, 'media-mux.js'), { workerData: { ...files, out } });
      w.on('message', (m) => (m.ok ? resolve() : reject(Object.assign(new Error(m.error), { final: true }))));
      w.on('error', (err) => reject(Object.assign(err, { final: true })));
      w.on('exit', () => reject(new Error('penyusunan berhenti')));
    });
    this.worker = null;
    if (turn === this.turn) fs.renameSync(out, target);
  }
}

module.exports = { HlsDownload, parseMaster, parseMedia, read };
