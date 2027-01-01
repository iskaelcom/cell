// Unduhan dipecah (opsional, Pengaturan → Umum → Download): satu file diambil lewat beberapa permintaan sekaligus, tiap bagian
// ditulis langsung ke tempatnya di file .cellpart. Bagian yang selesai duluan mengambil separuh sisa bagian terpanjang.
// Bentuknya meniru DownloadItem Electron, jadi downloads.js memperlakukannya sama.
const { EventEmitter } = require('events');
const fs = require('fs');
const stream = require('./net-stream');

const WORKERS = 4;             // HTTP/1.1 hanya mengizinkan 6 koneksi per server; sisanya untuk halamannya
const MIN_SIZE = 10 * 1024 * 1024;
const MIN_STEAL = 4 * 1024 * 1024;
const TRIES = 5;

class Fatal extends Error {} // tidak ada gunanya diulang: file di server berganti, atau server menolak permintaan sebagian

const totalOf = (r) => Number(/^bytes \d+-\d+\/(\d+)$/i.exec(r.header('content-range') || '')?.[1]) || 0;
const strong = (tag) => (tag && !/^W\//.test(tag) ? tag : null);

class SplitDownload extends EventEmitter {
  // state: { urls, file, path, total, eTag, lastModified, parts: [{ at, end }], page, mime, startedAt }
  constructor(ses, state) {
    super();
    this.ses = ses;
    this.s = state;
    this.state = 'progressing';
    this.busy = new Set();  // bagian yang sedang diambil
    this.open = new Set();  // permintaan yang berjalan
    this.stop = new AbortController();
    this.turn = 0;          // naik setiap dijeda atau dilanjutkan
    this.settled = Promise.resolve();
    this.paused = true;
    this.broken = false;
    this.fd = null;
    this.working = 0;
  }

  // Boleh dipecah? Server harus menjawab permintaan 1 byte dengan file yang sama persis.
  static async check(ses, item, page) {
    const total = item.getTotalBytes();
    const urls = [...new Set([item.getURL(), item.getURLChain()[0]].filter(Boolean))]; // alamat akhir dulu; yang pertama kalau alamat akhir kedaluwarsa
    const r = await stream.open(ses, urls[0], { page, headers: { Range: 'bytes=0-0' } });
    const fits = r.status === 206 && totalOf(r) === total && !r.header('content-encoding')
      && (!item.getETag() || !r.header('etag') || item.getETag() === r.header('etag'));
    r.abort();
    return fits ? { urls, total, page, eTag: item.getETag() || null, lastModified: item.getLastModifiedTime() || null, mime: item.getMimeType() } : null;
  }

  static split(total, count) {
    const size = Math.ceil(total / count);
    return Array.from({ length: count }, (_x, i) => ({ at: i * size, end: Math.min(total, (i + 1) * size) })).filter((p) => p.at < p.end);
  }

  // ---- Sama seperti DownloadItem ----
  getURL() { return this.s.urls[0]; }
  getURLChain() { return this.s.urls; }
  getSavePath() { return this.s.path; }
  getMimeType() { return this.s.mime; }
  getTotalBytes() { return this.s.total; }
  getReceivedBytes() { return this.s.total - this.s.parts.reduce((n, p) => n + p.end - p.at, 0); }
  isPaused() { return this.paused; }
  canResume() { return this.state === 'progressing'; }
  getState() { return this.state; }
  // Untuk panel: berapa bagian yang sedang diambil.
  getConnections() { return this.s.single ? 0 : this.open.size; }
  snapshot() { return { ...this.s, parts: this.s.parts.filter((p) => p.at < p.end).map((p) => ({ ...p })) }; }

  pause() { this.halt(); this.paused = true; this.emit('updated', {}, 'progressing'); }

  halt() {
    this.turn++; this.stop.abort(); this.stop = new AbortController();
    for (const r of this.open) r.abort();
  }

  resume() {
    if (this.state !== 'progressing' || (!this.paused && !this.broken)) return;
    this.halt();
    this.paused = false;
    this.broken = false;
    const turn = this.turn;
    this.settled = this.settled.then(() => (turn === this.turn ? this.run(turn) : null)).catch((err) => this.fail(err, turn));
  }

  cancel() {
    if (this.state !== 'progressing') return;
    this.state = 'cancelled';
    this.halt();
    this.settled.finally(() => { this.dispose(true); this.emit('done', {}, 'cancelled'); });
  }

  // Cell ditutup: berhenti sekarang juga. Filenya ditinggal untuk dilanjutkan, kecuali discard.
  close({ discard = false } = {}) { this.state = 'interrupted'; this.halt(); this.dispose(discard); }

  dispose(discard) {
    if (this.fd !== null) { try { fs.closeSync(this.fd); } catch { /* sudah tertutup */ } this.fd = null; }
    if (discard) fs.rmSync(this.s.file, { force: true });
  }

  fail(err, turn) {
    if (turn !== this.turn || this.state !== 'progressing') return;
    this.halt();
    if (err instanceof Fatal) {
      this.state = 'interrupted';
      this.dispose(true);
      this.unsplittable = true;
      this.emit('done', {}, 'interrupted');
      return;
    }
    console.error('[unduhan dipecah]', err?.message || err);
    this.broken = true;
    this.emit('updated', {}, 'interrupted'); // bisa dilanjutkan
  }

  async run(turn) {
    const { s } = this;
    if (this.fd === null) {
      this.fd = fs.openSync(s.file, fs.existsSync(s.file) ? 'r+' : 'w+');
      if (fs.fstatSync(this.fd).size !== s.total) fs.ftruncateSync(this.fd, s.total);
    }
    this.emit('updated', {}, 'progressing');
    const jobs = Array.from({ length: Math.min(WORKERS, Math.max(1, s.parts.length, this.stealable() ? WORKERS : 1)) }, () => this.work(turn));
    const results = await Promise.allSettled(jobs);
    if (turn !== this.turn) return;
    const bad = results.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;
    if (s.parts.some((p) => p.at < p.end)) throw new Error('belum lengkap');
    fs.fsyncSync(this.fd);
    this.dispose(false);
    fs.renameSync(s.file, s.path);
    this.state = 'completed';
    this.emit('done', {}, 'completed');
  }

  stealable() { return !this.s.single && this.s.parts.some((p) => p.end - p.at > MIN_STEAL); }

  // Bagian berikutnya: yang belum dikerjakan, atau separuh belakang dari sisa terpanjang.
  next() {
    const idle = this.s.parts.find((p) => p.at < p.end && !this.busy.has(p));
    if (idle) return idle;
    if (this.s.single) return null;
    const longest = this.s.parts.reduce((a, b) => (b.end - b.at > (a ? a.end - a.at : MIN_STEAL) ? b : a), null);
    if (!longest) return null;
    const middle = longest.at + Math.ceil((longest.end - longest.at) / 2);
    const part = { at: middle, end: longest.end };
    longest.end = middle;
    this.s.parts.push(part);
    return part;
  }

  async work(turn) {
    this.working++;
    try {
      for (let part; turn === this.turn && (part = this.next());) {
        this.busy.add(part);
        try { if (!await this.finish(part, turn)) return; } finally { this.busy.delete(part); }
        this.s.parts = this.s.parts.filter((p) => p.at < p.end);
      }
    } finally { this.working--; }
  }

  // true: bagiannya selesai. false: pekerja ini mundur, bagiannya diteruskan pekerja lain.
  async finish(part, turn) {
    let tries = 0;
    while (part.at < part.end) {
      const before = part.at;
      try { await this.fetch(part, turn); } catch (err) {
        if (turn !== this.turn) return false;
        if (err instanceof Fatal || err.syscall) throw err; // syscall: disk penuh atau tidak bisa ditulisi
        if (err.status && this.working > 1) return false; // server menolak koneksi tambahan
        if ([401, 403, 404, 410].includes(err.status) && this.s.urls.length > 1) { this.s.urls = this.s.urls.slice(1); continue; }
        tries = part.at > before ? 1 : tries + 1;
        if (tries >= TRIES) { if (this.working > 1) return false; throw err; }
        await new Promise((r) => setTimeout(r, 500 * 2 ** tries));
      }
      if (turn !== this.turn) return false;
    }
    return true;
  }

  async fetch(part, turn) {
    const { s } = this;
    const headers = { Range: `bytes=${part.at}-${part.end - 1}` };
    const version = strong(s.eTag) || s.lastModified;
    if (version) headers['If-Range'] = version;
    const r = await stream.open(this.ses, s.urls[0], { page: s.page, headers, signal: this.stop.signal });
    if (turn !== this.turn) { r.abort(); return; }
    this.open.add(r);
    try {
      if (r.status === 200 || r.status === 416) throw new Fatal('file di server berganti');
      if (r.status !== 206) throw new stream.HttpError(r.status);
      if (totalOf(r) !== s.total || !new RegExp(`^bytes ${part.at}-`, 'i').test(r.header('content-range'))) throw new Fatal('jawaban tidak cocok');
      for await (const chunk of r.chunks()) {
        for (let i = 0; i < chunk.length;) {
          const size = Math.min(stream.slice(), chunk.length - i);
          await stream.take(size);
          if (turn !== this.turn) return;
          const n = Math.min(size, part.end - part.at); // ujungnya bisa maju kalau separuhnya diambil pekerja lain
          if (n <= 0) return;
          await new Promise((resolve, reject) => { fs.write(this.fd, chunk, i, n, part.at, (err, wrote) => (err ? reject(err) : wrote === n ? resolve() : reject(Object.assign(new Error('tidak tertulis penuh'), { syscall: 'write' })))); });
          part.at += n;
          i += n;
          if (turn !== this.turn) return;
          this.emit('updated', {}, 'progressing');
          if (part.at >= part.end) return;
        }
      }
    } finally { this.open.delete(r); r.abort(); }
  }
}

module.exports = { SplitDownload, MIN_SIZE, WORKERS };
