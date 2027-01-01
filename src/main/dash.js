// Video DASH (.mpd): membaca daftar kualitas dan alamat potongannya. Pengunduhan dan penyusunannya sama dengan HLS (hls.js).
// Yang dibaca: SegmentTemplate (dengan atau tanpa SegmentTimeline), SegmentList, dan satu file utuh per kualitas (SegmentBase).

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, hex, dec, name) => (hex || dec ? String.fromCodePoint(Math.min(0x10ffff, parseInt(hex || dec, hex ? 16 : 10))) : ENTITY[name] ?? m));

// Pembaca XML kecil, cukup untuk MPD: { name, attrs, kids, text }. Awalan nama (mis. "mpd:") dibuang.
function parseXml(source) {
  const root = { name: '', attrs: {}, kids: [], text: '' };
  const stack = [root];
  const text = source.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>/g, '');
  for (const m of text.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g)) {
    const top = stack.at(-1);
    if (m[1] !== undefined) top.text += m[1];
    else if (m[6] !== undefined) top.text += plain(m[6]);
    else if (m[2]) { if (stack.length > 1) stack.pop(); }
    else {
      const node = { name: m[3].replace(/^.*:/, ''), attrs: {}, kids: [], text: '' };
      for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[a[1]] = plain(a[2] ?? a[3]);
      top.kids.push(node);
      if (!m[5]) stack.push(node);
    }
  }
  return root;
}
const all = (node, name) => node.kids.filter((k) => k.name === name);
const one = (node, name) => node.kids.find((k) => k.name === name) || null;

// PT1H2M3.5S -> detik
function seconds(v) {
  const m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(v || '');
  return m ? (m[1] || 0) * 86400 + (m[2] || 0) * 3600 + (m[3] || 0) * 60 + Number(m[4] || 0) : 0;
}
const range = (v) => { const m = /^(\d+)-(\d+)$/.exec(v || ''); return m ? { start: Number(m[1]), end: Number(m[2]) + 1 } : null; };
const fill = (template, values) => template.replace(/\$(\w*)(?:%0(\d+)d)?\$/g, (m, name, width) => (name === '' ? '$' : values[name] === undefined ? m : String(values[name]).padStart(Number(width) || 0, '0')));

const MAX_PIECES = 50_000; // daftar yang rusak tidak boleh menghabiskan memori

// Semua kualitas di satu periode: { kind, id, width, height, bandwidth, codecs, lang, main, locked, base, levels }
function representations(period, base) {
  const baseOf = (node, from) => { const b = one(node, 'BaseURL')?.text.trim(); return b ? new URL(b, from).href : from; };
  const periodBase = baseOf(period, base);
  return all(period, 'AdaptationSet').flatMap((set) => all(set, 'Representation').map((rep) => {
    const a = { ...set.attrs, ...rep.attrs };
    const kind = /^(video|audio)/.exec(a.contentType || a.mimeType || one(set, 'ContentComponent')?.attrs.contentType || '')?.[1] || null;
    return {
      kind, id: rep.attrs.id || '', width: Number(a.width) || 0, height: Number(a.height) || 0, bandwidth: Number(a.bandwidth) || 0, codecs: a.codecs || '', lang: a.lang || '',
      main: all(set, 'Role').some((r) => r.attrs.value === 'main'),
      // Trik putar cepat (gambar kecil per detik) bukan videonya.
      trick: [...all(set, 'EssentialProperty'), ...all(rep, 'EssentialProperty')].some((p) => /trickmode/.test(p.attrs.schemeIdUri || '')),
      locked: !!(one(set, 'ContentProtection') || one(rep, 'ContentProtection')),
      base: baseOf(rep, baseOf(set, periodBase)), levels: [period, set, rep],
    };
  })).filter((r) => r.kind && !r.trick);
}

// H.264 dan AAC didahulukan: paling luas didukung pemutar video.
const common = (r) => /^(avc|mp4a)/.test(r.codecs);
const byQuality = (a, b) => b.height - a.height || common(b) - common(a) || b.bandwidth - a.bandwidth;
// Suara: bahasa utama dulu, baru jenisnya. Tanda "main" bisa hanya dipasang di salah satu jenis.
function audios(reps) {
  const mine = reps.filter((r) => r.kind === 'audio');
  const lang = (mine.find((r) => r.main) || mine[0])?.lang;
  return mine.sort((a, b) => (b.lang === lang) - (a.lang === lang) || common(b) - common(a) || b.bandwidth - a.bandwidth);
}

function parse(text, base) {
  const mpd = one(parseXml(text), 'MPD');
  if (!mpd) throw new Error('bukan daftar DASH');
  const from = (() => { const b = one(mpd, 'BaseURL')?.text.trim(); return b ? new URL(b, base).href : base; })();
  const total = seconds(mpd.attrs.mediaPresentationDuration);
  const nodes = all(mpd, 'Period');
  let at = 0;
  const periods = nodes.map((node, i) => {
    const start = node.attrs.start ? seconds(node.attrs.start) : at;
    const until = nodes[i + 1]?.attrs.start ? seconds(nodes[i + 1].attrs.start) : total;
    const duration = seconds(node.attrs.duration) || Math.max(0, until - start);
    at = start + duration;
    return { duration, reps: representations(node, from) };
  }).filter((p) => p.reps.length);
  return { live: mpd.attrs.type === 'dynamic', duration: total || at, periods };
}

// Untuk menu: satu baris per tinggi gambar, dari yang terbesar.
function describe(text, base) {
  const { live, duration, periods } = parse(text, base);
  const reps = periods[0]?.reps || [];
  const videos = reps.filter((r) => r.kind === 'video').sort(byQuality);
  const audio = audios(reps)[0] || null;
  const qualities = videos.filter((v, i) => !v.height || videos.findIndex((x) => x.height === v.height) === i)
    .map((v) => ({ height: v.height, bandwidth: v.bandwidth + (audio?.bandwidth || 0), dash: { video: v.id, height: v.height, audio: audio?.id ?? null } }));
  return { live, duration, locked: periods.some((p) => p.reps.some((r) => r.locked)), qualities };
}

// Potongan satu kualitas: [{ url, range, map, optional }], atau [{ url, whole: true }] kalau berupa satu file utuh.
function pieces(rep, duration) {
  const inherit = (name) => { const found = rep.levels.map((n) => one(n, name)).filter(Boolean); return found.length ? { attrs: Object.assign({}, ...found.map((n) => n.attrs)), child: (k) => found.map((n) => one(n, k)).filter(Boolean).at(-1) || null, kids: found.at(-1).kids } : null; };
  const link = (uri) => new URL(uri, rep.base).href;
  const values = { RepresentationID: rep.id, Bandwidth: rep.bandwidth };
  const template = inherit('SegmentTemplate');
  const list = inherit('SegmentList');
  const source = template || list;
  if (!source) return [{ url: rep.base, whole: true }];
  const opening = source.child('Initialization');
  const map = template?.attrs.initialization ? { url: link(fill(template.attrs.initialization, values)), range: null }
    : opening ? { url: opening.attrs.sourceURL ? link(opening.attrs.sourceURL) : rep.base, range: range(opening.attrs.range) } : null;
  if (!template) return list.kids.filter((k) => k.name === 'SegmentURL').map((k) => ({ url: k.attrs.media ? link(k.attrs.media) : rep.base, range: range(k.attrs.mediaRange), map }));

  const a = template.attrs;
  if (!a.media) throw new Error('daftar DASH tanpa alamat potongan');
  const scale = Number(a.timescale) || 1;
  const first = a.startNumber === undefined ? 1 : Number(a.startNumber);
  const out = [];
  const add = (Number_, Time, optional) => {
    if (out.length >= MAX_PIECES) throw new Error('daftar DASH terlalu panjang');
    out.push({ url: link(fill(a.media, { ...values, Number: Number_, Time })), range: null, map, optional });
  };
  const timeline = template.child('SegmentTimeline');
  if (timeline) {
    const steps = all(timeline, 'S');
    const end = (Number(a.presentationTimeOffset) || 0) + duration * scale;
    let time = 0;
    steps.forEach((s, i) => {
      if (s.attrs.t !== undefined) time = Number(s.attrs.t);
      const d = Number(s.attrs.d);
      if (!(d > 0)) return;
      let count = Number(s.attrs.r || 0) + 1;
      if (count <= 0) count = Math.ceil(((steps[i + 1]?.attrs.t !== undefined ? Number(steps[i + 1].attrs.t) : end) - time) / d - 1e-6); // r="-1": sampai berikutnya atau habis
      for (let k = 0; k < count; k++) { add(first + out.length, time, false); time += d; }
    });
  } else {
    const d = Number(a.duration) / scale;
    if (!(d > 0) || !(duration > 0)) throw new Error('lama potongan DASH tidak diketahui');
    const count = a.endNumber ? Number(a.endNumber) - first + 1 : Math.ceil(duration / d - 1e-6);
    // Jumlahnya dihitung dari lama video yang dibulatkan, jadi potongan terakhir bisa saja tidak ada.
    for (let k = 0; k < count; k++) add(first + k, Math.round(k * d * scale), !a.endNumber && k === count - 1 && k > 0);
  }
  return out;
}

// Daftar potongan gambar dan suara untuk pilihan dari describe(). Tiap periode satu kelompok, karena waktunya mulai lagi.
function tracks(text, base, want) {
  const { live, periods } = parse(text, base);
  const out = [];
  for (const kind of ['video', 'audio']) {
    if (kind === 'audio' && want.audio === null) continue;
    const groups = periods.map((p) => {
      const mine = kind === 'video' ? p.reps.filter((r) => r.kind === kind).sort(byQuality) : audios(p.reps);
      const rep = mine.find((r) => r.id && r.id === want[kind]) || (kind === 'video' && mine.find((r) => r.height === want.height)) || mine[0];
      return rep ? pieces(rep, p.duration) : [];
    });
    if (groups.some((g) => g.length)) out.push({ kind, groups });
  }
  return { live, locked: periods.some((p) => p.reps.some((r) => r.locked)), tracks: out };
}

module.exports = { describe, tracks };
