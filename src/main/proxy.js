// Proxy khusus Cell (opsional, Pengaturan → Privasi): semua halaman lewat server HTTP atau SOCKS5 pilihan pengguna.
// Mati = mengikuti pengaturan sistem (bawaan Chromium). Kalau proxy-nya mati, halaman gagal dibuka, tidak diam-diam langsung.
const settings = require('./settings');

const MODES = ['off', 'http', 'socks5'];
const LOCAL = '<local>;*.local;*.lan;10.0.0.0/8;172.16.0.0/12;192.168.0.0/16;169.254.0.0/16';
const sessions = new Map(); // session → { rules, ready }

const mode = () => (MODES.includes(settings.get('proxyMode')) ? settings.get('proxyMode') : 'off');

// "10.0.0.5:8080", "http://proxy.kantor:3128/" → "host:port", atau null kalau tidak sah.
function parse(value) {
  const m = String(value || '').trim().replace(/^(https?|socks5h?):\/\//i, '').replace(/\/$/, '').match(/^([a-z0-9_-]+(?:\.[a-z0-9_-]+)*|\[[0-9a-f:]+\]):(\d{1,5})$/i);
  return m && Number(m[2]) >= 1 && Number(m[2]) <= 65535 ? `${m[1].toLowerCase()}:${Number(m[2])}` : null;
}

const server = () => parse(settings.get('proxyServer'));
const active = () => mode() !== 'off' && !!server();
const rules = () => (active() ? `${mode() === 'socks5' ? 'socks5' : 'http'}://${server()}` : null);

function apply(ses) {
  const next = rules();
  const now = sessions.get(ses);
  if ((now?.rules || null) === next) { if (!now) sessions.set(ses, { rules: null, ready: null }); return now?.ready || Promise.resolve(); }
  const entry = { rules: next, ready: null };
  entry.ready = ses.setProxy(next ? { proxyRules: next, proxyBypassRules: LOCAL } : { mode: 'system' })
    .then(() => ses.closeAllConnections())
    .catch((e) => console.error('[proxy]', e.message))
    .finally(() => { entry.ready = null; });
  sessions.set(ses, entry);
  return entry.ready;
}
// Pengaturan berubah: semua session yang sudah dipakai.
const applyAll = () => Promise.all([...sessions.keys()].map(apply));
// Proxy session ini masih dipasang: permintaan jaringan menunggu, supaya tidak ada yang lolos tanpa proxy.
const pending = (ses) => sessions.get(ses)?.ready || null;

// Kode kesalahan yang berarti proxy-nya sendiri yang bermasalah.
const failed = (code) => active() && [-115, -120, -127, -130].includes(code);

module.exports = { MODES, mode, parse, server, active, apply, applyAll, pending, failed };
