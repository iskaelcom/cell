// "Hapus data saat Cell ditutup": bersihkan cookie & data situs, cache, riwayat, dan/atau daftar unduhan
// session biasa saat keluar. Situs yang dikecualikan tetap menyimpan cookie & datanya (tetap login).
const { app, session } = require('electron');
const settings = require('./settings');
const history = require('./history');
const downloads = require('./downloads');
const { site } = require('./site');

const KINDS = ['cookies', 'cache', 'history', 'downloads'];
// Penyimpanan selain cookie yang dihapus untuk situs yang tidak dikecualikan.
const STORAGES = ['localstorage', 'indexdb', 'websql', 'serviceworkers', 'cachestorage', 'filesystem', 'shadercache'];

const choices = () => ({ cookies: false, cache: false, history: false, downloads: false, ...(settings.get('clearOnExit') || {}) });
const keepList = () => settings.get('clearOnExitKeep') || [];
const anyChosen = () => KINDS.some((k) => choices()[k]);

const siteOfHost = (host) => site(String(host || '').replace(/^\./, '').toLowerCase());
const kept = (host, keep) => keep.includes(siteOfHost(host));

// visited: alamat dari riwayat, diambil sebelum riwayatnya ikut dihapus.
async function clearCookiesAndData(ses, visited) {
  const keep = keepList();
  if (!keep.length) {
    await ses.clearStorageData(); // tidak ada pengecualian: hapus semuanya
    return;
  }
  // Cookie: hapus satu per satu, kecuali milik situs yang dikecualikan.
  const cookies = await ses.cookies.get({});
  const origins = new Set();
  await Promise.all(cookies.map((c) => {
    const host = c.domain.replace(/^\./, '');
    origins.add(`https://${host}`);
    if (kept(host, keep)) return null;
    const url = `${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`;
    return ses.cookies.remove(url, c.name).catch(() => {});
  }));
  // Penyimpanan situs lain (localStorage, IndexedDB, …): per origin yang diketahui (cookie + riwayat).
  for (const url of visited) {
    try { origins.add(new URL(url).origin); } catch { /* abaikan */ }
  }
  for (const origin of origins) {
    let host;
    try { host = new URL(origin).hostname; } catch { continue; }
    if (kept(host, keep)) continue;
    await ses.clearStorageData({ origin, storages: STORAGES }).catch(() => {});
  }
}

// Jalankan pembersihan sesuai pilihan. Dipakai saat keluar dan oleh tombol "Hapus sekarang".
async function run() {
  const c = choices();
  const ses = session.defaultSession;
  const jobs = [];
  if (c.cookies) jobs.push(clearCookiesAndData(ses, history.search('', { limit: 5000 }).map((e) => e.url)));
  if (c.cache) jobs.push(ses.clearCache());
  if (c.history) { history.clear(); history.flush(); }      // langsung ke disk: Cell akan segera keluar
  if (c.downloads) { downloads.clear(); downloads.flush(); }
  await Promise.all(jobs);
  await ses.cookies.flushStore().catch(() => {});
}

// Riwayat dihapus saat keluar dan "Buka lagi tab terakhir" mati: alamat tab tidak perlu tertinggal di session.json.
// Tab yang disematkan tetap, karena memang dibuka lagi.
function trimSession() {
  if (!choices().history || settings.get('restoreSession')) return;
  const s = settings.read('session.json');
  if (!s) return;
  const keep = (s.pinned || []).filter((i) => s.urls?.[i]);
  settings.write('session.json', {
    urls: keep.map((i) => s.urls[i]), active: 0, pinned: keep.map((_i, n) => n),
    names: Object.fromEntries(keep.map((i, n) => [n, s.names?.[i]]).filter(([, v]) => v)), kept: keep.map((i, n) => (s.kept?.includes(i) ? n : -1)).filter((n) => n >= 0),
  });
}

// Saat Cell ditutup: tahan sebentar sampai pembersihan selesai (maksimal 5 detik), lalu keluar.
function install() {
  let done = false;
  app.on('will-quit', trimSession); // setelah semua jendela menyimpan sesinya
  app.on('before-quit', (e) => {
    if (e.defaultPrevented || done || !anyChosen()) return; // defaultPrevented: masih menunggu jawaban "belum disimpan"
    e.preventDefault();
    done = true;
    Promise.race([run(), new Promise((r) => setTimeout(r, 5000))])
      .catch(() => {})
      .finally(() => app.quit());
  });
}

module.exports = { KINDS, choices, keepList, run, install };
