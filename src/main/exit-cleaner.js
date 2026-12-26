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

async function clearCookiesAndData(ses) {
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
  for (const e of history.search('', { limit: 5000 })) {
    try { origins.add(new URL(e.url).origin); } catch { /* abaikan */ }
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
  if (c.cookies) jobs.push(clearCookiesAndData(ses));
  if (c.cache) jobs.push(ses.clearCache());
  if (c.history) { history.clear(); history.flush(); }      // langsung ke disk: Cell akan segera keluar
  if (c.downloads) { downloads.clear(); downloads.flush(); }
  await Promise.all(jobs);
  await ses.cookies.flushStore().catch(() => {});
}

// Saat Cell ditutup: tahan sebentar sampai pembersihan selesai (maksimal 5 detik), lalu keluar.
function install() {
  let done = false;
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
