// Layar kunci jendela privat.
const $ = (id) => document.getElementById(id);
const t = window.i18n.t;
const input = $('password');
const error = $('error');
const button = document.querySelector('button');

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!input.value) return;
  button.disabled = true;
  const r = await window.lock.unlock(input.value);
  button.disabled = false;
  if (r.ok) return;
  input.value = '';
  input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
  error.hidden = false;
  error.textContent = r.wait ? t('Terlalu banyak percobaan. Coba lagi dalam {n} detik.', { n: r.wait }) : t('Password salah.');
  input.focus();
});
$('close').addEventListener('click', (e) => { e.preventDefault(); window.lock.closeWindow(); });
// Tab privat di jendela biasa (#tab): teks menyesuaikan.
if (location.hash === '#tab') {
  document.querySelector('h1').textContent = t('Tab privat terkunci');
  $('close').textContent = t('Tutup tab privat di jendela ini');
}
addEventListener('focus', () => input.focus());
