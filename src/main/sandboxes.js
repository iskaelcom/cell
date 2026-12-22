// Sandbox privat: kelompok tab privat yang berbagi cookie, cache, login, dan penyimpanan situs.
// Mode (Pengaturan → Privasi → Pemisahan data privat):
//   shared  — semua tab/jendela privat satu sandbox (seperti Chrome)
//   window  — satu sandbox per jendela
//   tab     — satu sandbox per tab (seperti Safari); link & popup dari sebuah tab ikut sandbox tab itu
const { EventEmitter } = require('events');
const settings = require('./settings');

const COLORS = ['#bf5af2', '#ff9f0a', '#30d158', '#64d2ff', '#ff375f', '#ffd60a', '#5e5ce6', '#ac8e68'];
const MODES = ['shared', 'window', 'tab'];
const events = new EventEmitter(); // 'released' (id, partition)

const list = new Map(); // id -> { id, partition, color, number }
let seq = 0;
let prepare = () => {}; // dipasang dari index.js: menyiapkan session (privasi, pemblokir, unduhan)

function configure(fn) { prepare = fn; }

const mode = () => (MODES.includes(settings.get('privateIsolation')) ? settings.get('privateIsolation') : 'shared');

function register(id, partition) {
  const number = ++seq;
  const entry = { id, partition, number, color: COLORS[(number - 1) % COLORS.length] };
  list.set(id, entry);
  prepare(partition);
  return id;
}

const fresh = () => register(`s${seq + 1}`, `cell-private-${seq + 1}`);
const shared = () => (list.has('shared') ? 'shared' : register('shared', 'cell-private'));

// Tentukan sandbox untuk tab privat baru.
// opener: sandbox tab asal (link/popup ikut sandbox asalnya). windowRef: { id } milik jendela (mode per jendela).
function assign({ opener, windowRef } = {}) {
  if (opener && list.has(opener)) return opener;
  const m = mode();
  if (m === 'shared') return shared();
  if (m === 'window') {
    if (!windowRef.id || !list.has(windowRef.id)) windowRef.id = fresh();
    return windowRef.id;
  }
  return fresh();
}

const info = (id) => list.get(id) || null;
const partition = (id) => list.get(id)?.partition;

// Sandbox tidak dipakai tab mana pun lagi: hapus datanya.
function release(id) {
  const entry = list.get(id);
  if (!entry) return;
  list.delete(id);
  events.emit('released', id, entry.partition);
}

module.exports = { configure, mode, assign, info, partition, release, events, MODES };
