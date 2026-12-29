// Jejak (opsional, Pengaturan → Privasi): dari halaman mana sebuah halaman dibuka, ditampilkan sebagai pohon di Riwayat.
// Yang disimpan hanya dua id di history.json: `from` (halaman asal) dan `back` (kunjungan ulang ke halaman yang sama
// lewat Kembali/Maju/Muat ulang). Pohonnya baru disusun saat dilihat.
const settings = require('./settings');
const history = require('./history');

const enabled = () => settings.get('trails') === true;
const MAX_NAV = 50; // batas riwayat mundur/maju Chromium per tab
const MAX_DEPTH = 8;
const noHash = (url) => String(url).split('#')[0];
const siteOf = (url) => String(url).split('/', 3).join('/');
const contextOf = (tab) => ({ private: tab.private, sandbox: tab.sandbox });

// Halaman yang sedang tampil di tab ini, sebagai id di riwayat.
const nodeOf = (tab) => (enabled() && tab?.trail?.nodes[tab.trail.index]?.id) || null;

// tab.trail = { nodes: [{ id, url }] menurut urutan mundur/maju tab, index: yang sedang tampil }.
// Tab yang belum dilacak (baru dibuka lagi, atau Jejak baru dinyalakan): halaman lamanya dicocokkan lewat alamat.
function start(tab, nav, index, resumed) {
  const nodes = nav.getAllEntries().map((e, i) => {
    const id = i === index && !resumed ? null : history.nodeFor(e.url, contextOf(tab));
    return id ? { id, url: e.url } : null;
  });
  return { nodes, index: resumed ? index : index - 1 };
}

// Riwayat tab sudah penuh: halaman baru menggeser yang paling lama, nomor urutnya tidak bertambah.
function shiftIfFull(trail, nav, index, url) {
  const here = trail.nodes[index];
  if (index !== trail.index || nav.length() < MAX_NAV || !here || here.url === url) return false;
  if (nav.getEntryAtIndex(index - 1)?.url !== here.url) return false;
  trail.nodes.shift();
  trail.index = index - 1;
  return true;
}

function put(trail, nav, index, node) {
  trail.nodes[index] = node;
  trail.nodes.length = Math.max(nav.length(), index + 1);
  trail.index = index;
}

const trailMethods = {
  // Tab ditutup, dibuka, atau berpindah halaman: tanda "Terbuka" di halaman Jejak ikut diperbarui.
  trailsShown() {
    const now = enabled() ? this.panes.map(nodeOf).filter(Boolean).join() : '';
    if (now === (this.trailsOpen || '')) return;
    this.trailsOpen = now;
    history.events.emit('open');
  },

  // Halaman baru dimuat: catat di riwayat, beserta asalnya kalau Jejak menyala.
  // tab.trailRoot: alamat diketik/markah (awal jejak baru). tab.trailFrom: id halaman yang membuka tab ini.
  // tab.trailResume: tab yang dibuka lagi (true), atau id halaman yang dilanjutkan dari halaman Jejak.
  trailVisit(tab, url, title) {
    const { trailRoot: root, trailFrom: from, trailResume: resume } = tab;
    tab.trailRoot = false; tab.trailFrom = null; tab.trailResume = null;
    if (!enabled()) { tab.trail = null; history.visit(url, title, contextOf(tab)); return; }
    const nav = tab.view.webContents.navigationHistory;
    const index = nav.getActiveIndex();
    const trail = (tab.trail ||= start(tab, nav, index, resume === true));
    shiftIfFull(trail, nav, index, url);
    const here = trail.nodes[trail.index];
    const known = trail.nodes[index];
    let link;
    if (typeof resume === 'string') link = { back: resume };
    else if (known?.url === url) link = { back: known.id };
    else if (root) link = {};
    else if (here?.url === url) link = { back: here.id };
    else link = { from: from || here?.id };
    const id = history.visit(url, title, { ...contextOf(tab), ...link });
    put(trail, nav, index, id ? { id, url } : null);
  },

  // Pindah halaman tanpa memuat ulang (YouTube, GitHub, …): halaman baru dicatat juga supaya jejaknya tidak terputus.
  trailInPage(tab, url) {
    tab.trailRoot = false;
    const trail = tab.trail;
    if (!enabled() || !trail || !/^https?:/i.test(url)) return;
    const wc = tab.view.webContents;
    const nav = wc.navigationHistory;
    const index = nav.getActiveIndex();
    const shifted = shiftIfFull(trail, nav, index, url);
    const here = trail.nodes[trail.index];
    if (trail.nodes[index]?.url === url) { trail.index = index; return; }
    if (index === trail.index && !shifted) { if (here) trail.nodes[index] = { id: here.id, url }; return; } // replaceState
    if (here && noHash(here.url) === noHash(url)) { put(trail, nav, index, { id: here.id, url }); return; }
    const id = history.visit(url, '', { ...contextOf(tab), from: here?.id, favicon: tab.favicon });
    put(trail, nav, index, id ? { id, url } : null);
    // Judulnya menyusul; kalau situs tidak mengubahnya, pakai judul yang ada.
    setTimeout(() => {
      if (!wc.isDestroyed() && tab.url === url) history.update(url, { title: wc.getTitle() }, contextOf(tab));
    }, 1500);
  },
};

// Susun pohon dari riwayat. Hanya jejak berisi 2 halaman atau lebih, yang terakhir dipakai di atas.
// open: id halaman yang sedang terbuka di tab.
function build({ query = '', limit = 60, private: priv = false, sandboxes = null, open = new Set() } = {}) {
  const entries = history.search('', { limit: Infinity, private: priv, sandboxes });
  const nodes = new Map();
  const icons = new Map(); // situs → ikon, untuk halaman yang ikonnya tidak sempat tercatat
  for (const e of entries) if (e.favicon && !icons.has(siteOf(e.url))) icons.set(siteOf(e.url), e.favicon);
  for (const e of entries) nodes.set(e.id, { e, title: e.title, favicon: e.favicon, last: e.visitedAt, kids: [] });
  for (const e of entries) {
    const target = e.back && nodes.get(e.back);
    if (!target) continue;
    target.last = Math.max(target.last, e.visitedAt);
    target.title ||= e.title;
    target.favicon ||= e.favicon;
    nodes.delete(e.id);
  }
  const roots = [];
  for (const n of [...nodes.values()].reverse()) { // yang paling lama dulu: urutan cabang = urutan dibuka
    const parent = n.e.from && nodes.get(n.e.from);
    if (parent) parent.kids.push(n); else roots.push(n);
  }
  const q = String(query).trim().toLowerCase();
  const trees = [];
  for (const root of roots) {
    if (!root.kids.length) continue;
    const rows = [];
    let last = 0;
    const { name = '', pin = false } = root.e;
    let hit = !q || name.toLowerCase().includes(q);
    const stack = [{ n: root, depth: 0, parent: -1 }];
    while (stack.length) {
      const { n, depth, parent } = stack.pop();
      const match = !!q && (n.e.url.toLowerCase().includes(q) || n.title.toLowerCase().includes(q));
      hit ||= match;
      last = Math.max(last, n.last);
      const at = rows.push({ id: n.e.id, url: n.e.url, title: n.title, favicon: n.favicon || icons.get(siteOf(n.e.url)) || null, at: n.e.visitedAt, depth, parent, kids: n.kids.length, match, open: open.has(n.e.id) }) - 1;
      // Satu lanjutan: tetap di kolom yang sama. Bercabang: masuk satu kolom.
      const next = n.kids.length > 1 ? Math.min(depth + 1, MAX_DEPTH) : depth;
      for (let i = n.kids.length - 1; i >= 0; i--) stack.push({ n: n.kids[i], depth: next, parent: at });
    }
    if (hit) trees.push({ id: root.e.id, name, pinned: pin, first: root.e.visitedAt, last, rows });
  }
  trees.sort((a, b) => b.pinned - a.pinned || b.last - a.last);
  return { trees: trees.slice(0, limit), more: Math.max(0, trees.length - limit) };
}

module.exports = { trailMethods, enabled, nodeOf, build };
