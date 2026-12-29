// Kamera & mikrofon yang sedang dipakai halaman. Electron tidak memberi tahu soal ini, jadi getUserMedia dibungkus:
// track yang masih hidup dicatat di halamannya sendiri. Selama belum ada izin kamera/mikrofon yang diberikan,
// tidak ada yang diperiksa; setelah diberikan, halamannya ditanya tiap detik sampai semuanya berhenti.
const { ipcMain, webFrameMain } = require('electron');
const { randomBytes } = require('crypto');
const { EventEmitter } = require('events');

const events = new EventEmitter(); // 'changed' (webContents)
const KEY = `c${randomBytes(9).toString('hex')}`; // nama event rahasia, berganti tiap Cell dibuka
const IDLE_TICKS = 30; // detik menunggu setelah izin diberikan (kamera bisa lama menyala)

const HOOK = `(() => {
  const P = globalThis.MediaDevices?.prototype;
  const policy = document.featurePolicy;
  if (!P?.getUserMedia || (policy && !policy.allowsFeature('camera') && !policy.allowsFeature('microphone'))) return;
  const seen = new WeakSet();
  let refs = [];
  // Dihentikan dari Cell: situs yang langsung meminta lagi sendiri ditolak, sampai pengguna menekan sesuatu di halamannya.
  let stoppedAt = 0;
  let inputAt = 0;
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, (e) => { if (e.isTrusted) inputAt = performance.now(); }, { capture: true, passive: true });
  const refused = () => {
    if (stoppedAt && inputAt > stoppedAt && performance.now() - inputAt < 5000) stoppedAt = 0;
    return stoppedAt ? new DOMException('Permission denied', 'NotAllowedError') : null;
  };
  const add = (track) => { if (!seen.has(track)) { seen.add(track); refs.push(new WeakRef(track)); } };
  const addAll = (stream) => { for (const track of stream.getTracks()) add(track); };
  const wrap = (proto, name, after) => {
    if (proto?.[name]) proto[name] = new Proxy(proto[name], { apply(fn, self, args) { const out = Reflect.apply(fn, self, args); after(out, self); return out; } });
  };
  P.getUserMedia = new Proxy(P.getUserMedia, { apply(fn, self, args) {
    const no = refused();
    if (no) return Promise.reject(no);
    const promise = Reflect.apply(fn, self, args);
    promise.then(addAll, () => {});
    return promise;
  } });
  wrap(MediaStreamTrack.prototype, 'clone', (copy, track) => { if (seen.has(track)) add(copy); });
  wrap(MediaStream.prototype, 'clone', (copy, stream) => { if (stream.getTracks().some((x) => seen.has(x))) addAll(copy); });
  for (const name of ['webkitGetUserMedia', 'getUserMedia']) {
    const proto = globalThis.Navigator?.prototype;
    if (proto?.[name]) proto[name] = new Proxy(proto[name], { apply(fn, self, [what, ok, fail]) {
      const no = refused();
      if (no) { if (typeof fail === 'function') setTimeout(fail, 0, no); return undefined; }
      return Reflect.apply(fn, self, [what, typeof ok === 'function' ? (stream) => { addAll(stream); ok(stream); } : ok, fail]);
    } });
  }
  addEventListener(${JSON.stringify(KEY)}, (e) => {
    e.stopImmediatePropagation();
    const live = refs.map((r) => r.deref()).filter((x) => x?.readyState === 'live');
    refs = refs.filter((r) => r.deref()?.readyState === 'live');
    if (e.detail.stop) {
      if (live.length) stoppedAt = performance.now();
      for (const track of live) { track.stop(); track.dispatchEvent(new Event('ended')); } // situsnya ikut tahu
      return;
    }
    // Track yang dimatikan situs (enabled = false, misalnya mute di Meet) hanya berisi senyap atau gambar hitam:
    // dipegang (held), tapi tidak dianggap sedang dipakai.
    for (const track of live) { e.detail.held = true; if (track.enabled) e.detail[track.kind] = true; }
  }, true);
})()`;
const ask = (detail) => `(() => { const d = ${detail}; dispatchEvent(new CustomEvent(${JSON.stringify(KEY)}, { detail: d })); return d; })()`;

// Halaman utama: dipasang preload/page.js sebelum skrip situs berjalan. Iframe: begitu dokumennya siap.
ipcMain.on('page:mediaHook', (e) => { e.returnValue = HOOK; });
function hookFrames(wc) {
  wc.on('did-frame-navigate', (_e, url, _code, _status, isMainFrame, processId, routingId) => {
    if (isMainFrame || !/^(https:|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url)) return;
    webFrameMain.fromId(processId, routingId)?.executeJavaScript(HOOK).catch(() => {});
  });
}

const watched = new Map(); // webContents → { timer, idle, busy, camera, microphone }

async function read(wc, code) {
  const answers = wc.mainFrame.framesInSubtree.map((f) => f.executeJavaScript(code).catch(() => null));
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => r(null), 1500); }); // halaman macet (misalnya alert)
  const all = await Promise.race([Promise.all(answers), late]);
  clearTimeout(timer);
  return all;
}

async function tick(wc) {
  const w = watched.get(wc);
  if (!w || w.busy) return;
  if (wc.isDestroyed()) { forget(wc); return; }
  w.busy = true;
  const all = await read(wc, ask('{}'));
  w.busy = false;
  if (watched.get(wc) !== w || !all) return;
  const camera = all.some((x) => x?.video);
  const microphone = all.some((x) => x?.audio);
  const changed = camera !== w.camera || microphone !== w.microphone;
  const held = all.some((x) => x?.held);
  Object.assign(w, { camera, microphone, held });
  w.idle = held ? 0 : w.idle + 1;
  if (changed) events.emit('changed', wc);
  if (w.idle > IDLE_TICKS) forget(wc);
}

function forget(wc) {
  const w = watched.get(wc);
  if (!w) return;
  clearInterval(w.timer);
  watched.delete(wc);
  if (w.camera || w.microphone) events.emit('changed', wc);
}

// Izin kamera/mikrofon baru saja diberikan ke halaman ini.
function watch(wc) {
  if (!wc || wc.isDestroyed()) return;
  const now = watched.get(wc);
  if (now) { now.idle = 0; return; }
  watched.set(wc, { timer: setInterval(() => tick(wc), 1000), idle: 0, busy: false, camera: false, microphone: false });
  wc.once('destroyed', () => forget(wc));
}

// { camera, microphone } atau null kalau tidak ada yang dipakai.
function state(wc) {
  const w = watched.get(wc);
  return w && (w.camera || w.microphone) ? { camera: w.camera, microphone: w.microphone } : null;
}

// Kamera/mikrofon masih dipegang halaman ini, walau sedang di-mute.
const holds = (wc) => !!watched.get(wc)?.held;

async function stop(wc) {
  if (!watched.has(wc)) return;
  await read(wc, ask('{ stop: true }'));
  await tick(wc);
}

module.exports = { events, hookFrames, watch, state, holds, stop, refresh: tick };
