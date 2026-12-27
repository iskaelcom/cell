// Panel kata sandi: pilih akun untuk diisi, atau simpan setelah login.
/* global pw, i18n */
const $ = (id) => document.getElementById(id);
const t = i18n.t;

function account(a, host) {
  const b = document.createElement('button');
  b.className = 'item';
  const name = document.createElement('span'); name.className = 'name';
  name.textContent = a.user === null ? t('Tidak bisa dibuka') : a.user || t('(tanpa nama akun)');
  b.append(name);
  if (a.host !== host) { const sub = document.createElement('span'); sub.className = 'sub'; sub.textContent = t('dari {host}', { host: a.host }); b.append(sub); }
  b.disabled = a.user === null;
  b.onclick = () => pw.send('pw:fill', a.id);
  return b;
}

pw.onState((s) => {
  $('list').replaceChildren();
  $('user').value = ''; $('dots').textContent = '';
  if (!s) return;
  const save = s.mode === 'save';
  $('save').hidden = !save;
  $('list').hidden = save;
  $('manage').hidden = save;
  $('generate').hidden = save || !s.generate;
  $('site').textContent = s.host;
  if (save) {
    $('title').textContent = t(s.update ? 'Perbarui kata sandi?' : 'Simpan kata sandi?');
    $('ok').textContent = t(s.update ? 'Perbarui' : 'Simpan');
    $('never').hidden = s.update;
    $('user').value = s.user;
    $('dots').textContent = '•'.repeat(s.length);
  } else {
    $('title').textContent = t('Isi kata sandi');
    if (s.accounts.length) $('list').append(...s.accounts.map((a) => account(a, s.host)));
    else {
      const p = document.createElement('div'); p.className = 'empty';
      p.textContent = t('Belum ada akun tersimpan untuk situs ini. Setelah kamu login, Cell menawarkan menyimpannya.');
      $('list').append(p);
    }
    (document.querySelector('.item:not([hidden])') || $('manage')).focus();
  }
  requestAnimationFrame(() => pw.send('pw:size', $('panel').getBoundingClientRect().height));
});

$('close').onclick = $('later').onclick = () => pw.send('pw:close');
$('manage').onclick = () => pw.send('pw:manage');
$('generate').onclick = () => pw.send('pw:generate');
$('never').onclick = () => pw.send('pw:never');
$('save').onsubmit = (e) => { e.preventDefault(); pw.send('pw:save', $('user').value); };
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') pw.send('pw:close');
  if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !$('save').hidden) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('.item:not([hidden]):not(:disabled), #manage')];
  all[(all.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
});
