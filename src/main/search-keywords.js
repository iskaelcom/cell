// Kata kunci pencarian (opsional, Pengaturan → Umum): "yt kucing" di kolom alamat langsung mencari di YouTube.
const settings = require('./settings');

const DEFAULTS = [
  { key: 'yt', name: 'YouTube', url: 'https://www.youtube.com/results?search_query=%s' },
  { key: 'tp', name: 'Tokopedia', url: 'https://www.tokopedia.com/search?q=%s' },
  { key: 'sh', name: 'Shopee', url: 'https://shopee.co.id/search?keyword=%s' },
  { key: 'wk', name: 'Wikipedia', url: 'https://id.wikipedia.org/w/index.php?search=%s' },
  { key: 'mp', name: 'Google Maps', url: 'https://www.google.com/maps/search/?api=1&query=%s' },
  { key: 'gh', name: 'GitHub', url: 'https://github.com/search?q=%s' },
];

const enabled = () => settings.get('searchKeywords') === true;

// Satu entri yang sudah dirapikan, atau null kalau tidak sah (alamat harus http(s) dan berisi %s).
function clean(x) {
  const key = String(x?.key || '').trim().toLowerCase().slice(0, 12);
  let url = String(x?.url || '').trim().slice(0, 500);
  if (url && !/^[a-z]+:/i.test(url)) url = 'https://' + url;
  if (!key || /\s/.test(key) || !url.includes('%s')) return null;
  let host;
  try { const u = new URL(url.replaceAll('%s', 'x')); if (!/^https?:$/.test(u.protocol)) return null; host = u.hostname.replace(/^www\./, ''); } catch { return null; }
  return { key, name: String(x.name || '').trim().slice(0, 40) || host, url };
}

function list() {
  const saved = settings.get('searchKeywordList');
  if (!Array.isArray(saved)) return DEFAULTS;
  const seen = new Set();
  return saved.map(clean).filter((x) => x && !seen.has(x.key) && seen.add(x.key)).slice(0, 100);
}

// Tambah, atau ganti yang berkata kunci `old`. Kata kunci kembar ditolak.
function put(entry, old = null) {
  const item = clean(entry);
  if (!item) throw new Error('Isi kata kunci tanpa spasi dan alamat yang berisi %s');
  const all = list();
  if (item.key !== old && all.some((x) => x.key === item.key)) throw new Error('Kata kunci itu sudah dipakai');
  const i = all.findIndex((x) => x.key === old);
  settings.set('searchKeywordList', i < 0 ? [...all, item] : all.map((x, j) => (j === i ? item : x)));
}
const remove = (key) => settings.set('searchKeywordList', list().filter((x) => x.key !== key));

// "yt kucing lucu" → { name, url, query }. Kata kunci saja ("yt") tetap pencarian biasa.
function match(text) {
  if (!enabled()) return null;
  const m = /^(\S+)\s+(\S[\s\S]*)$/.exec(String(text).trim());
  const item = m && list().find((x) => x.key === m[1].toLowerCase());
  return item ? { name: item.name, query: m[2], url: item.url.replaceAll('%s', () => encodeURIComponent(m[2])) } : null;
}

module.exports = { enabled, list, put, remove, match };
