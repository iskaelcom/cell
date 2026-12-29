// Izin situs (kamera, mikrofon, lokasi, notifikasi, …) per situs.
// Session biasa: disimpan di pengaturan (sitePermissions). Sandbox privat: hanya di memori, hilang saat ditutup.
const { EventEmitter } = require('events');
const settings = require('./settings');

// Jenis izin yang bisa diatur pengguna, urut seperti di Pengaturan.
const TYPES = ['camera', 'microphone', 'geolocation', 'notifications', 'screen', 'clipboard', 'midi', 'devices', 'popups', 'copy'];
const LABELS = {
  camera: 'Kamera', microphone: 'Mikrofon', geolocation: 'Lokasi', notifications: 'Notifikasi',
  screen: 'Rekam layar', clipboard: 'Membaca clipboard', midi: 'Perangkat MIDI', devices: 'Perangkat USB, serial & HID', popups: 'Popup', copy: 'Klik kanan & salin',
};
const VALUES = ['allow', 'deny'];
const events = new EventEmitter(); // 'changed'

// Izin Electron → jenis izin Cell. media dipecah jadi kamera/mikrofon sesuai yang diminta.
function typesFor(permission, details = {}) {
  if (permission === 'media') {
    const kinds = details.mediaTypes || (details.mediaType ? [details.mediaType] : []);
    const out = [];
    if (kinds.includes('video')) out.push('camera');
    if (kinds.includes('audio')) out.push('microphone');
    return out.length ? out : ['camera', 'microphone'];
  }
  return {
    geolocation: ['geolocation'], notifications: ['notifications'], 'display-capture': ['screen'],
    'clipboard-read': ['clipboard'], midi: ['midi'], midiSysex: ['midi'],
    hid: ['devices'], serial: ['devices'], usb: ['devices'],
  }[permission] || null;
}

// ---- Penyimpanan ----
const temporary = new Map(); // session privat -> { origin: { type: value } }
function markTemporary(ses) { if (!temporary.has(ses)) temporary.set(ses, {}); }
function forgetTemporary(ses) { temporary.delete(ses); }

const store = (ses) => (ses && temporary.has(ses) ? temporary.get(ses) : settings.get('sitePermissions') || {});
function save(ses, data) {
  if (ses && temporary.has(ses)) temporary.set(ses, data);
  else settings.set('sitePermissions', data);
  events.emit('changed');
}

// 'allow' | 'deny' | null (belum diputuskan → ikut bawaan)
const get = (origin, type, ses) => store(ses)[origin]?.[type] || null;

// value: 'allow' | 'deny' | 'ask' (hapus keputusan)
function set(origin, type, value, ses) {
  if (!TYPES.includes(type)) return;
  const data = JSON.parse(JSON.stringify(store(ses)));
  data[origin] ||= {};
  if (VALUES.includes(value)) data[origin][type] = value;
  else delete data[origin][type];
  if (!Object.keys(data[origin]).length) delete data[origin];
  save(ses, data);
}

function removeOrigin(origin, ses) {
  const data = { ...store(ses) };
  delete data[origin];
  save(ses, data);
}

// Bawaan per jenis: 'ask' (tanya) | 'deny' (blokir semua permintaan)
const defaultFor = (type) => (settings.get('permissionDefaults') || {})[type] === 'deny' ? 'deny' : 'ask';
function setDefault(type, value) {
  if (!TYPES.includes(type)) return;
  const d = { ...(settings.get('permissionDefaults') || {}) };
  if (value === 'deny') d[type] = 'deny'; else delete d[type];
  settings.set('permissionDefaults', d);
  events.emit('changed');
}

// Keputusan untuk sebuah permintaan: 'allow' | 'deny' | 'ask'
function decide(origin, types, ses) {
  const own = types.map((tp) => get(origin, tp, ses));
  if (own.includes('deny')) return 'deny';
  if (own.every((v) => v === 'allow')) return 'allow';
  // Jenis yang belum diputuskan & bawaannya "blokir semua" → tolak tanpa bertanya.
  if (types.some((tp, i) => !own[i] && defaultFor(tp) === 'deny')) return 'deny';
  return 'ask';
}

// Untuk halaman Pengaturan (session biasa).
function snapshot() {
  const data = settings.get('sitePermissions') || {};
  return {
    types: TYPES.map((id) => ({ id, label: LABELS[id], default: defaultFor(id) })),
    sites: Object.entries(data).map(([origin, perms]) => ({ origin, perms }))
      .sort((a, b) => a.origin.localeCompare(b.origin)),
  };
}

module.exports = { TYPES, LABELS, typesFor, get, set, removeOrigin, setDefault, defaultFor, decide, snapshot, markTemporary, forgetTemporary, events };
