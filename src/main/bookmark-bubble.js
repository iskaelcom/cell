// Popup markah di bawah bintang (seperti Chrome): nama, pilihan folder (termasuk membuat folder baru),
// Hapus / Selesai. Markah sudah tersimpan begitu popup muncul; popup hanya untuk merapikannya.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const bookmarks = require('./bookmarks');

const WIDTH = 320;

class BookmarkBubble {
  get view() { return this.lv.view; }

  constructor(win) {
    this.win = win;
    this.scope = windowScope(win);
    this.visible = false;
    this.height = 200;
    this.hiddenAt = 0;
    this.lv = lazyView(this.scope, {
      preload: 'bmbubble.js', file: 'bmbubble.html', radius: 12,
      // Klik di luar = selesai (perubahan disimpan oleh halaman sebelum blur, lihat bmbubble.js).
      setup: (view) => view.webContents.on('blur', () => { if (!this.keepOpen) this.hide(); }),
      onLoad: () => this.send(),
    });
    const on = (ch, fn) => this.scope.ipc(ch, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('bk:resize', (h) => { this.height = Math.max(120, Math.ceil(h)); this.layout(); });
    on('bk:save', (data) => {
      if (!this.id) return;
      if (typeof data?.title === 'string' && data.title.trim()) bookmarks.update(this.id, { title: data.title });
      if (data && 'folderId' in data) bookmarks.move(this.id, data.folderId || null);
    });
    on('bk:newFolder', (name, parentId) => {
      const f = bookmarks.addFolder(String(name || ''), parentId || null);
      bookmarks.move(this.id, f.id);
      this.send(); // pilihan folder diperbarui, folder baru terpilih
    });
    on('bk:remove', () => { if (this.id) bookmarks.remove(this.id); this.hide(); });
    on('bk:close', () => this.hide());
  }

  // tab: halaman aktif; x/y: posisi di jendela (di bawah bintang). isNew: baru saja ditambahkan.
  show(tab, x, y, isNew) {
    const b = bookmarks.search().find((m) => m.url === tab.url);
    if (!b) return;
    this.id = b.id;
    this.isNew = isNew;
    this.x = x;
    this.y = y;
    if (!this.visible) {
      this.visible = true;
      this.win.contentView.addChildView(this.view);
    }
    this.layout();
    this.send(true);
    this.view.webContents.focus();
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.hiddenAt = Date.now();
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  // fresh: popup baru dibuka (Esc membatalkan perubahan sejak titik ini).
  send(fresh = false) {
    if (!this.visible) return;
    const b = bookmarks.search().find((m) => m.id === this.id);
    if (!b) { this.hide(); return; }
    const tree = [];
    const walk = (parent, depth) => {
      for (const f of bookmarks.folders().filter((f) => (f.folderId || null) === parent).reverse()) {
        tree.push({ id: f.id, title: f.title, depth });
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    this.lv.send('bk:state', { title: b.title, url: b.url, folderId: b.folderId || null, folders: tree, isNew: this.isNew, fresh });
  }

  layout() {
    if (!this.visible) return;
    const { width } = this.win.getContentBounds();
    const x = Math.max(8, Math.min(Math.round(this.x) - WIDTH + 30, width - WIDTH - 8));
    this.view.setBounds({ x, y: Math.round(this.y), width: WIDTH, height: this.height });
  }
}

module.exports = { BookmarkBubble };
