// Pemakaian memori per tab (menu ☰ atau ⌘K): panel berisi tab dari semua jendela Cell, yang terberat di atas.
// Memori hanya dibaca selama panel terbuka. Beberapa tab bisa berbagi satu proses; mereka tampil sebagai satu kelompok.
const { app } = require('electron');
const { execFile } = require('child_process');
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const unsaved = require('./unsaved');
const { t } = require('./i18n');

const WIDTH = 420;
const EVERY = 3000; // jeda antar pembacaan
const UNIT = { B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 };

// { pid: byte } semua proses Cell. Di macOS angka Electron tidak memuat memori yang dimampatkan sistem (tab 200 MB bisa
// terbaca 80 MB), jadi dipakai `top`, yang kolom "mem"-nya sama dengan Activity Monitor.
async function readMemory() {
  const metrics = app.getAppMetrics();
  const mem = new Map(metrics.map((m) => [m.pid, (m.memory.privateBytes || m.memory.workingSetSize) * 1024]));
  if (process.platform !== 'darwin') return mem;
  const args = ['-l', '1', '-stats', 'pid,mem', ...metrics.flatMap((m) => ['-pid', String(m.pid)])];
  const out = await new Promise((r) => execFile('/usr/bin/top', args, { timeout: 5000 }, (e, text) => r(e ? '' : text)));
  for (const line of out.split('\n')) {
    const m = line.match(/^\s*(\d+)\S*\s+([\d.]+)([BKMG])/);
    if (m && mem.has(Number(m[1]))) mem.set(Number(m[1]), Number(m[2]) * UNIT[m[3]]);
  }
  return mem;
}

const asleep = (p) => !!(p.slept || p.sleeping);

class MemoryPanel {
  get view() { return this.lv.view; }

  // allTabs: TabManager semua jendela.
  constructor(win, tabs, allTabs) {
    this.win = win;
    this.tabs = tabs;
    this.allTabs = allTabs;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 120;
    this.groups = new Map(); // kunci baris → halaman-halamannya
    this.lv = lazyView(this.scope, {
      preload: 'memory.js', file: 'memory.html', radius: 14,
      setup: (view) => view.webContents.on('blur', () => { if (!this.asking) this.hide(); }),
      onLoad: () => { if (this.last) this.lv.send('mem:state', this.last); },
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('mem:close', () => { this.hide(); this.tabs.focusPage(); });
    on('mem:open', (key, i) => this.open(this.groups.get(key)?.[i]));
    on('mem:sleep', (key) => this.sleep(this.groups.get(key)));
    on('mem:resize', (h) => { this.height = Math.max(80, Math.ceil(Number(h) || 0)); this.layout(); });
    win.on('resize', () => this.layout());
    this.scope.onClose(() => { this.visible = false; clearTimeout(this.timer); });
  }

  show() {
    if (this.visible || this.tabs.locked) return;
    this.visible = true;
    this.order = [];
    this.last = null;
    this.win.contentView.addChildView(this.view);
    this.lv.send('mem:state', null); // sisa isi sebelumnya dibersihkan: "Menghitung…"
    this.layout();
    this.view.webContents.focus();
    this.refresh();
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    clearTimeout(this.timer);
    this.groups.clear();
    this.last = null;
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const w = Math.min(WIDTH, width - 24);
    const y = this.tabs.toolbarHeight() + 8;
    this.view.setBounds({ x: width - w - 12, y, width: w, height: Math.max(80, Math.min(this.height, height - y - 12)) });
  }

  async refresh() {
    clearTimeout(this.timer);
    const turn = (this.turn = (this.turn || 0) + 1);
    const mem = await readMemory();
    if (!this.visible || turn !== this.turn) return;
    this.last = this.snapshot(mem);
    this.lv.send('mem:state', this.last);
    this.timer = setTimeout(() => this.refresh(), EVERY);
  }

  snapshot(mem) {
    const rows = new Map();
    const users = new Map(); // pid → baris yang memakainya (iframe situs lain berjalan di proses sendiri)
    for (const owner of this.allTabs()) {
      if (owner.win.isDestroyed()) continue;
      for (const pane of owner.panes) {
        const secret = owner.locked || (owner.privateLocked && pane.private);
        const strip = owner.stripOf(pane);
        // Privat yang terkunci tidak disebut sama sekali; memorinya masuk "Cell & lainnya".
        if (secret || strip?.lockHidden) continue;
        const wc = pane.view.webContents;
        if (wc.isDestroyed()) continue;
        const off = asleep(pane);
        const pid = off ? 0 : wc.getOSProcessId();
        const key = pid ? `p${pid}` : `t${owner.win.id}-${pane.id}`;
        if (!rows.has(key)) rows.set(key, { key, bytes: 0, asleep: off, items: [], panes: [] });
        const row = rows.get(key);
        // Tab privat jendela lain: judulnya tidak ditampilkan di sini.
        const masked = pane.private && owner !== this.tabs;
        const active = strip === owner.activeStrip;
        row.panes.push({ owner, pane, strip });
        row.items.push({
          title: masked ? t('Tab privat') : pane.title || pane.url || t('Tab Baru'),
          favicon: pane.private ? null : pane.favicon || null,
          active,
        });
        row.canSleep ||= !active && owner.canSleep(pane);
        if (!pid) continue;
        for (const id of new Set([pid, ...wc.mainFrame.framesInSubtree.map((f) => f.osProcessId)])) {
          if (!users.has(id)) users.set(id, new Set());
          users.get(id).add(row);
        }
      }
    }
    let total = 0;
    let own = 0;
    for (const [pid, bytes] of mem) {
      total += bytes;
      const by = users.get(pid);
      if (!by) own += bytes;
      else for (const row of by) row.bytes += bytes / by.size;
    }
    // Terberat di atas saat dibuka; sesudahnya urutan ditahan supaya baris tidak berpindah saat mau diklik.
    const sorted = [...rows.values()].sort((a, b) => b.bytes - a.bytes);
    const known = this.order.filter((k) => rows.has(k));
    this.order = [...known, ...sorted.map((r) => r.key).filter((k) => !known.includes(k))];
    const list = this.order.map((k) => rows.get(k));
    this.groups = new Map(list.map((r) => [r.key, r.panes]));
    return { total, own, rows: list.map(({ panes, ...r }) => ({ ...r, canSleep: !!r.canSleep })) };
  }

  open(target) {
    if (!target || !target.owner.panes.includes(target.pane)) return;
    const { owner, pane } = target;
    const strip = owner.stripOf(pane);
    this.hide();
    if (strip.pane2) strip.focus = pane === strip.pane2 ? 2 : 1;
    if (owner.win !== this.win) { if (owner.win.isMinimized()) owner.win.restore(); owner.win.focus(); }
    owner.activate(strip.id);
  }

  // Tidurkan semua halaman di baris itu yang boleh ditidurkan. Isian yang belum disimpan ditanyakan dulu.
  async sleep(targets) {
    if (!targets || this.asking) return;
    const ready = ({ owner, pane }) => owner.panes.includes(pane) && owner.stripOf(pane) !== owner.activeStrip && owner.canSleep(pane);
    const list = targets.filter(ready);
    if (!list.length) return;
    this.asking = true;
    try {
      await unsaved.closeTabs(this.tabs, list.map((x) => x.pane), () => {
        for (const x of list) if (ready(x)) x.owner.sleepTab(x.pane);
        for (const owner of new Set(list.map((x) => x.owner))) owner.emit();
      }, null, 'sleep');
    } finally { this.asking = false; }
    if (!this.visible) return;
    this.view.webContents.focus();
    this.refresh();
  }
}

module.exports = { MemoryPanel };
