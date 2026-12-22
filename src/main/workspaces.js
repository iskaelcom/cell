// Workspace (opsional, aktifkan di Pengaturan): kumpulan tab bernama dengan warna sendiri.
// Satu jendela menampilkan satu workspace; tab workspace lain "tidur" (hanya alamat & judul yang disimpan,
// dimuat lagi saat dibuka). Cookie & login tetap bersama. Tab privat tidak ikut workspace.
const settings = require('./settings');

const DEFAULT = { id: 'default', name: 'Default', color: '#8e8e93' };
const PALETTE = Object.values(settings.TOOLBAR_COLORS).map((c) => c.color);

const enabled = () => settings.get('workspaces') === true;

function list() {
  const l = settings.get('workspaceList');
  return Array.isArray(l) && l.length ? l : [DEFAULT];
}
const get = (id) => list().find((w) => w.id === id) || list()[0];
const save = (l) => settings.set('workspaceList', l);

function add(name) {
  const l = list();
  const color = PALETTE[l.length % PALETTE.length];
  const w = { id: `w${Date.now().toString(36)}`, name: String(name || '').trim().slice(0, 40) || `Workspace ${l.length + 1}`, color };
  save([...l, w]);
  return w;
}
function update(id, { name, color }) {
  save(list().map((w) => (w.id !== id ? w : {
    ...w,
    ...(name !== undefined && String(name).trim() ? { name: String(name).trim().slice(0, 40) } : {}),
    ...(color !== undefined && /^#[0-9a-f]{6}$/i.test(color) ? { color: color.toLowerCase() } : {}),
  })));
}
// Workspace terakhir tidak bisa dihapus. Tab di workspace yang dihapus pindah ke workspace pertama.
function remove(id) {
  const l = list();
  if (l.length > 1) save(l.filter((w) => w.id !== id));
}

module.exports = { enabled, list, get, add, update, remove, PALETTE };
