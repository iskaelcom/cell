// Hapus data situs ini: cookie & penyimpanan (localStorage, IndexedDB, service worker, cache) satu situs saja.
// "Situs" = domain utamanya beserta semua subdomain (mail.contoh.com → contoh.com), karena cookie login
// biasanya disimpan di domain utama. Berlaku di session tab itu (tab privat: sandbox-nya sendiri).
const { webContents } = require('electron');
const { getDomain } = require('tldts-experimental');

const STORAGES = ['cookies', 'localstorage', 'indexdb', 'websql', 'serviceworkers', 'cachestorage', 'filesystem', 'shadercache'];

function parse(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) && u.hostname ? u : null; } catch { return null; }
}

// Domain utama. Hosting bersama dipisah per pengguna (budi.github.io ≠ ani.github.io); IP & localhost apa adanya.
function siteOf(url) {
  const u = parse(url);
  return u && (getDomain(u.hostname, { allowPrivateDomains: true }) || u.hostname);
}

const belongs = (host, site) => host === site || host.endsWith('.' + site);

// Halaman yang sedang terbuka menyimpan salinan localStorage di memori, jadi kosongkan juga dari dalam halamannya.
// Mengembalikan alamat bingkai (frame) situs itu yang sedang terbuka.
async function clearOpenPages(ses, site) {
  const urls = [];
  const jobs = [];
  for (const wc of webContents.getAllWebContents()) {
    if (wc.isDestroyed() || wc.session !== ses) continue;
    for (const frame of wc.mainFrame?.framesInSubtree || []) {
      const u = parse(frame.url);
      if (!u || !belongs(u.hostname, site)) continue;
      urls.push(frame.url);
      jobs.push(frame.executeJavaScript('try { localStorage.clear(); sessionStorage.clear(); } catch {}').catch(() => {}));
    }
  }
  await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 1000))]); // halaman macet: jangan ditunggu terus
  return urls;
}

// visited: alamat dari riwayat, untuk menemukan subdomain & port lain yang mungkin menyimpan data.
async function clear(ses, url, visited = []) {
  const site = siteOf(url);
  if (!site) return null;
  const origins = new Set();
  const addHost = (host) => { origins.add(`https://${host}`); origins.add(`http://${host}`); };
  addHost(site);
  if (getDomain(site, { allowPrivateDomains: true })) addHost('www.' + site);
  for (const v of [url, ...visited, ...await clearOpenPages(ses, site)]) {
    const u = parse(v);
    if (u && belongs(u.hostname, site)) origins.add(u.origin); // origin menyertakan port (localhost:3000)
  }
  const cookies = await ses.cookies.get({}).catch(() => []);
  await Promise.all(cookies.map((c) => {
    const host = c.domain.replace(/^\./, '').toLowerCase();
    if (!belongs(host, site)) return null;
    addHost(host);
    return ses.cookies.remove(`${c.secure ? 'https' : 'http'}://${host}${c.path || '/'}`, c.name).catch(() => {});
  }));
  await Promise.all([...origins].map((origin) => ses.clearStorageData({ origin, storages: STORAGES }).catch(() => {})));
  return site;
}

module.exports = { siteOf, clear };
