// Popup isi folder di bilah markah (pengganti menu bawaan macOS, supaya isinya bisa diseret):
// klik markah = buka, klik subfolder = masuk, ‹ = kembali. Seret untuk mengurutkan, ke subfolder untuk
// memasukkan, atau ke ‹ untuk mengeluarkan ke folder induk.
const { lazyView } = require('./lazy-view');
const { windowScope } = require('./window-scope');
const bookmarks = require('./bookmarks');

const WIDTH = 280;

class BookmarkFolderPanel {
  get view() { return this.lv.view; }

  // onVisible(true/false): selama popup terbuka, bilah markah yang auto-hide tetap ditampilkan.
  constructor(win, { open, onVisible }) {
    this.win = win;
    this.scope = windowScope(win);
    this.open = open;
    this.onVisible = onVisible || (() => {});
    this.visible = false;
    this.folderId = null;
    this.x = 0;
    this.height = 120;
    this.hiddenAt = 0;
    this.lv = lazyView(this.scope, {
      preload: 'bmfolder.js', file: 'bmfolder.html', radius: 10,
      // Tutup saat klik di luar, tapi tidak saat sedang menyeret (macOS memindahkan fokus saat seret dimulai).
      setup: (view) => view.webContents.on('blur', () => { if (!this.dragging) this.hide(); }),
      onLoad: () => this.send(),
    });
    const on = (channel, fn) => this.scope.ipc(channel, (e, ...args) => { if (this.lv.is(e.sender)) fn(...args); });
    on('bf:resize', (h) => { this.height = Math.max(60, Math.ceil(h)); this.layout(); });
    on('bf:open', (url, newTab) => { this.hide(); this.open(String(url), newTab ? 'background' : false); });
    on('bf:enter', (id) => { this.folderId = String(id); this.send(); });
    on('bf:back', () => { this.folderId = bookmarks.folders().find((f) => f.id === this.folderId)?.folderId || this.rootId; this.send(); });
    on('bf:place', (id, targetId, side) => {
      if (side === 'into') bookmarks.move(String(id), String(targetId));
      else if (side === 'out') bookmarks.move(String(id), bookmarks.folders().find((f) => f.id === this.folderId)?.folderId || null);
      else if (side === 'here') bookmarks.move(String(id), this.folderId);
      else bookmarks.place(String(id), String(targetId), side === 'after' ? 'after' : 'before');
    });
    on('bf:close', () => this.hide());
    on('bf:rename', (title) => { if (String(title || '').trim()) bookmarks.update(this.folderId, { title: String(title) }); });
    on('bf:drag', (dragging) => {
      this.dragging = !!dragging;
      // Seret selesai dan fokus sudah di luar popup: kembalikan fokus supaya klik di luar tetap menutupnya.
      if (!this.dragging && this.visible) this.view.webContents.focus();
    });
    this.scope.listen(bookmarks.events, 'changed', () => { if (this.visible) this.send(); });
    win.on('resize', () => this.hide());
  }

  // id: folder yang diklik di bilah; x/y: posisi di jendela (di bawah item).
  // rename: langsung ke mode ganti nama (dari klik kanan → Ganti Nama…).
  toggle(id, x, y, { rename = false } = {}) {
    if (this.visible && this.rootId === id && !rename) return this.hide();
    if (!this.visible && this.rootId === id && Date.now() - this.hiddenAt < 250) return; // klik yang baru saja menutup
    this.rootId = id;
    this.folderId = id;
    this.x = x;
    this.y = y;
    if (!this.visible) {
      this.visible = true;
      this.onVisible(true);
      this.win.contentView.addChildView(this.view);
    }
    this.layout();
    this.send(rename);
    this.view.webContents.focus();
  }

  hide() {
    if (!this.visible) return;
    this.visible = false;
    this.hiddenAt = Date.now();
    this.onVisible(false);
    this.win.contentView.removeChildView(this.view);
    this.lv.release(() => !this.visible);
  }

  send(rename = false) {
    if (!this.visible) return;
    const folder = bookmarks.folders().find((f) => f.id === this.folderId);
    if (!folder) { this.hide(); return; }
    this.lv.send('bf:list', {
      title: folder.title,
      canBack: this.folderId !== this.rootId,
      rename,
      items: bookmarks.contents(this.folderId).map(({ id, title, url, favicon, type }) => ({ id, title, url, favicon, folder: type === 'folder' })),
    });
  }

  layout() {
    if (!this.visible) return;
    const { width, height } = this.win.getContentBounds();
    const x = Math.max(8, Math.min(Math.round(this.x) - 6, width - WIDTH - 8));
    const max = height - this.y - 10;
    this.view.setBounds({ x, y: Math.round(this.y), width: WIDTH, height: Math.min(this.height, Math.max(80, max)) });
  }
}

module.exports = { BookmarkFolderPanel };
