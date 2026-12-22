// Pengaturan privasi: flag Chromium, user-agent, cookie pihak ketiga, dan izin situs.
// Download ada di downloads.js.
// Pemblokir iklan ada di adblock.js.
const { app, dialog, Notification, shell } = require('electron');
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

// Hapus token "Electron/x" dan nama aplikasi supaya UA sama dengan Chrome biasa.
const cleanUA = (ua) => ua.replace(/\s(Electron|cell-browser|Cell)\/\S+/g, '');

const { site } = require('./site');
const { t } = require('./i18n');

const PERMISSION_LABELS = {
  media: 'kamera/mikrofon',
  geolocation: 'lokasi',
  notifications: 'notifikasi',
  midi: 'perangkat MIDI',
  midiSysex: 'perangkat MIDI',
  'clipboard-read': 'clipboard',
  'display-capture': 'rekam layar',
  hid: 'perangkat HID',
  serial: 'port serial',
  usb: 'perangkat USB',
};
const ALWAYS_ALLOW = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock']);

function setupSession(ses, getWindow) {
  ses.setUserAgent(cleanUA(ses.getUserAgent()));

  // Cookie pihak ketiga: jangan kirim cookie ke situs yang berbeda dari halaman utama.
  ses.webRequest.onBeforeSendHeaders((d, cb) => {
    const headers = d.requestHeaders;
    if (d.resourceType !== 'mainFrame' && headers.Cookie) {
      try {
        const top = d.webContents?.getURL();
        if (top && site(new URL(d.url).hostname) !== site(new URL(top).hostname)) delete headers.Cookie;
      } catch { /* URL tidak valid: biarkan */ }
    }
    cb({ requestHeaders: headers });
  });

  // Izin situs: selalu tanya dulu, ingat jawaban selama aplikasi berjalan.
  const decisions = new Map();
  const originOf = (u) => { try { return new URL(u).origin; } catch { return null; } };

  ses.setPermissionRequestHandler(async (wc, permission, callback, details) => {
    if (ALWAYS_ALLOW.has(permission)) return callback(true);
    const label = PERMISSION_LABELS[permission];
    const origin = originOf(details.requestingUrl || wc.getURL());
    if (!label || !origin) return callback(false);
    const key = `${origin}|${permission}`;
    if (decisions.has(key)) return callback(decisions.get(key));
    const { response, checkboxChecked } = await dialog.showMessageBox(getWindow(), {
      type: 'question',
      buttons: [t('Izinkan'), t('Tolak')],
      defaultId: 1,
      cancelId: 1,
      message: t('{host} ingin mengakses {what}.', { host: new URL(origin).host, what: t(label) }),
      checkboxLabel: t('Ingat pilihan ini'),
      checkboxChecked: true,
    });
    const allowed = response === 0;
    if (checkboxChecked) decisions.set(key, allowed);
    callback(allowed);
  });

  ses.setPermissionCheckHandler((_wc, permission, requestingOrigin) => {
    if (ALWAYS_ALLOW.has(permission)) return true;
    return decisions.get(`${originOf(requestingOrigin)}|${permission}`) === true;
  });
}

module.exports = { applySwitches, cleanUA, setupSession };
