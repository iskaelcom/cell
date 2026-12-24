// Lapisan UI (popup perisai, unduhan, saran, cari, bilah markah) yang dibuat saat pertama dipakai
// dan dilepas lagi setelah tidak dipakai sebentar. Setiap lapisan adalah proses renderer sendiri (±60 MB),
// jadi menyiapkan semuanya sejak awal membuat Cell lebih berat dari Chrome saat kosong.
const { WebContentsView } = require('electron');
const path = require('path');

const RELEASE_AFTER = 60_000; // lepas proses setelah 1 menit tersembunyi

// scope: windowScope jendela; preload/file: nama berkas; setup(view): pasang event webContents;
// onLoad(): dipanggil setiap kali halaman selesai dimuat (kirim ulang state).
function lazyView(scope, { preload, file, radius, setup, onLoad }) {
  let view = null;
  let loaded = false;
  let timer = null;
  const pending = new Map(); // pesan yang dikirim sebelum halaman siap: yang terakhir per kanal
  // Jendela ditutup: batalkan pelepasan terjadwal (view-nya sudah dibuang Electron, webContents bisa undefined).
  scope.onClose(() => { clearTimeout(timer); view = null; });
  const alive = () => !!view?.webContents && !view.webContents.isDestroyed();

  const create = () => {
    view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, '../preload', preload),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    view.setBackgroundColor('#00000000');
    if (radius) view.setBorderRadius?.(radius);
    scope.own(view);
    loaded = false;
    const wc = view.webContents;
    wc.on('did-finish-load', () => {
      if (view?.webContents !== wc) return;
      loaded = true;
      for (const [channel, args] of pending) wc.send(channel, ...args);
      pending.clear();
      onLoad?.();
    });
    setup?.(view);
    wc.loadFile(path.join(__dirname, '../renderer', file));
  };

  return {
    get created() { return !!view; },
    // View-nya (dibuat kalau belum ada). Pelepasan yang terjadwal tetap jalan, tapi batal sendiri
    // kalau saat waktunya tiba lapisan sedang tampil (isHidden() bernilai false).
    get view() {
      if (!alive()) create();
      return view;
    },
    webContents() { return alive() ? view.webContents : null; },
    is(sender) { return !!view && sender === view.webContents; },
    send(channel, ...args) {
      const wc = this.webContents();
      if (!wc) return;
      if (loaded) wc.send(channel, ...args);
      else pending.set(channel, args);
    },
    reload() { this.webContents()?.reload(); },
    // Jadwalkan pelepasan; isHidden() dicek lagi saat waktunya tiba.
    release(isHidden) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!view || scope.closed || !isHidden()) return;
        const wc = view.webContents;
        view = null;
        loaded = false;
        pending.clear();
        if (wc && !wc.isDestroyed()) wc.close();
      }, RELEASE_AFTER);
    },
  };
}

module.exports = { lazyView };
