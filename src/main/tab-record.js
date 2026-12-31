// Rekam tab jadi video (opsional, Pengaturan → Tampilan → Screenshot). Gambar & suara tab diambil Chromium langsung dari
// halamannya, jadi toolbar dan jendela lain tidak ikut, mikrofon hanya kalau dipilih. Perekamnya halaman Cell yang tidak ditampilkan; hasilnya
// ditulis sedikit demi sedikit ke folder unduhan supaya rekaman panjang tidak memenuhi memori. Satu rekaman pada satu waktu.
const { WebContentsView, session, app, screen, systemPreferences } = require('electron');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const settings = require('./settings');
const downloads = require('./downloads');
const { t, lang } = require('./i18n');

const PARTITION = 'cell-rekam'; // di memori saja
const MAX_SIDE = 2560;
const FPS = 30;
const events = new EventEmitter(); // 'changed'
let now = null; // { tabs, tab, wc, silent, mic, view, file, part, fd, size, startedAt, ephemeral }

const enabled = () => settings.get('tabRecord') === true;
const active = () => !!now;
const isTab = (tab) => !!now && now.tab === tab;
// Untuk toolbar jendela yang tabnya sedang direkam.
const state = (tabs) => (now && now.tabs === tabs ? { startedAt: now.startedAt, saving: !!now.stopping, silent: now.silent, mic: now.mic } : null);

function recorderSession() {
  const ses = session.fromPartition(PARTITION);
  // Hanya halaman perekam yang memakai session ini. enableLocalEcho: suara tab tetap terdengar selama direkam.
  ses.setDisplayMediaRequestHandler((_request, callback) => {
    const frame = now && !now.wc.isDestroyed() ? now.wc.mainFrame : null;
    try { callback(!frame ? null : now.silent ? { video: frame } : { video: frame, audio: frame, enableLocalEcho: true }); } catch { /* Electron melempar error saat ditolak */ }
  });
  return ses;
}

// Ukuran video: piksel layar sebenarnya, sisi terpanjang dibatasi, genap (syarat H.264).
function sizeOf(tabs, tab) {
  const { width, height } = tab.view.getBounds();
  const scale = screen.getDisplayMatching(tabs.win.getBounds()).scaleFactor || 1;
  const k = Math.min(scale, MAX_SIDE / Math.max(width, height, 1));
  const even = (n) => Math.max(2, Math.round((n * k) / 2) * 2);
  return { width: even(width), height: even(height) };
}

const micAllowed = async () => process.platform !== 'darwin' || systemPreferences.askForMediaAccess('microphone').catch(() => false);

// silent: videonya tanpa suara, tabnya sendiri tetap berbunyi seperti biasa. mic: suara mikrofon ikut direkam.
async function start(tabs, tab, { silent = settings.get('recordTabSound') === false, mic = settings.get('recordMic') === true } = {}) {
  if (now || !enabled()) return;
  const wc = tab.view.webContents;
  if (mic) {
    const allowed = await micAllowed(); // macOS bertanya sekali; tabnya bisa ditutup atau dikunci selagi menunggu
    if (now || tabs.win.isDestroyed() || wc.isDestroyed() || !tabs.canRecord(tab)) return;
    if (!allowed) { tabs.flash(t('Mikrofon belum diizinkan. Buka Pengaturan Sistem → Privasi & Keamanan → Mikrofon.'), true); return; }
  }
  const rec = now = { tabs, tab, wc, silent, mic, view: null, fd: null, size: 0, startedAt: Date.now(), ephemeral: !!tab.private };
  rec.gone = () => stop();
  wc.once('destroyed', rec.gone); // tab ditutup: yang sudah terekam disimpan
  try {
    const { width, height } = sizeOf(tabs, tab);
    rec.view = new WebContentsView({ webPreferences: { session: recorderSession(), preload: path.join(__dirname, '../preload/record.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const page = rec.view.webContents;
    page.ipc.on('rec:data', (_e, bytes) => write(rec, bytes));
    page.ipc.on('rec:end', () => finish(rec));
    page.on('render-process-gone', () => finish(rec));
    await page.loadFile(path.join(__dirname, '../renderer/record.html'));
    const mime = await page.executeJavaScript(`window.record(${JSON.stringify({ width, height, silent, mic, fps: FPS, bitrate: Math.round(width * height * FPS * 0.09) })})`, true);
    if (now !== rec) return;
    const ext = /mp4/.test(mime) ? 'mp4' : 'webm';
    rec.mime = `video/${ext}`;
    const stamp = new Date().toLocaleString(lang() === 'en' ? 'en-CA' : 'sv-SE', { hour12: false }).replace(/[/:]/g, '.').replace(',', '');
    const title = String(tab.title || '').replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim();
    rec.file = downloads.freeName(downloads.dirFor(`x.${ext}`, rec.mime), `${title || t('Rekaman')} ${stamp}.${ext}`);
    rec.part = `${rec.file}.part`;
    rec.fd = fs.openSync(rec.part, 'wx');
    rec.startedAt = Date.now();
    page.send('rec:go');
    if (rec.stopping) page.send('rec:stop'); // dihentikan selagi disiapkan
    events.emit('changed');
  } catch (err) {
    console.error('[rekam tab]', err?.message || err);
    cleanup(rec, true);
    if (!tabs.win.isDestroyed()) tabs.flash(t(/MIC_FAILED/.test(err?.message) ? 'Mikrofon tidak bisa dipakai. Periksa apakah sudah tersambung.' : 'Tab ini tidak bisa direkam'), true);
  }
}

function write(rec, bytes) {
  if (now !== rec || rec.fd === null) return;
  try { const b = Buffer.from(bytes); fs.writeSync(rec.fd, b); rec.size += b.length; } catch (err) {
    console.error('[rekam tab]', err.message); // misalnya disk penuh
    rec.failed = true;
    finish(rec);
  }
}

// Berhenti: halaman perekam mengirim sisa rekamannya dulu, lalu 'rec:end'.
function stop() {
  const rec = now;
  if (!rec || rec.stopping) return;
  rec.stopping = true;
  if (rec.view && !rec.view.webContents.isDestroyed()) rec.view.webContents.send('rec:stop');
  rec.timer = setTimeout(() => finish(rec), 5000); // tidak menjawab: simpan yang sudah ada
  events.emit('changed');
}

function cleanup(rec, discard) {
  if (now === rec) now = null;
  clearTimeout(rec.timer);
  if (!rec.wc.isDestroyed()) rec.wc.removeListener('destroyed', rec.gone);
  if (rec.fd !== null) { try { fs.closeSync(rec.fd); } catch { /* sudah tertutup */ } rec.fd = null; }
  if (discard && rec.part) fs.rmSync(rec.part, { force: true });
  if (rec.view && !rec.view.webContents.isDestroyed()) rec.view.webContents.close();
  events.emit('changed');
}

function finish(rec, { quiet = false } = {}) {
  if (now !== rec) return;
  const empty = !rec.size;
  cleanup(rec, empty);
  const { tabs } = rec;
  if (empty) { if (!quiet && !tabs.win.isDestroyed()) tabs.flash(t('Rekaman kosong, tidak ada yang disimpan'), true); return; }
  fs.renameSync(rec.part, rec.file);
  if (quiet) return;
  downloads.addSaved({ path: rec.file, url: '', mime: rec.mime, ephemeral: rec.ephemeral, title: t('Rekaman tersimpan'), size: rec.size });
  if (!tabs.win.isDestroyed()) tabs.flash(t(rec.failed ? 'Rekaman terhenti: tidak bisa menulis ke disk' : 'Rekaman tersimpan'), !!rec.failed);
}

// Cell ditutup selagi merekam: yang sudah tertulis tetap bisa diputar.
app.on('will-quit', () => { if (now) finish(now, { quiet: true }); });

// Tab privat yang terkunci tidak terus direkam.
function check(tabs) {
  if (now?.tabs === tabs && (tabs.locked || (tabs.privateLocked && now.tab.private))) stop();
}

// Tab yang direkam dipindah ke jendela lain: rekaman jalan terus, tandanya ikut pindah.
function moved(tab, tabs) { if (now?.tab === tab) now.tabs = tabs; }

const recordMethods = {
  canRecord(tab = this.active) {
    return enabled() && !!tab && !tab.internal && /^(https?|file):/.test(tab.url || '') && !this.locked && !(this.privateLocked && tab.private);
  },
  // Menu & ⌘K: berhenti, atau buka panel opsinya dulu (record-panel.js).
  toggleRecord() { if (now) stop(); else if (this.canRecord()) this.recordPanel?.show(); },
  startRecord() { if (this.canRecord()) start(this, this.active); },
};

module.exports = { enabled, active, isTab, state, start, stop, check, moved, events, recordMethods };
