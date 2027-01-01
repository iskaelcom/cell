// Kunci jendela & tab privat (opsional, Pengaturan → Privasi): setelah jendela tidak difokus
// (langsung saat pindah jendela, atau setelah 1–30 menit), isinya ditutup layar kunci sampai password Cell diketik.
// Yang disimpan hanya hash scrypt + salt, bukan password-nya.
const { WebContentsView, ipcMain, powerMonitor, BrowserWindow, nativeTheme } = require('electron');
const { EventEmitter } = require('events');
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

// ---- Pemicu tambahan (opsional, perlu password): Mac dikunci/tidur, Mac diam N menit, ⌘; ----
const IDLE_CHOICES = [0, 1, 3, 5, 10, 15, 30];
const onScreenLock = () => hasPassword() && settings.get('privateLockScreen') === true;
const idleMinutes = () => (hasPassword() && IDLE_CHOICES.includes(Number(settings.get('privateLockIdle'))) ? Number(settings.get('privateLockIdle')) : 0);
const attached = new Set(); // semua TabManager (untuk mengunci semua jendela sekaligus)
const hasPrivateIn = (tabs) => !tabs.win.isDestroyed() && (tabs.privateWindow || tabs.panes.some((p) => p.private));

// "Sedang menonton": pengguna sendiri menahan kunci-saat-diam (video, presentasi). Maksimal 4 jam,
// dan tetap terkunci kalau Mac dikunci/tidur atau ⌘; ditekan.
const WATCH_MAX = 4 * 60 * 60_000;
let watchingUntil = 0;
const watching = () => Date.now() < watchingUntil;
function setWatching(on) {
  watchingUntil = on ? Date.now() + WATCH_MAX : 0;
  for (const tabs of attached) tabs.emit();
}

// Kunci semua jendela yang punya isi privat. Mengembalikan jumlah jendela yang dikunci.
function lockAll() {
  let n = 0;
  for (const tabs of attached) if (hasPrivateIn(tabs) && !isLocked(tabs)) { lock(tabs); n++; }
  if (watching()) setWatching(false);
  return n;
}

// ---- ⌘; bertahap: tekan pertama mengunci, tekan kedua menyembunyikan yang terkunci ----
// Jendela privat disembunyikan sepenuhnya (tidak di layar, Mission Control, maupun menu Jendela);
// tab privat di jendela biasa dihilangkan dari deretan tab. Munculkan lagi hanya lewat Pengaturan → Privasi.
const events = new EventEmitter();
const privateStrips = (tabs) => tabs.tabs.filter((s) => s.private);

function lockOrHide() {
  const open = [...attached].filter((tabs) => hasPrivateIn(tabs) && !isLocked(tabs));
  if (open.length) { lockAll(); return 'locked'; }
  let hidden = 0;
  for (const tabs of attached) {
    if (tabs.win.isDestroyed() || !isLocked(tabs)) continue;
    if (tabs.privateWindow) {
      if (tabs.win.isVisible()) { tabs.hiddenByLock = true; tabs.win.hide(); hidden++; }
    } else {
      const strips = privateStrips(tabs).filter((s) => !s.lockHidden);
      if (strips.length) { strips.forEach((s) => { s.lockHidden = true; }); tabs.leaveHiddenStrips(); hidden++; }
    }
  }
  if (!hidden) return 'none';
  // Jendela yang tadi aktif ikut tersembunyi: pindahkan fokus ke jendela Cell lain yang masih tampil.
  if (!BrowserWindow.getFocusedWindow()) [...attached].find((tabs) => !tabs.win.isDestroyed() && tabs.win.isVisible())?.win.focus();
  events.emit('changed');
  return 'hidden';
}

function hiddenCount() {
  let windows = 0, tabsN = 0;
  for (const tabs of attached) {
    if (tabs.win.isDestroyed()) continue;
    if (tabs.hiddenByLock) windows++;
    tabsN += tabs.tabs.filter((s) => s.lockHidden).length;
  }
  return { windows, tabs: tabsN };
}

// Pengaturan → Privasi → "Tampilkan": jendela & tab muncul lagi, tetap terkunci.
function revealHidden() {
  const front = BrowserWindow.getFocusedWindow(); // jendela Pengaturan: tetap di depan
  const windows = [];
  for (const tabs of attached) {
    if (tabs.win.isDestroyed()) continue;
    if (tabs.hiddenByLock) { tabs.hiddenByLock = false; windows.push(tabs); }
    if (tabs.tabs.some((s) => s.lockHidden)) { tabs.tabs.forEach((s) => { s.lockHidden = false; }); tabs.emit(); }
  }
  // Satu per satu, tanpa merebut fokus: beberapa jendela yang muncul serentak di paling depan membuat macOS
  // menggambar setengah jadi. Layar kunci digambar dulu sebelum jendelanya tampil.
  windows.forEach((tabs, i) => setTimeout(() => {
    if (tabs.win.isDestroyed()) return;
    sync(tabs);
    tabs.lockView?.webContents.invalidate();
    tabs.win.showInactive();
    if (front && !front.isDestroyed()) front.moveTop();
    setTimeout(() => {
      if (tabs.win.isDestroyed()) return;
      tabs.lockView?.webContents.invalidate();
      tabs.win.webContents.invalidate();
    }, 50);
  }, i * 120));
  events.emit('changed');
}

// Status untuk toolbar: tombol "sedang menonton" hanya kalau kunci-saat-diam aktif & jendela punya isi privat.
function watchState(tabs) {
  if (!idleMinutes() || !hasPrivateIn(tabs) || isLocked(tabs)) return null;
  return { on: watching(), minutes: idleMinutes() };
}

let idleTimer = null;
// Cek waktu diam sistem tiap 15 detik, hanya selama kunci-saat-diam aktif dan ada isi privat terbuka.
function syncIdleWatch() {
  const need = idleMinutes() > 0 && [...attached].some(hasPrivateIn);
  if (need && !idleTimer) {
    idleTimer = setInterval(() => {
      const min = idleMinutes();
      if (!min || ![...attached].some(hasPrivateIn)) { clearInterval(idleTimer); idleTimer = null; return; }
      if (watching()) return;
      if (powerMonitor.getSystemIdleTime() >= min * 60) lockAll();
    }, 15_000);
  } else if (!need && idleTimer) { clearInterval(idleTimer); idleTimer = null; }
  if (!need && watching()) watchingUntil = 0;
}

let powerHooked = false;
function hookPower() {
  if (powerHooked) return;
  powerHooked = true;
  const onLock = () => { if (onScreenLock()) lockAll(); };
  powerMonitor.on('lock-screen', onLock); // ⌃⌘Q, layar kunci macOS
  powerMonitor.on('suspend', onLock); // tidur / laptop ditutup
}

// Pasang ke setiap jendela. Jendela privat: seluruh isinya dikunci. Jendela biasa: hanya tab privatnya
// (halaman ditutup layar kunci, judul & alamatnya disembunyikan dari deretan tab).
function attach(tabs) {
  const win = tabs.win;
  let timer = null;
  attached.add(tabs);
  hookPower();
  win.on('closed', () => { attached.delete(tabs); syncIdleWatch(); });
  const hasPrivate = () => tabs.privateWindow || tabs.panes.some((p) => p.private);
  // Jendela popup dari tab privat (misalnya login) dihitung sebagai bagian jendela ini: pindah ke sana bukan "pergi".
  const popups = (tabs.privatePopups = new Set());
  const away = () => !win.isDestroyed() && !win.isFocused() && ![...popups].some((p) => !p.isDestroyed() && p.isFocused());
  const left = () => {
    clearTimeout(timer);
    if (win.isDestroyed() || !active() || isLocked(tabs) || !hasPrivate()) return;
    const check = () => { if (away() && hasPrivate()) lock(tabs); };
    if (mode() !== 'blur') timer = setTimeout(check, Number(mode()) * 60_000);
    else if (popups.size || Date.now() - (tabs.popupOpenedAt || 0) < 1000) timer = setTimeout(check, 250); // fokusnya baru berpindah
    else lock(tabs);
  };
  tabs.lockTimer = { left, back: () => clearTimeout(timer) };
  win.on('blur', left);
  win.on('closed', () => closePopups(tabs));
  win.on('focus', () => {
    clearTimeout(timer);
    if (covers(tabs) && tabs.lockView) setImmediate(() => tabs.lockView?.webContents.focus());
  });
  win.on('closed', () => clearTimeout(timer));
  win.on('resize', () => sync(tabs));
}

// Popup dari tab privat: disembunyikan dan dibisukan selama terkunci, ditutup bersama jendela privatnya.
function watchPopup(tabs, popup) {
  tabs.privatePopups.add(popup);
  popup.on('closed', () => tabs.privatePopups.delete(popup));
  popup.on('blur', () => tabs.lockTimer.left());
  popup.on('focus', () => tabs.lockTimer.back());
  if (isLocked(tabs)) hidePopup(popup);
}
function hidePopup(popup) {
  const wc = popup.webContents;
  wc.setAudioMuted(true);
  for (const f of wc.mainFrame.framesInSubtree) f.executeJavaScript(PAUSE_MEDIA).catch(() => {});
  popup.hide();
}
const openPopups = (tabs) => [...tabs.privatePopups].filter((p) => !p.isDestroyed());
const closePopups = (tabs) => openPopups(tabs).forEach((p) => p.destroy());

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
  view.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#f5f5f7'); // padat sejak awal: tidak ada yang tembus saat dimuat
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
  tabs.panel?.hide(); tabs.downloadsPanel?.hide(); tabs.suggest?.hide(); tabs.find?.close(); tabs.peek?.close(); tabs.qrPanel?.hide(); tabs.recordPanel?.hide(); tabs.memoryPanel?.hide(); tabs.notesPanel?.hide(); tabs.passwordPanel?.hide(); require('./ask').cancelFor(tabs.win);
  silencePrivate(tabs);
  tabs.syncFloats?.(); // potongan privat yang melayang ikut disembunyikan
  openPopups(tabs).forEach(hidePopup);
  // Halaman privat disembunyikan, bukan hanya ditutup layar kunci: tidak ada yang bisa tembus saat
  // layar kunci belum tergambar (misalnya sesaat setelah jendela tersembunyi dimunculkan lagi).
  for (const p of tabs.panes) if (p.private || tabs.privateWindow) p.view.setVisible(false);
  sync(tabs);
  tabs.emit(); // deretan tab: sembunyikan judul & alamat tab privat
}

// Terkunci: semua video & audio di halaman privat dijeda dan dibisukan (termasuk Picture-in-Picture).
// Dibuka lagi: suara kembali, tapi video tidak diputar otomatis.
const PAUSE_MEDIA = `(() => {
  for (const m of document.querySelectorAll('video, audio')) { try { m.pause(); } catch {} }
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
})()`;
function silencePrivate(tabs) {
  for (const p of tabs.panes) {
    if (!p.private || p.slept) continue;
    const wc = p.view.webContents;
    if (wc.isDestroyed()) continue;
    if (!wc.isAudioMuted()) { wc.setAudioMuted(true); p.lockMuted = true; }
    tabs.stopReading(p); // suara "Bacakan" tidak ikut dibisukan oleh Chromium
    // Semua frame (video sering ada di iframe, misalnya embed YouTube).
    for (const f of wc.mainFrame.framesInSubtree) f.executeJavaScript(PAUSE_MEDIA).catch(() => {});
  }
}
function unsilencePrivate(tabs) {
  for (const p of tabs.panes) {
    if (!p.lockMuted) continue;
    p.lockMuted = false;
    if (!p.view.webContents.isDestroyed()) p.view.webContents.setAudioMuted(false);
  }
}

function unlock(tabs) {
  unsilencePrivate(tabs);
  for (const p of openPopups(tabs)) { p.webContents.setAudioMuted(false); p.showInactive(); }
  for (const p of tabs.panes) p.view.setVisible(true);
  const view = tabs.lockView;
  tabs.locked = false;
  tabs.privateLocked = false;
  tabs.lockView = null;
  if (view) {
    if (tabs.win.contentView.children.includes(view)) tabs.win.contentView.removeChildView(view);
    view.webContents.close();
  }
  tabs.setWindowTitle(tabs.active?.title);
  tabs.syncFloats?.();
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
    if (tabs.privateWindow) { tabs.closeApproved = true; tabs.win.close(); }
    else { closePrivateTabs(tabs); unlock(tabs); }
  });
}

function closePrivateTabs(tabs) {
  closePopups(tabs);
  for (const strip of [...tabs.tabs]) {
    if (strip.pane2?.private && !strip.private) tabs.closePane(strip, 2);
    else if (strip.private && strip.pane2 && !strip.pane2.private) tabs.closePane(strip, 1);
    else if (strip.private) tabs.close(strip.id, { keepWindow: true }); // jendela biasa tetap ada walau isinya tinggal tab privat
  }
}

function forgot(closeAllPrivate) {
  closeAllPrivate?.();
  removePassword();
}

module.exports = { watchPopup, events, lockOrHide, hiddenCount, revealHidden, IDLE_CHOICES, idleMinutes, lockAll, watchState, setWatching, watching, syncIdleWatch, MODES, mode, hasPassword, setPassword, verify, removePassword, attach, raise, sync, isLocked, blocksInput, unlock, closePrivateTabs, forgot, registerLockIpc };
