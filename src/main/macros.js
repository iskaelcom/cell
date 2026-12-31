// Macro (opsional, Pengaturan → Macro): rekam klik, ketikan & alamat di satu tab, lalu putar ulang.
// Ringan: tidak ada skrip di halaman, timer, atau menu selama fitur mati. Perekam hanya disuntikkan ke
// tab yang sedang direkam/diputar, lalu dilepas lagi. Semua tersimpan di macros.json, tidak dikirim ke mana pun.
const { EventEmitter } = require('events');
const settings = require('./settings');
const popups = require('./popups');
const { t } = require('./i18n');

const FILE = 'macros.json';
const WORLD = 1003; // dunia terisolasi: skrip perekam tidak terlihat oleh skrip situs
const events = new EventEmitter();

const enabled = () => settings.get('macros') === true;
let list = null;
const all = () => {
  if (!list) { const saved = settings.read(FILE); list = Array.isArray(saved) ? saved : []; }
  return list;
};
const save = () => { settings.write(FILE, all()); events.emit('changed'); };
const find = (id) => all().find((m) => m.id === id);

// ---- Skrip perekam (berjalan di halaman, dunia terisolasi) ----
// Setiap langkah langsung dikirim lewat console.debug bertoken acak (diterima main process seketika,
// sebelum halaman sempat pindah). Token baru per rekaman, jadi situs tidak bisa menyisipkan langkah palsu.
const RECORDER = (token) => `(() => {
  if (window.__cellMacro) return;
  const q = window.__cellMacro = { push: (step) => console.debug(${JSON.stringify(token)} + JSON.stringify(step)) };
  const unique = (s) => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
  const goodId = (id) => id && !/\\d{4,}|^[a-f0-9-]{16,}$/i.test(id);
  const sel = (el) => {
    if (goodId(el.id) && unique('#' + CSS.escape(el.id))) return '#' + CSS.escape(el.id);
    const tag = el.tagName.toLowerCase();
    for (const a of ['name', 'aria-label', 'placeholder', 'data-testid', 'title']) {
      const v = el.getAttribute(a);
      if (v) { const s = tag + '[' + a + '="' + CSS.escape(v) + '"]'; if (unique(s)) return s; }
    }
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && n !== document.body) {
      if (goodId(n.id) && n !== el) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let i = 1, s = n;
      while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      parts.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
      n = n.parentElement;
    }
    if (!parts.length) return 'body';
    return (n === document.body ? 'body > ' : '') + parts.join(' > ');
  };
  const label = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 40);
  const isField = (el) => el && el.matches && (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=image]), textarea, select') || el.isContentEditable);
  const typed = (el) => {
    const secret = el.type === 'password';
    q.push({ type: 'type', sel: sel(el), value: secret ? '' : (el.isContentEditable ? el.innerText : el.value), secret });
  };
  let enterAt = 0;
  const onClick = (e) => {
    if (!e.isTrusted) return;
    // Enter di formulir memicu "klik" tombol kirim: itu bagian dari langkah Enter, bukan klik sendiri.
    if (Date.now() - enterAt < 150 && e.target.closest('button, input[type=submit], input[type=image]')) return;
    const el = e.target.closest('a, button, label, summary, [role=button], [role=link], [role=tab], [role=menuitem], [onclick], input') || e.target;
    if (isField(el)) return;
    q.push({ type: 'click', sel: sel(el), text: label(el) });
  };
  const onChange = (e) => { if (e.isTrusted && isField(e.target)) typed(e.target); };
  const onKey = (e) => {
    if (!e.isTrusted || e.key !== 'Enter' || !isField(e.target) || e.target.tagName === 'TEXTAREA') return;
    typed(e.target);
    enterAt = Date.now();
    q.push({ type: 'key', sel: sel(e.target), key: 'Enter' });
  };
  window.__cellMacroSel = sel;
  addEventListener('click', onClick, true);
  addEventListener('change', onChange, true);
  addEventListener('keydown', onKey, true);
  window.__cellMacroStop = () => {
    removeEventListener('click', onClick, true);
    removeEventListener('change', onChange, true);
    removeEventListener('keydown', onKey, true);
    delete window.__cellMacro;
  };
})()`;

// Jalankan satu langkah di halaman: 'ok', atau 'missing' kalau elemennya belum ada.
const ACT = (step) => `((s) => {
  let el = null;
  try { el = document.querySelector(s.sel); } catch {}
  if (!el && s.text) el = [...document.querySelectorAll('a, button, label, summary, [role=button], [role=link], [role=tab], [role=menuitem], input[type=submit]')]
    .find((e) => (e.innerText || e.value || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 40) === s.text);
  if (!el) return 'missing';
  el.scrollIntoView({ block: 'center' });
  if (s.type === 'extract') return { v: (el.matches('input, textarea, select') ? el.value : el.innerText).trim() };
  if (s.type === 'click') { el.click(); return 'ok'; }
  el.focus();
  if (s.type === 'type') {
    if (el.isContentEditable) el.innerText = s.value;
    else {
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, s.value);
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return 'ok';
})(${JSON.stringify(step)})`;

const run = (wc, code) => wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]).catch(() => null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Merekam ----
let rec = null; // { tabs, tab, wc, steps, off }

function recording(tabs) {
  return !!rec && (!tabs || rec.tabs === tabs);
}

function push(step) {
  if (!rec) return;
  const s = rec.steps;
  // Ketikan berurutan di kolom yang sama: cukup yang terakhir. Enter + change ganda: abaikan duplikat.
  if (step.type === 'type') {
    const last = s.at(-1);
    if (last?.type === 'type' && last.sel === step.sel) { s[s.length - 1] = step; return; }
    // Kolom yang sama dengan isi yang sama sejak halaman terakhir dibuka: tidak perlu diketik ulang.
    for (let i = s.length - 1; i >= 0 && s[i].type !== 'goto'; i--) {
      if (s[i].type === 'type' && s[i].sel === step.sel) { if (s[i].value === step.value) return; break; }
    }
  }
  if (step.type === 'goto' && s.at(-1)?.type === 'goto' && s.at(-1).url === step.url) return;
  s.push(step);
}


function startRecording(tabs) {
  const tab = tabs.active;
  if (rec || playing) return;
  if (!tab || tab.internal || !/^https?:/.test(tab.url || '')) { tabs.flash(t('Buka sebuah situs dulu untuk mulai merekam'), true); return; }
  if (tab.private) { tabs.flash(t('Macro tidak bisa direkam di tab privat'), true); return; }
  const wc = tab.view.webContents;
  const token = '__cellMacro' + require('crypto').randomBytes(8).toString('hex') + ':';
  const inject = () => run(wc, RECORDER(token));
  const onConsole = (e) => {
    const message = e?.message;
    if (typeof message !== 'string' || !message.startsWith(token)) return;
    try { push(JSON.parse(message.slice(token.length))); } catch { /* abaikan */ }
  };
  rec = { tabs, tab, wc, steps: [{ type: 'goto', url: tab.url }] };
  wc.on('dom-ready', inject);
  wc.on('console-message', onConsole);
  const gone = () => stopRecording(false);
  wc.once('destroyed', gone);
  rec.off = () => { wc.off('dom-ready', inject); wc.off('console-message', onConsole); wc.off('destroyed', gone); };
  inject();
  events.emit('changed');
}

// Klik kanan saat merekam → "Ambil teks ini": simpan teks elemen di titik itu ke sebuah kolom CSV.
async function addExtract(wc, x, y) {
  if (!rec || rec.wc !== wc) return;
  const got = await run(wc, `(() => {
    const el = document.elementFromPoint(${Math.round(x)}, ${Math.round(y)});
    if (!el || !window.__cellMacroSel || el === document.body || el === document.documentElement) return null;
    return { sel: window.__cellMacroSel(el), sample: (el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 60) };
  })()`);
  if (!got?.sel) { rec.tabs.flash(t('Klik kanan tepat di teks yang ingin diambil'), true); return; }
  const n = rec.steps.filter((s) => s.type === 'extract').length + 1;
  push({ type: 'extract', sel: got.sel, col: `data${n}`, sample: got.sample });
  rec.tabs.flash(t('Diambil ke kolom {col}', { col: `data${n}` }));
  events.emit('progress');
}

const uses = (tab) => [rec, playing].some((x) => x && x.wc === tab.view.webContents);
const recordingIn = (wc) => !!rec && rec.wc === wc;

// Alamat yang diketik di toolbar saat merekam.
function typedUrl(tabs, url) {
  if (rec && rec.tabs === tabs && rec.tab === tabs.active) push({ type: 'goto', url });
}

async function stopRecording(keep = true) {
  if (!rec) return null;
  const r = rec;
  if (!r.wc.isDestroyed()) run(r.wc, 'window.__cellMacroStop && window.__cellMacroStop()');
  r.off();
  rec = null;
  let saved = null;
  if (keep && r.steps.length > 1) {
    let host = '';
    try { host = new URL(r.steps[0].url).hostname.replace(/^www\./, ''); } catch {}
    saved = { id: Date.now().toString(36), name: host || t('Macro baru'), steps: r.steps, createdAt: Date.now() };
    all().push(saved);
    save();
    r.tabs.flash(t('Macro disimpan: {name}', { name: saved.name }));
  } else {
    if (keep) r.tabs.flash(t('Belum ada langkah yang direkam'), true);
    events.emit('changed');
  }
  return saved;
}

// ---- Memutar ----
let playing = null; // { tabs, wc, macro, index, total, row, rows, paused, resume, stop }
const lastRuns = {}; // hasil putaran CSV terakhir per macro: { ok, failed: [{ row, error }], headers, file }

// Jeda yang langsung berakhir kalau macro dihentikan.
async function nap(ms) {
  const end = Date.now() + ms;
  while (!playing.stop && Date.now() < end) await sleep(Math.min(200, end - Date.now()));
}

function waitLoad(wc, ms = 20000) {
  return new Promise((resolve) => {
    if (!wc.isLoading()) return resolve();
    const done = () => { clearTimeout(timer); wc.off('did-stop-loading', done); resolve(); };
    const timer = setTimeout(done, ms);
    wc.on('did-stop-loading', done);
  });
}

// {{kolom}} → isi baris CSV (kolom tak dikenal dibiarkan apa adanya).
const fill = (text, vars) => (vars ? String(text).replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, k) => (k in vars ? vars[k] : m)) : text);
const columnsOf = (macro) => [...new Set(macro.steps.flatMap((s) => [...String(s.value || s.url || '').matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map((m) => m[1])))];

// Captcha yang terlihat & belum diselesaikan (reCAPTCHA, hCaptcha, Cloudflare Turnstile).
const CAPTCHA = `(() => {
  const big = (e) => { const r = e.getBoundingClientRect(); return r.width > 60 && r.height > 60 && getComputedStyle(e).visibility !== 'hidden'; };
  const frames = [...document.querySelectorAll('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="challenges.cloudflare"], iframe[title*="captcha" i]')].filter(big);
  if (!frames.length) return false;
  const answered = [...document.querySelectorAll('textarea[name="g-recaptcha-response"], textarea[name="h-captcha-response"], input[name="cf-turnstile-response"]')].some((e) => e.value);
  return !answered;
})()`;

// Tunggu pengguna menekan "Lanjutkan" (atau menghentikan macro).
function pause(reason) {
  playing.paused = reason;
  events.emit('progress');
  return new Promise((resolve) => { playing.resume = resolve; });
}

function resume() {
  if (!playing?.resume) return;
  const r = playing.resume;
  playing.resume = null;
  playing.paused = null;
  events.emit('progress');
  r();
}

// Satu putaran macro (satu baris CSV kalau ada). Melempar Error kalau ada langkah yang gagal.
async function runOnce(wc, macro, vars) {
  const got = {}; // hasil langkah Ambil: { kolom: teks }
  let checked = null; // halaman yang captcha-nya sudah ditangani pengguna
  for (let i = 0; i < macro.steps.length; i++) {
    if (playing.stop || wc.isDestroyed()) return got;
    playing.index = i;
    events.emit('progress');
    const s = { ...macro.steps[i] };
    if (s.type === 'goto') {
      const url = fill(s.url, vars);
      if (wc.getURL() !== url || i === 0) { wc.loadURL(url).catch(() => {}); await sleep(100); await waitLoad(wc); }
      continue;
    }
    if (s.type === 'wait') { await nap(Math.min(Number(s.ms) || 1000, 60000)); continue; }
    if (s.type === 'type' && s.secret && !s.value) continue; // kata sandi tidak direkam
    if (s.type === 'type') s.value = fill(s.value, vars);
    // Captcha: jeda sampai pengguna menyelesaikannya lalu menekan "Lanjutkan".
    if (checked !== wc.getURL() && (await run(wc, CAPTCHA)) === true) {
      wc.focus();
      await pause('captcha');
      if (playing.stop) return got;
      checked = wc.getURL();
    }
    // Tunggu elemennya muncul (maksimal 10 detik), lalu jalankan.
    let result = null;
    for (let tries = 0; tries < 40 && !playing.stop; tries++) {
      if (s.type === 'click') popups.grant(wc);
      result = await run(wc, ACT(s));
      if (result === 'ok') break;
      if (result && typeof result === 'object') { got[s.col] = String(result.v ?? ''); result = 'ok'; break; }
      await sleep(250);
    }
    if (playing.stop) return got;
    if (result !== 'ok') throw new Error(t('Langkah {n} gagal: elemen tidak ditemukan', { n: i + 1 }));
    // Enter: kirim tombol sungguhan supaya formulir & skrip situs bereaksi seperti biasa.
    if (s.type === 'key') {
      wc.focus(); // tombol sungguhan hanya sampai ke halaman yang sedang fokus
      await sleep(30);
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' });
      wc.sendInputEvent({ type: 'char', keyCode: '\r' });
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' });
    }
    if (s.type === 'extract') continue; // hanya membaca, tidak perlu menunggu halaman
    await sleep(350);
    await waitLoad(wc);
  }
  return got;
}

// csv: { rows: [{kolom: isi}], headers, file, delay (detik) } → ulangi macro untuk setiap baris.
async function play(tabs, id, csv = null) {
  const macro = find(id);
  if (!macro || rec || playing) return;
  let tab = tabs.active;
  const first = macro.steps.find((s) => s.type === 'goto')?.url;
  if (!tab || tab.internal) tab = tabs.create(csv ? undefined : first || undefined);
  const wc = tab.view.webContents;
  const rows = csv ? csv.rows : [null];
  playing = { tabs, wc, macro, index: 0, total: macro.steps.length, row: 0, rows: csv ? rows.length : 0, paused: null, resume: null, stop: false };
  const current = playing;
  const gone = () => { if (playing === current) { current.stop = true; resume(); } };
  wc.once('destroyed', gone); // tab ditutup, juga saat dijeda
  events.emit('changed');
  events.emit('progress');
  const failed = [];
  const results = []; // baris CSV keluaran: isi baris masukan + kolom hasil Ambil
  const outCols = macro.steps.filter((s) => s.type === 'extract').map((s) => s.col);
  let ok = 0;
  for (let r = 0; r < rows.length; r++) {
    if (playing.stop || wc.isDestroyed()) break;
    playing.row = r;
    try {
      const got = await runOnce(wc, macro, rows[r]);
      if (!playing.stop) ok++;
      if (outCols.length && Object.keys(got).length) results.push({ ...(rows[r] || {}), ...got });
    } catch (e) {
      failed.push({ row: rows[r], line: r + 2, error: e.message });
      if (!csv) break;
    }
    if (csv && r < rows.length - 1 && !playing.stop) await nap(Math.max(0, Math.min(Number(csv.delay) || 0, 600)) * 1000);
  }
  const stopped = playing.stop;
  if (!wc.isDestroyed()) wc.off('destroyed', gone);
  playing = null;
  if (csv || results.length) {
    const inCols = csv ? csv.headers : [];
    lastRuns[id] = { ok, failed, headers: inCols, file: csv?.file || '', stopped, at: Date.now(), results, resultHeaders: [...inCols, ...outCols.filter((c) => !inCols.includes(c))] };
  }
  events.emit('changed');
  events.emit('progress');
  if (tabs.win.isDestroyed()) return;
  if (!csv) {
    if (failed.length) tabs.flash(failed[0].error, true);
    else if (results.length) tabs.flash(t('Macro selesai · hasil bisa disimpan ke CSV'));
    else tabs.flash(stopped ? t('Macro dihentikan') : t('Macro selesai: {name}', { name: macro.name }));
  } else {
    const msg = t('{ok} berhasil, {fail} gagal', { ok, fail: failed.length }) + (stopped ? ' · ' + t('dihentikan') : '');
    tabs.flash(msg, failed.length > 0 || stopped);
  }
}

function stopPlaying() {
  if (!playing) return;
  playing.stop = true;
  resume(); // sedang dijeda: lepaskan supaya putaran bisa berhenti
}

// Status untuk toolbar jendela ini.
function state(tabs) {
  if (rec && rec.tabs === tabs) return { recording: true, steps: rec.steps.length };
  if (playing && playing.tabs === tabs) return { playing: true, index: playing.index + 1, total: playing.total, row: playing.row + 1, rows: playing.rows, paused: playing.paused };
  return null;
}

// ---- CSV ----
// Pengurai CSV sederhana (RFC 4180): tanda kutip, koma/titik koma di dalam kutip, baris baru di dalam kutip.
function parseCsv(text) {
  text = String(text).replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ';' : ',';
  const out = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((v) => v !== '')) out.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v !== '')) out.push(row);
  const headers = (out.shift() || []).map((h) => h.trim());
  const rows = out.map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
  return { headers, rows, sep };
}

function toCsv(headers, rows) {
  const esc = (v) => (/[",;\n\r]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
  return [headers.map(esc).join(','), ...rows.map((r) => headers.map((h) => esc(r[h] ?? '')).join(','))].join('\n') + '\n';
}

function resultsCsv(id) {
  const run = lastRuns[id];
  if (!run?.results?.length) return null;
  const { safe } = require('./table-csv'); // teks dari situs jangan sampai dijalankan Excel sebagai rumus
  return toCsv(run.resultHeaders, run.results.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safe(String(v ?? ''))]))));
}

// Macro terakhir yang punya hasil (untuk menu "Simpan Hasil Macro ke CSV…").
function latestResults() {
  return Object.entries(lastRuns).filter(([, r]) => r.results?.length).sort((a, b) => b[1].at - a[1].at)[0]?.[0] || null;
}

function failedCsv(id) {
  const run = lastRuns[id];
  if (!run?.failed.length) return null;
  const headers = [...run.headers, 'error'];
  return toCsv(headers, run.failed.map((f) => ({ ...f.row, error: f.error })));
}

// Situs sebuah macro (dari alamat Buka pertama) — untuk pengelompokan & ekspor per situs.
function siteOf(macro) {
  const url = macro.steps.find((s) => s.type === 'goto')?.url || '';
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ---- Impor & ekspor (berbagi macro lewat file .json) ----
const STEP_TYPES = ['goto', 'click', 'type', 'key', 'wait', 'extract'];
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

// Kata sandi tidak pernah ikut diekspor.
function exportData(ids) {
  const chosen = ids?.length ? all().filter((m) => ids.includes(m.id)) : all();
  return {
    cell: 'macros', version: 1,
    macros: chosen.map((m) => ({ name: m.name, steps: m.steps.map((s) => (s.secret ? { ...s, value: '' } : s)) })),
  };
}

// File dari luar: hanya bentuk langkah yang dikenal, nilai dipotong, alamat harus http(s) atau {{kolom}}.
function importData(data) {
  const src = Array.isArray(data?.macros) ? data.macros : null;
  if (data?.cell !== 'macros' || !src) throw new Error(t('Bukan file macro Cell'));
  let n = 0;
  for (const m of src.slice(0, 200)) {
    const steps = cleanSteps(m?.steps);
    if (!steps.length) continue;
    all().push({ id: Date.now().toString(36) + n, name: str(m.name, 60) || t('Macro baru'), steps, createdAt: Date.now() });
    n++;
  }
  if (n) save();
  return n;
}

// Backup Cell: semua macro tanpa isi kolom kata sandi.
const backup = () => all().map((m) => ({ id: m.id, createdAt: m.createdAt, ...exportData([m.id]).macros[0] }));

// Isi macros.json dari backup. Kata sandi langkah yang sama di perangkat ini tetap dipakai.
function fromBackup(saved) {
  return saved.map((m, i) => {
    const mine = find(m?.id);
    const steps = cleanSteps(m?.steps);
    steps.forEach((s, j) => {
      const old = mine?.steps[j];
      if (s.secret && !s.value && old?.secret && old.sel === s.sel) s.value = old.value;
    });
    return { id: /^[a-z0-9]{1,40}$/i.test(m?.id) ? m.id : Date.now().toString(36) + i, name: str(m?.name, 60) || t('Macro baru'), steps, createdAt: Number(m?.createdAt) || Date.now() };
  }).filter((m) => m.steps.length);
}

function cleanSteps(steps) {
  return (Array.isArray(steps) ? steps : []).slice(0, 500).map((s) => {
    if (!STEP_TYPES.includes(s?.type)) return null;
    if (s.type === 'goto') return /^(https?:\/\/|\{\{)/.test(s.url || '') ? { type: 'goto', url: str(s.url, 2000) } : null;
    if (s.type === 'wait') return { type: 'wait', ms: Math.min(Math.max(Number(s.ms) || 1000, 100), 60000) };
    const step = { type: s.type, sel: str(s.sel, 1000) };
    if (!step.sel) return null;
    if (s.type === 'click') step.text = str(s.text, 40);
    if (s.type === 'type') { step.value = str(s.value, 5000); step.secret = !!s.secret; }
    if (s.type === 'key') step.key = 'Enter';
    if (s.type === 'extract') { step.col = str(s.col, 40).replace(/[{}\n\r,;"]/g, '') || 'data'; step.sample = str(s.sample, 60); }
    return step;
  }).filter(Boolean);
}

// ---- Kelola (Pengaturan) ----
function rename(id, name) {
  const m = find(id);
  if (m) { m.name = String(name).trim().slice(0, 60) || m.name; save(); }
}

function remove(id) {
  list = all().filter((m) => m.id !== id);
  save();
}

// Ubah langkah: hanya nilai yang aman diedit (alamat, teks ketikan, lama jeda) & hapus/tambah jeda.
function editStep(id, index, change) {
  const m = find(id);
  const s = m?.steps[index];
  if (!s) return;
  if (change === 'delete') m.steps.splice(index, 1);
  else if (change === 'addWait') m.steps.splice(index + 1, 0, { type: 'wait', ms: 1000 });
  else if (change && typeof change === 'object') {
    if (s.type === 'goto' && /^(https?:\/\/|\{\{)/.test(change.url || '')) s.url = String(change.url).slice(0, 2000);
    if (s.type === 'type' && typeof change.value === 'string') s.value = change.value.slice(0, 5000);
    if (s.type === 'extract' && typeof change.col === 'string' && change.col.trim()) s.col = change.col.trim().replace(/[{}\n\r,;"]/g, '').slice(0, 40) || s.col;
    if (s.type === 'wait' && Number(change.ms) > 0) s.ms = Math.min(Math.round(Number(change.ms)), 60000);
  }
  if (!m.steps.length) { remove(id); return; }
  save();
}

module.exports = { uses, events, enabled, list: all, recording, startRecording, stopRecording, typedUrl, play, stopPlaying, resume, state, rename, remove, editStep, isPlaying: () => !!playing, isPaused: () => !!playing?.paused, exportData, importData, backup, fromBackup, parseCsv, toCsv, addExtract, recordingIn, resultsCsv, latestResults, siteOf, columnsOf, lastRun: (id) => lastRuns[id] || null, failedCsv };
