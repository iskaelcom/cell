// Bilah jendela potongan melayang: seret untuk memindahkan, klik dua kali untuk kembali ke tab.
const $ = (id) => document.getElementById(id);
const api = window.floatBar;
const bar = $('bar');
api.onTitle((title) => { $('title').textContent = title; });
$('close').onclick = () => api.send('fl:close');
$('dock').onclick = () => api.send('fl:dock');
let held = false;
bar.addEventListener('pointerdown', (e) => {
  if (e.button || e.target.closest('button')) return;
  held = true;
  bar.setPointerCapture(e.pointerId);
  api.send('fl:grab');
});
bar.addEventListener('pointermove', () => { if (held) api.send('fl:move'); });
for (const type of ['pointerup', 'pointercancel']) bar.addEventListener(type, () => { if (held) { held = false; api.send('fl:drop'); } });
bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) api.send('fl:dock'); });
