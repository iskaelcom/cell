// Cari dengan gambar. Tiga cara:
// - klik kanan gambar: hanya alamat gambarnya yang dikirim. Gambar yang tertanam di halaman
//   atau ada di jaringan lokal tidak punya alamat yang bisa dibuka mesin pencari, jadi memakai potongan layar;
// - potongan layar: klik gambarnya (atau seret sebagian halaman), potongannya langsung dikirim. Jalan untuk
//   gambar apa pun yang terlihat;
// - tombol "Cari di …" di gambar kecil setelah screenshot (screenshot-thumb.js).
const { isPublic } = require('./archive');
const areaShot = require('./area-shot');
const settings = require('./settings');
const { t } = require('./i18n');

// Mesin pencari gambar, dipilih di Pengaturan → Umum → Pencarian: Google (bawaan), Yandex, atau keduanya.
const ENGINES = {
  google: { name: 'Google Lens', short: 'Google', byUrl: (u) => `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(u)}` },
  yandex: { name: 'Yandex', short: 'Yandex', byUrl: (u) => `https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(u)}` },
};
const CHOICES = [...Object.keys(ENGINES), 'both'];
const choice = () => (CHOICES.includes(settings.get('imageSearch')) ? settings.get('imageSearch') : 'google');
const chosen = () => (choice() === 'both' ? Object.keys(ENGINES) : [choice()]);
const LENS_UPLOAD = 'https://lens.google.com/v3/upload?ep=ccm&s=&st=';
const YANDEX_UPLOAD = `https://yandex.com/images/search?rpt=imageview&format=json&request=${encodeURIComponent('{"blocks":[{"block":"b-page_type_search-by-image__link"}]}')}`;
const MAX_AREA = 1500 * 1500; // piksel; cukup untuk dikenali, unggahannya tetap kecil. Luas, bukan sisi: halaman panjang tetap terbaca

const searchable = (url) => /^https?:/.test(url || '') && isPublic(url);
// Satu item per mesin yang dipilih. label(nama mesin) → teks; run(id mesin).
const items = (label, run) => chosen().map((id) => ({ label: label(ENGINES[id].name), click: () => run(id) }));
const areaItems = (tabs, enabled = true) => items((engine) => t('Cari Area dengan {engine}…', { engine }), (id) => tabs.searchArea(undefined, null, id)).map((x) => ({ ...x, enabled }));

// Klik kanan gambar: alamatnya kalau umum, selain itu potongan layarnya.
function contextItems(tabs, tab, p) {
  const byUrl = searchable(p.srcURL);
  if (!byUrl && !tabs.canSearchArea(tab)) return [];
  const run = (id) => (byUrl ? tabs.create(ENGINES[id].byUrl(p.srcURL), { private: tab.private, opener: tab }) : tabs.searchArea(tab, { x: p.x, y: p.y }, id));
  return choice() === 'both' ? [{ label: t('Cari dengan Gambar Ini'), submenu: items((name) => name, run) }] : items((engine) => t('Cari Gambar Ini di {engine}', { engine }), run);
}

// Tombol di thumbnail screenshot.
function button() {
  if (choice() === 'both') return { label: t('Cari…'), title: t('Cari gambar ini di Google Lens atau Yandex') };
  const { short, name } = ENGINES[choice()];
  return { label: t('Cari di {engine}', { engine: short }), title: t('Cari gambar ini di {engine}. Gambarnya baru dikirim setelah diklik.', { engine: name }) };
}

// Isi formulir (multipart) dengan satu file gambar.
function form(png, field) {
  const mark = `----cell${require('crypto').randomBytes(12).toString('hex')}`;
  const head = `--${mark}\r\nContent-Disposition: form-data; name="${field}"; filename="image.png"\r\nContent-Type: image/png\r\n\r\n`;
  return { type: `multipart/form-data; boundary=${mark}`, bytes: Buffer.concat([Buffer.from(head), png, Buffer.from(`\r\n--${mark}--\r\n`)]) };
}

const imageSearchMethods = {
  canSearchArea(tab = this.active) { return !!tab && !tab.internal && !tab.view.webContents.isDestroyed() && /^(https?|data|file):/.test(tab.view.webContents.getURL()); },

  // point: titik klik kanan; gambar di situ langsung dipotong dan dicari. Tanpa titik: pilih dulu di halaman.
  async searchArea(tab = this.active, point = null, engine = chosen()[0]) {
    if (!this.canSearchArea(tab)) return;
    const wc = tab.view.webContents;
    const { run } = require('./page-tools');
    const rect = (point && await areaShot.imageAt(tab, run, point.x, point.y))
      || await areaShot.pick(tab, run, t('Klik gambar atau seret area · langsung dicari di {engine} · Esc untuk batal', { engine: ENGINES[engine].name }), { snap: true });
    if (!rect || wc.isDestroyed() || this.win.isDestroyed()) return;
    const image = await wc.capturePage(rect).catch(() => null);
    if (!image || image.isEmpty() || this.win.isDestroyed()) { this.flash(t('Area ini tidak bisa diambil'), true); return; }
    this.searchImage(image, tab, engine);
  },

  // Kirim gambar ke mesin pencari di tab baru. tab: asal gambarnya.
  async searchImage(image, tab, engine = chosen()[0]) {
    const { width, height } = image.getSize();
    const scale = Math.sqrt(MAX_AREA / (width * height));
    if (scale < 1) image = image.resize({ width: Math.max(1, Math.round(width * scale)) });
    // Dikirim lewat sesi tab barunya sendiri, jadi tab privat tetap memakai sesi privatnya.
    const next = this.create('about:blank', { private: tab.private, opener: this.panes.includes(tab) ? tab : undefined });
    const wc = next.view.webContents;
    if (engine === 'google') {
      const { type, bytes } = form(image.toPNG(), 'encoded_image');
      wc.loadURL(LENS_UPLOAD + Date.now(), { postData: [{ type: 'rawData', bytes }], extraHeaders: `Content-Type: ${type}` }).catch(() => {});
      return;
    }
    // Yandex: gambarnya diunggah dulu, jawabannya berisi nomor gambar untuk membuka halaman hasil.
    this.flash(t('Mengirim gambar ke Yandex…'));
    try {
      const { type, bytes } = form(image.toPNG(), 'upfile');
      const answer = await wc.session.fetch(YANDEX_UPLOAD, { method: 'POST', headers: { 'Content-Type': type }, body: bytes, signal: AbortSignal.timeout(20000) });
      const { cbirId, originalImageUrl } = (await answer.json()).blocks[0].params;
      if (!/^\d+\/[\w-]+$/.test(cbirId)) throw new Error('jawaban tidak dikenal');
      if (!wc.isDestroyed()) wc.loadURL(`${ENGINES.yandex.byUrl(originalImageUrl)}&cbir_id=${encodeURIComponent(cbirId)}`).catch(() => {});
    } catch {
      if (this.win.isDestroyed()) return;
      if (this.tabs.includes(next) && next.url === 'about:blank') this.close(next.id, { quiet: true, keepWindow: true });
      this.flash(t('Gambar gagal dikirim ke Yandex. Coba lagi, atau pilih Google di Pengaturan.'), true);
    }
  },
};

module.exports = { imageSearchMethods, CHOICES, choice, chosen, items, areaItems, contextItems, button };
