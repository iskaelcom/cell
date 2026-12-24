// Panel QR: gambar matriks dari main process ke canvas (selalu hitam di atas putih supaya mudah dipindai).
const $ = (id) => document.getElementById(id);
const t = (s, v) => window.i18n?.t(s, v) ?? s;

window.qr.onState(({ url, title, rows }) => {
  $('title').textContent = title || '';
  $('url').textContent = url;
  $('copy').textContent = t('Salin tautan');
  const canvas = $('code');
  $('tooLong').hidden = !!rows;
  canvas.hidden = !rows;
  if (!rows) return;
  const n = rows.length;
  const quiet = 2; // batas putih di sekeliling kode
  const scale = window.devicePixelRatio || 1;
  const size = 220;
  canvas.width = size * scale;
  canvas.height = size * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  const cell = size / (n + quiet * 2);
  ctx.fillStyle = '#000';
  rows.forEach((row, r) => {
    for (let c = 0; c < n; c++) if (row[c] === '1') ctx.fillRect(Math.floor((c + quiet) * cell), Math.floor((r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
  });
});

$('close').onclick = () => window.qr.send('qr:close');
$('copy').onclick = () => {
  window.qr.send('qr:copy');
  $('copy').textContent = t('Tersalin ✓');
  setTimeout(() => { $('copy').textContent = t('Salin tautan'); }, 1400);
};
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.qr.send('qr:close'); });
