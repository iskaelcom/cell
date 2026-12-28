// Menggambar bingkai screenshot di canvas (lihat main/shot-frame.js). Ukuran dalam titik layar × scale.
const { ipcRenderer } = require('electron');

const RADIUS = 10;
const BAR = 30;
const DOTS = ['#ff5f57', '#febc2e', '#28c840'];

async function draw({ png, scale: s, colors, pad, bar }) {
  const img = await createImageBitmap(new Blob([png], { type: 'image/png' }));
  const p = Math.round(pad * s);
  const top = bar ? Math.round(BAR * s) : 0;
  // Gambar yang sangat kecil: bilahnya tetap muat tiga titik.
  const w = Math.max(img.width, bar ? Math.round(72 * s) : 0);
  const h = img.height + top;
  const canvas = document.createElement('canvas');
  canvas.width = w + p * 2;
  canvas.height = h + p * 2;
  const c = canvas.getContext('2d', { willReadFrequently: true }); // di memori biasa: aman untuk gambar yang sangat panjang
  if (colors) {
    // Gradasi miring dari pojok kiri atas ke kanan bawah.
    const g = c.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    c.fillStyle = g;
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  // Warna bilah = warna pojok kiri atas gambar, jadi menyatu dengan halamannya.
  const dot = document.createElement('canvas');
  dot.width = dot.height = 1;
  const d = dot.getContext('2d');
  d.fillStyle = '#fff';
  d.fillRect(0, 0, 1, 1);
  d.drawImage(img, Math.min(2, img.width - 1), Math.min(2, img.height - 1), 1, 1, 0, 0, 1, 1);
  const base = `rgb(${[...d.getImageData(0, 0, 1, 1).data].slice(0, 3).join()})`;

  const r = Math.min(RADIUS * s, w / 4, h / 4);
  const shape = () => { c.beginPath(); c.roundRect(p, p, w, h, r); };
  c.save();
  c.shadowColor = 'rgba(0,0,0,.42)';
  c.shadowBlur = Math.min(pad * 0.75, 44) * s;
  c.shadowOffsetY = Math.min(pad * 0.25, 16) * s;
  c.fillStyle = base;
  shape();
  c.fill();
  c.restore();
  c.save();
  shape();
  c.clip();
  c.fillStyle = base;
  c.fillRect(p, p, w, h);
  c.drawImage(img, p, p + top);
  if (bar) DOTS.forEach((color, i) => { c.fillStyle = color; c.beginPath(); c.arc(p + (17 + i * 19) * s, p + top / 2, 5.5 * s, 0, Math.PI * 2); c.fill(); });
  c.restore();
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  return blob && new Uint8Array(await blob.arrayBuffer());
}

ipcRenderer.once('frame:draw', async (_e, job) => {
  let out = null;
  try { out = await draw(job); } catch { /* null = gagal, gambar asli yang dipakai */ }
  ipcRenderer.send(job.channel, out);
});
