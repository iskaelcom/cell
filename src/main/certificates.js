// Sertifikat HTTPS bermasalah: halaman peringatan dengan penjelasan dan "Tetap buka".
// Pengecualian hanya untuk sertifikat yang sama persis di alamat itu, per session, sampai Cell ditutup.
const { app } = require('electron');
const { isLocal } = require('./https-only');
const { esc, warningUrl } = require('./page-warning');
const { t } = require('./i18n');

const allowed = new WeakMap(); // session → Map(host:port → sidik sertifikat)
const failed = new WeakMap(); // webContents → { host, fingerprint } yang terakhir ditolak

const hostOf = (url) => { try { return new URL(url).host; } catch { return null; } };

app.on('certificate-error', (e, wc, url, _error, certificate, callback, isMainFrame) => {
  const host = hostOf(url);
  if (!wc || !host) return; // tanpa preventDefault: ditolak
  if (certificate?.fingerprint && allowed.get(wc.session)?.get(host) === certificate.fingerprint) {
    e.preventDefault();
    callback(true);
    return;
  }
  if (isMainFrame) failed.set(wc, { host, fingerprint: certificate?.fingerprint });
});

const REVOKED = -206;
const isCertError = (code) => code <= -200 && code > -300;

const REASONS = {
  '-200': 'Sertifikatnya milik alamat lain, bukan <b>{host}</b>.',
  '-201': 'Sertifikat <b>{host}</b> sudah kedaluwarsa atau belum berlaku. Cek juga tanggal dan jam di komputermu.',
  '-202': 'Sertifikat <b>{host}</b> tidak dikeluarkan oleh penerbit yang dikenal.',
  [REVOKED]: 'Sertifikat <b>{host}</b> sudah dicabut oleh penerbitnya.',
};

function page(wc, url, code) {
  const host = hostOf(url);
  const canOpen = code !== REVOKED && failed.get(wc)?.host === host && !!failed.get(wc).fingerprint;
  const reason = t(REASONS[code] || 'Sertifikat <b>{host}</b> tidak bisa dipercaya.', { host: esc(host) });
  const advice = isLocal(new URL(url).hostname)
    ? t('Ini wajar untuk router atau server di jaringanmu sendiri.')
    : t('Bisa jadi ada pihak lain yang menyadap atau menyamar sebagai situs ini. Jangan masukkan kata sandi atau data kartu.');
  return {
    canOpen,
    address: warningUrl({
      title: t('Sertifikat bermasalah'), heading: t('Keaslian situs ini tidak bisa dipastikan'), body: `${reason} ${esc(advice)}`,
      go: canOpen ? url : null, note: t('Kode {code}', { code }),
    }),
  };
}

// "Tetap buka" ditekan.
function allow(wc, url) {
  const f = failed.get(wc);
  if (!f || f.host !== hostOf(url)) return;
  if (!allowed.has(wc.session)) allowed.set(wc.session, new Map());
  allowed.get(wc.session).set(f.host, f.fingerprint);
}

const isException = (wc, url) => /^https:/.test(url || '') && !!allowed.get(wc.session)?.has(hostOf(url));

module.exports = { isCertError, page, allow, isException };
