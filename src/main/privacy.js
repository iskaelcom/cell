// Pengaturan privasi: flag Chromium, user-agent, cookie pihak ketiga, dan izin situs.
// Download ada di downloads.js.
// Pemblokir iklan ada di adblock.js.
const { app, dialog, Notification, shell, webContents } = require('electron');
const fs = require('fs');
const path = require('path');

// Harus dipanggil sebelum app 'ready'.
function applySwitches() {
  const off = [
    'dns-prefetch-disable',          // tanpa prefetch DNS
    'no-pings',                      // abaikan <a ping>
    'disable-domain-reliability',    // tanpa laporan keandalan ke Google
    'disable-background-networking', // tanpa request latar belakang
    'disable-breakpad',              // tanpa crash reporter
    'disable-component-update',
  ];
  off.forEach((s) => app.commandLine.appendSwitch(s));
  app.commandLine.appendSwitch('disable-features',
    'NetworkPrediction,OptimizationHints,MediaRouter,AutofillServerCommunication,InterestFeedContentSuggestions');
  app.commandLine.appendSwitch('enable-features', 'HttpsUpgrades');
}

const proxy = require('./proxy');

// Alamat IP lewat WebRTC (opsional): situs hanya melihat alamat dari jalur internet utama (VPN kalau menyala),
// bukan alamat dari semua sambungan jaringan. Panggilan video tetap bisa.
// Selama proxy Cell dipakai, WebRTC tidak boleh keluar di luar proxy.
const webrtcPolicy = () => (proxy.active() ? 'disable_non_proxied_udp' : settings.get('hideWebrtcIp') === true ? 'default_public_interface_only' : 'default');
function applyWebrtc() {
  for (const wc of webContents.getAllWebContents()) if (!wc.isDestroyed() && wc.getWebRTCIPHandlingPolicy() !== webrtcPolicy()) wc.setWebRTCIPHandlingPolicy(webrtcPolicy());
}
app.on('web-contents-created', (_e, wc) => { if (webrtcPolicy() !== 'default') wc.setWebRTCIPHandlingPolicy(webrtcPolicy()); });

// Hapus token "Electron/x" dan nama aplikasi supaya UA sama dengan Chrome biasa.
const cleanUA = (ua) => ua.replace(/\s(Electron|cell-browser|Cell)\/\S+/g, '');

// Login Google menolak browser berbasis Electron ("This browser or app may not be secure"),
// walaupun UA-nya sudah bersih. Cara yang umum dipakai aplikasi Electron lain: di halaman login
// Google saja, menyamar sebagai Firefox (Google tidak memeriksa client hints Chromium untuk Firefox).
const GOOGLE_LOGIN = new Set(['accounts.google.com', 'accounts.youtube.com']);
const FIREFOX_UA = process.platform === 'win32'
  ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0'
  : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0';
const isGoogleLogin = (url) => { try { return GOOGLE_LOGIN.has(new URL(url).hostname); } catch { return false; } };
// UA yang dipakai webContents untuk sebuah URL (supaya navigator.userAgent ikut cocok).
const uaFor = (url, ses) => (isGoogleLogin(url) ? FIREFOX_UA : cleanUA(ses.getUserAgent()));

const { site } = require('./site');
const permissions = require('./permissions');
const mediaUse = require('./media-use');
const { t } = require('./i18n');

const ALWAYS_ALLOW = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);

function setupSession(ses, getWindow) {
  ses.setUserAgent(cleanUA(ses.getUserAgent()));

  // Cookie pihak ketiga: jangan kirim cookie ke situs yang berbeda dari halaman utama.
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    const headers = d.requestHeaders;
    if (isGoogleLogin(d.url)) {
      headers['User-Agent'] = FIREFOX_UA;
      for (const k of Object.keys(headers)) if (/^sec-ch-ua/i.test(k)) delete headers[k];
    }
    if (d.resourceType !== 'mainFrame' && headers.Cookie) {
      try {
        const top = d.webContents?.getURL();
        if (top && site(new URL(d.url).hostname) !== site(new URL(top).hostname)) delete headers.Cookie;
      } catch { /* URL tidak valid: biarkan */ }
    }
    cb({ requestHeaders: headers });
  });

  // Izin situs: keputusan per situs (lihat permissions.js). Kalau belum diputuskan, tanya pengguna.
  const originOf = (u) => { try { return new URL(u).origin; } catch { return null; } };
  const { BrowserWindow } = require('electron');

  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    if (ALWAYS_ALLOW.has(permission)) return callback(true);
    const types = permissions.typesFor(permission, details);
    const origin = originOf(details.requestingUrl || wc.getURL());
    if (!types || !origin) return callback(false);
    const decision = permissions.decide(origin, types, ses);
    const answer = (allowed) => { if (allowed && permission === 'media') mediaUse.watch(wc); callback(allowed); };
    if (decision !== 'ask') return answer(decision === 'allow');
    const what = types.map((tp) => t(permissions.LABELS[tp]).toLowerCase()).join(' & ');
    const parent = BrowserWindow.fromWebContents(wc) || getWindow();
    const { response, checkboxChecked } = await dialog.showMessageBox(parent, {
      type: 'question',
      buttons: [t('Izinkan'), t('Tolak')],
      defaultId: 1,
      cancelId: 1,
      message: t('{host} ingin mengakses {what}.', { host: new URL(origin).host, what }),
      detail: t('Bisa diubah kapan saja di Pengaturan → Privasi → Izin situs.'),
      checkboxLabel: t('Ingat pilihan ini'),
      checkboxChecked: true,
    });
    const allowed = response === 0;
    if (checkboxChecked) for (const tp of types) permissions.set(origin, tp, allowed ? 'allow' : 'deny', ses);
    answer(allowed);
  });

  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin, details) => {
    if (ALWAYS_ALLOW.has(permission)) return true;
    const types = permissions.typesFor(permission, details);
    const origin = originOf(requestingOrigin);
    return !!types && !!origin && permissions.decide(origin, types, ses) === 'allow';
  });

}

// DNS over HTTPS. Dipanggil saat start dan setiap kali pengaturannya diubah.
const settings = require('./settings');
function dohServer() {
  if (settings.get('dohProvider') === 'custom') {
    const url = String(settings.get('dohCustom') || '').trim();
    return /^https:\/\/[^\s]+$/i.test(url) ? url : null;
  }
  return (settings.DOH_PROVIDERS[settings.get('dohProvider')] || settings.DOH_PROVIDERS.cloudflare).url;
}

function applyDoh() {
  const mode = ['off', 'auto', 'secure'].includes(settings.get('dohMode')) ? settings.get('dohMode') : 'auto';
  const server = dohServer();
  const secureDnsMode = mode === 'off' || !server ? 'off' : mode === 'secure' ? 'secure' : 'automatic';
  app.configureHostResolver({
    enableBuiltInResolver: true,
    secureDnsMode,
    secureDnsServers: secureDnsMode === 'off' ? [] : [server],
  });
  return { mode: secureDnsMode, server };
}

// Session privat: partition tanpa "persist:" = hanya di memori, tidak ada yang ditulis ke disk.
// Setiap sandbox privat punya partition sendiri (lihat sandboxes.js).
const prepared = new Set();
function preparePrivateSession(partition, getWindow, extras) {
  const { session } = require('electron');
  const ses = session.fromPartition(partition);
  if (!prepared.has(partition)) {
    prepared.add(partition);
    proxy.apply(ses);
    setupSession(ses, getWindow);
    extras?.(ses);
  }
  return ses;
}

// Hapus semua cookie, cache, login, dan penyimpanan situs sebuah sandbox privat.
async function clearPrivatePartition(partition) {
  const { session } = require('electron');
  const ses = session.fromPartition(partition);
  await Promise.all([ses.clearStorageData(), ses.clearCache(), ses.clearAuthCache()]).catch(() => {});
}

module.exports = { applySwitches, cleanUA, uaFor, setupSession, applyDoh, applyWebrtc, preparePrivateSession, clearPrivatePartition };
