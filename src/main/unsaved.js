// Konfirmasi sebelum menutup tab, jendela, atau Cell kalau ada halaman dengan perubahan yang belum disimpan.
// Yang menentukan "belum disimpan" adalah situsnya sendiri lewat event beforeunload, seperti di Chrome. Tidak ada
// skrip atau timer yang berjalan sebelumnya: halaman baru ditanya saat mau ditutup.
const { dialog, powerMonitor } = require('electron');
const { t } = require('./i18n');

// Tanyai halaman tanpa menutupnya. Seperti browser lain: hanya kalau pengguna pernah mengklik/mengetik di sana.
const PROBE = `(() => {
  if (!navigator.userActivation?.hasBeenActive) return false;
  const e = document.createEvent('BeforeUnloadEvent');
  e.initEvent('beforeunload', false, true);
  window.dispatchEvent(e);
  return e.defaultPrevented || !!e.returnValue;
})()`;
const PROBE_TIMEOUT = 1000; // halaman macet: jangan sampai tab tidak bisa ditutup

async function isUnsaved(pane) {
  const wc = pane.view?.webContents;
  if (!wc || wc.isDestroyed() || pane.internal || pane.slept || pane.sleeping || !/^(https?|file):/.test(wc.getURL())) return false;
  const answers = wc.mainFrame.framesInSubtree.map((f) => f.executeJavaScript(PROBE).catch(() => false));
  let timer;
  const late = new Promise((r) => { timer = setTimeout(() => r([]), PROBE_TIMEOUT); });
  const result = await Promise.race([Promise.all(answers), late]);
  clearTimeout(timer);
  return result.includes(true);
}

async function unsavedOf(panes) {
  const flags = await Promise.all(panes.map((p) => isUnsaved(p).catch(() => false)));
  return panes.filter((_p, i) => flags[i]);
}

// true = boleh ditutup. what: 'tab' | 'window' | 'quit' | 'sleep' | 'workspace' | 'move'. masked: jangan tampilkan judul (jendela privat terkunci).
async function confirmClose(win, panes, what, masked = () => false, onDirty = null) {
  const dirty = await unsavedOf(panes);
  if (!dirty.length) return true;
  onDirty?.();
  const titles = dirty.filter((p) => !masked(p)).map((p) => `• ${String(p.title || p.url).slice(0, 70)}`);
  const list = titles.length > 5 ? [...titles.slice(0, 5), '…'] : titles;
  const opts = {
    type: 'warning', buttons: [t({ quit: 'Keluar', sleep: 'Tidurkan', workspace: 'Pindah', move: 'Pindahkan' }[what] || 'Tutup'), t('Batal')], defaultId: 1, cancelId: 1,
    message: t({ tab: dirty.length > 1 ? 'Tutup {n} tab yang belum disimpan?' : 'Tutup tab ini?', window: 'Tutup jendela ini?', quit: 'Keluar dari Cell?', sleep: 'Tidurkan tab ini?', workspace: 'Pindah workspace?', move: 'Pindahkan ke workspace lain?' }[what], { n: dirty.length }),
    detail: [t('Perubahan yang belum disimpan mungkin hilang.'), ...list].join('\n'),
  };
  const { response } = await (win && !win.isDestroyed() ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts));
  return response === 0;
}

// Mac dimatikan/dimulai ulang: jangan menahan prosesnya dengan pertanyaan.
let shuttingDown = false;
const watchShutdown = () => powerMonitor.on('shutdown', () => { shuttingDown = true; });

let quitApproved = false;
const skip = () => quitApproved || shuttingDown;
const masked = (tabs) => (p) => tabs.locked || (tabs.privateLocked && p.private);

// Tab ditutup oleh pengguna. close() dijalankan setelah disetujui; permintaan ganda untuk tab yang sama diabaikan.
const asking = new WeakSet();
async function closeTabs(tabs, panes, close, reveal, what = 'tab') {
  const fresh = panes.filter((p) => !asking.has(p));
  if (!fresh.length) return;
  fresh.forEach((p) => asking.add(p));
  try {
    // reveal: tab di belakang ditampilkan dulu supaya jelas tab mana yang ditanyakan
    if (await confirmClose(tabs.win, fresh, what, masked(tabs), reveal) && !tabs.win.isDestroyed()) close();
  } finally { fresh.forEach((p) => asking.delete(p)); }
}

// Dipasang di event 'close' jendela. Mengembalikan true kalau penutupannya ditahan dulu.
function guardWindow(tabs, e) {
  if (skip() || tabs.closeApproved || !tabs.panes.some((p) => !p.internal)) return false;
  e.preventDefault();
  if (tabs.closeAsking) return true;
  tabs.closeAsking = true;
  confirmClose(tabs.win, tabs.panes, 'window', masked(tabs)).then((ok) => {
    tabs.closeAsking = false;
    if (!ok || tabs.win.isDestroyed()) return;
    tabs.closeApproved = true;
    tabs.win.close();
  });
  return true;
}

// Dipasang di 'before-quit'. Mengembalikan true kalau keluarnya ditahan dulu.
let quitAsking = false;
function guardQuit(app, all, e) {
  const open = all.filter((x) => !x.closeApproved && !x.win.isDestroyed());
  if (skip() || !open.some((x) => x.panes.some((p) => !p.internal))) return false;
  e.preventDefault();
  if (quitAsking) return true;
  quitAsking = true;
  const owner = (p) => open.find((x) => x.panes.includes(p));
  const visible = open.filter((x) => x.win.isVisible());
  const parent = (visible.find((x) => x.win.isFocused()) || visible[0])?.win;
  confirmClose(parent, open.flatMap((x) => x.panes), 'quit', (p) => { const o = owner(p); return !o || masked(o)(p); }).then((ok) => {
    quitAsking = false;
    if (!ok) return;
    quitApproved = true;
    app.quit();
  });
  return true;
}

module.exports = { closeTabs, unsavedOf, guardWindow, guardQuit, watchShutdown };
