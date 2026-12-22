// Kunci jendela & tab privat (opsional, Pengaturan → Privasi): setelah jendela tidak difokus
// (langsung saat pindah jendela, atau setelah 1–30 menit), isinya ditutup layar kunci sampai password Cell diketik.
// Yang disimpan hanya hash scrypt + salt, bukan password-nya.
const { WebContentsView, ipcMain } = require('electron');
const crypto = require('crypto');
const path = require('path');
const settings = require('./settings');
const { t } = require('./i18n');

const MODES = ['off', 'blur', '1', '5', '10', '15', '30'];
const mode = () => (MODES.includes(String(settings.get('privateLock'))) ? String(settings.get('privateLock')) : 'off');
const hasPassword = () => !!settings.get('privateLockHash')?.hash;

const hashOf = (password, salt) => crypto.scryptSync(String(password), Buffer.from(salt, 'hex'), 32).toString('hex');
function setPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  settings.set('privateLockHash', { salt, hash: hashOf(password, salt) });
}
function verify(password) {
  const h = settings.get('privateLockHash');
  if (!h?.hash) return false;
  const a = Buffer.from(hashOf(password, h.salt), 'hex');
  const b = Buffer.from(h.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function removePassword() {
  settings.set('privateLockHash', null);
  settings.set('privateLock', 'off');
}
// Kunci aktif hanya kalau mode dipilih DAN password sudah dibuat.
const active = () => mode() !== 'off' && hasPassword();

// Pasang ke setiap jendela. Jendela privat: seluruh isinya dikunci. Jendela biasa: hanya tab privatnya
// (halaman ditutup layar kunci, judul & alamatnya disembunyikan dari deretan tab).
function attach(tabs) {
  const win = tabs.win;
  let timer = null;
  const hasPrivate = () => tabs.privateWindow || tabs.panes.some((p) => p.private);
  win.on('blur', () => {
    clearTimeout(timer);
    if (!active() || isLocked(tabs) || !hasPrivate()) return;
    if (mode() === 'blur') lock(tabs);
    else timer = setTimeout(() => { if (!win.isDestroyed() && !win.isFocused() && hasPrivate()) lock(tabs); }, Number(mode()) * 60_000);
  });
  win.on('focus', () => {
    clearTimeout(timer);
    if (covers(tabs) && tabs.lockView) setImmediate(() => tabs.lockView?.webContents.focus());
  });
  win.on('closed', () => clearTimeout(timer));
  win.on('resize', () => sync(tabs));
}

const isLocked = (tabs) => !!(tabs.locked || tabs.privateLocked);
// Apakah yang sedang tampil harus ditutup layar kunci?
const covers = (tabs) => tabs.locked || (tabs.privateLocked && [tabs.activeStrip, tabs.activeStrip?.pane2].some((p) => p?.private));
// Shortcut menu diblokir kalau yang aktif sedang tertutup layar kunci.
const blocksInput = (tabs) => !!covers(tabs);

function ensureView(tabs) {
  if (tabs.lockView) return tabs.lockView;
  const view = new WebContentsView({
    webPreferences: { preload: path.join(__dirname, '../preload/lock.js'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  tabs.lockView = view;
  view.webContents.loadFile(path.join(__dirname, '../renderer/lock.html'), { hash: tabs.locked ? 'window' : 'tab' });
  // Fokus ke kolom password hanya kalau jendelanya sedang aktif: memberi fokus ke jendela di belakang
  // membuat macOS membawanya ke depan (padahal pengguna baru saja pindah ke jendela lain).
  view.webContents.once('did-finish-load', () => { if (covers(tabs) && tabs.win.isFocused()) view.webContents.focus(); });
  return view;
}

// Tampilkan/sembunyikan layar kunci sesuai tab yang tampil (dipanggil dari layout()).
function sync(tabs) {
  if (tabs.win.isDestroyed()) return;
  const children = tabs.win.contentView.children;
  if (!covers(tabs)) {
    if (tabs.lockView && children.includes(tabs.lockView)) tabs.win.contentView.removeChildView(tabs.lockView);
    return;
  }
  const view = ensureView(tabs);
  if (children[children.length - 1] !== view) {
    if (children.includes(view)) tabs.win.contentView.removeChildView(view);
    tabs.win.contentView.addChildView(view);
    if (!view.webContents.isLoading() && tabs.win.isFocused()) view.webContents.focus();
  }
  const { width, height } = tabs.win.getContentBounds();
  const y = tabs.locked ? 0 : tabs.toolbarHeight();
  view.setBounds({ x: 0, y, width, height: height - y });
}
const raise = sync;

function lock(tabs) {
  if (isLocked(tabs) || tabs.win.isDestroyed()) return;
  if (tabs.privateWindow) {
    tabs.locked = true;
    tabs.win.setTitle(`Cell — ${t('Privat')} — ${t('Terkunci')}`);
  } else {
    tabs.privateLocked = true;
    if (tabs.active?.private) tabs.win.setTitle('Cell'); // judul halaman privat jangan terlihat
  }
  tabs.panel?.hide(); tabs.downloadsPanel?.hide(); tabs.suggest?.hide(); tabs.find?.close();
  sync(tabs);
  tabs.emit(); // deretan tab: sembunyikan judul & alamat tab privat
}

function unlock(tabs) {
  const view = tabs.lockView;
  tabs.locked = false;
  tabs.privateLocked = false;
  tabs.lockView = null;
  if (view) {
    if (tabs.win.contentView.children.includes(view)) tabs.win.contentView.removeChildView(view);
    view.webContents.close();
  }
  tabs.setWindowTitle(tabs.active?.title);
  tabs.layout();
  tabs.emit();
  if (tabs.win.isFocused()) tabs.focusPage(); // jangan tarik jendela di belakang ke depan
}

// IPC dari layar kunci. findTabs(webContents) → TabManager pemilik layar kunci itu.
const failures = new WeakMap(); // tabs → { count, until }
function registerLockIpc(findTabs, closeAllPrivate) {
  ipcMain.handle('lock:try', (e, password) => {
    const tabs = findTabs(e.sender);
    if (!tabs || !isLocked(tabs)) return { ok: false };
    const f = failures.get(tabs) || { count: 0, until: 0 };
    if (Date.now() < f.until) return { ok: false, wait: Math.ceil((f.until - Date.now()) / 1000) };
    if (verify(password)) { failures.delete(tabs); unlock(tabs); return { ok: true }; }
    f.count += 1;
    if (f.count >= 5) { f.until = Date.now() + 30_000; f.count = 0; } // 5x salah: tunggu 30 detik
    failures.set(tabs, f);
    return { ok: false, wait: f.until > Date.now() ? 30 : 0 };
  });
  // "Tutup jendela/tab privat" tanpa membuka kunci.
  ipcMain.handle('lock:close', (e) => {
    const tabs = findTabs(e.sender);
    if (!tabs || !isLocked(tabs)) return;
    if (tabs.privateWindow) tabs.win.close();
    else { closePrivateTabs(tabs); unlock(tabs); }
  });
}

function closePrivateTabs(tabs) {
  for (const strip of [...tabs.tabs]) {
    if (strip.pane2?.private && !strip.private) tabs.closePane(strip, 2);
    else if (strip.private && strip.pane2 && !strip.pane2.private) tabs.closePane(strip, 1);
    else if (strip.private) tabs.close(strip.id);
  }
}

function forgot(closeAllPrivate) {
  closeAllPrivate?.();
  removePassword();
}

module.exports = { MODES, mode, hasPassword, setPassword, verify, removePassword, attach, raise, sync, isLocked, blocksInput, unlock, closePrivateTabs, forgot, registerLockIpc };
