// Panel catatan per situs: simpan otomatis 400 ms setelah berhenti mengetik, dan saat ditutup.
const $ = (id) => document.getElementById(id);
const t = (s, v) => window.i18n?.t(s, v) ?? s;
let timer = null;
let site = null;

function save() {
  clearTimeout(timer);
  timer = null;
  if (site) window.notes.send('nt:save', $('text').value);
}

window.notes.onState((s) => {
  if (timer) save(); // simpan catatan situs sebelumnya dulu
  site = s.site;
  $('site').textContent = s.site;
  $('text').value = s.text || '';
  $('status').textContent = t('Tersimpan otomatis di perangkat ini.');
  $('text').focus();
  $('text').setSelectionRange($('text').value.length, $('text').value.length);
});

$('text').addEventListener('input', () => {
  clearTimeout(timer);
  timer = setTimeout(() => { save(); $('status').textContent = t('Tersimpan ✓'); }, 400);
});
const close = () => { save(); window.notes.send('nt:close'); };
$('close').onclick = close;
addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
addEventListener('blur', save);

// Geser panel lewat kepalanya (pakai koordinat layar, karena panelnya ikut berpindah di bawah kursor).
const head = document.querySelector('header');
let drag = null;
head.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('button')) return;
  drag = { x: e.screenX, y: e.screenY };
  head.setPointerCapture(e.pointerId);
  window.notes.send('nt:dragStart');
});
head.addEventListener('pointermove', (e) => { if (drag) window.notes.send('nt:drag', e.screenX - drag.x, e.screenY - drag.y); });
const endDrag = () => { if (!drag) return; drag = null; window.notes.send('nt:dragEnd'); $('text').focus(); };
head.addEventListener('pointerup', endDrag);
head.addEventListener('pointercancel', endDrag);
