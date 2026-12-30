// Cari dengan gambar: alamat gambarnya dikirim ke mesin pencari setelah dipilih. Gambar yang tertanam di halaman atau ada di
// jaringan lokal tidak punya alamat yang bisa dibuka mesin pencari, jadi tidak ditawarkan.
const { isPublic } = require('./archive');

const ENGINES = [
  ['Google Lens', (u) => `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(u)}`],
  ['Yandex', (u) => `https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(u)}`],
];
const searchable = (url) => /^https?:/.test(url || '') && isPublic(url);
const items = (url, open) => ENGINES.map(([label, make]) => ({ label, click: () => open(make(url)) }));

module.exports = { searchable, items };
