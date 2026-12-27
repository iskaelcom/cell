// Pengaturan → Kata Sandi. Dimuat setelah settings-extras.js.
/* global $, api, t, data, call, toast, setSwitch, isOn, make, removeButton, errorText */
let pwData = { items: [], never: [] };
const PW_ICONS = {
  show: '<path d="M1.8 8s2.2-4.2 6.2-4.2S14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.9"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',
  edit: '<path d="m3 13 .6-2.8 7-7 2.2 2.2-7 7z"/>',
};
const pwIcon = (icon, title, fn) => { const b = make('button', 'remove'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${PW_ICONS[icon]}</svg>`; b.onclick = fn; return b; };
const pwTry = async (promise, done) => {
  try { const r = await promise; if (r && done) toast(done); return r; } catch (e) { toast(errorText(e), 4000); return null; }
};

function editPassword(item) {
  const f = $('pwForm');
  f.reset();
  f.dataset.id = item?.id || '';
  f.elements.host.value = item?.host || '';
  f.elements.user.value = item?.user || '';
  f.elements.password.placeholder = item ? t('Kosongkan kalau tidak diganti') : t('Kata sandi');
  f.elements.password.required = !item;
  f.hidden = false;
  $('pwAdd').hidden = true;
  f.scrollIntoView({ block: 'nearest' });
  f.elements[item ? 'password' : 'host'].focus();
}
const closePwForm = () => { $('pwForm').reset(); $('pwForm').hidden = true; $('pwAdd').hidden = false; };

function pwRow(item) {
  const row = make('div', 'row pw-row');
  const text = make('div', 'text');
  const user = make('div', 'hint', item.user === null ? t('Tidak bisa dibuka') : item.user || t('(tanpa nama akun)'));
  text.append(make('div', 'label', item.host), user);
  const secret = make('code', 'pw-secret');
  secret.hidden = true;
  let timer;
  const hide = () => { clearTimeout(timer); secret.textContent = ''; secret.hidden = true; };
  row.append(text, secret,
    pwIcon('show', t('Lihat kata sandi'), async () => {
      if (!secret.hidden) { hide(); return; }
      const p = await pwTry(api.pw.show(item.id));
      if (p === null) return;
      secret.textContent = p; secret.hidden = false;
      timer = setTimeout(hide, 30_000);
    }),
    pwIcon('copy', t('Salin kata sandi'), () => pwTry(api.pw.copy(item.id), t('Disalin. Dihapus dari papan klip setelah 1 menit.'))),
    pwIcon('edit', t('Ubah'), () => editPassword(item)),
    removeButton(t('Hapus {name}', { name: item.host }), () => pwTry(api.pw.remove(item.id, `${item.host} · ${item.user || ''}`))));
  return row;
}

function showPasswords() {
  const q = $('pwSearch').value.trim().toLowerCase();
  const items = pwData.items.filter((i) => !q || i.host.includes(q) || (i.user || '').toLowerCase().includes(q));
  $('pwCount').textContent = t('{n} akun tersimpan', { n: pwData.items.length });
  $('pwSearchRow').hidden = pwData.items.length < 6;
  $('pwList').replaceChildren(...items.map(pwRow));
  $('pwEmptyRow').hidden = items.length > 0;
  $('pwEmpty').textContent = pwData.items.length ? t('Tidak ada akun yang cocok.') : t('Belum ada. Login di sebuah situs, tambah sendiri, atau impor dari browser lain.');
  $('pwExport').disabled = $('pwRemoveAll').disabled = !pwData.items.length;
  $('pwNever').hidden = !pwData.never.length;
  $('pwNeverList').replaceChildren(...pwData.never.map((host) => {
    const row = make('div', 'row pw-row');
    const text = make('div', 'text'); text.append(make('div', 'label', host));
    row.append(text, removeButton(t('Hapus {name}', { name: host }), () => pwTry(api.pw.neverRemove(host))));
    return row;
  }));
}

let pwLoading = 0;
async function renderPasswords() {
  setSwitch($('pwSwitch'), data.passwords);
  $('pwBody').hidden = !data.passwords;
  if (!data.passwords) { pwData = { items: [], never: [] }; $('pwList').replaceChildren(); return; }
  const n = ++pwLoading;
  const next = await api.pw.list().catch(() => null);
  if (!next || n !== pwLoading) return;
  // Tidak ada yang berganti: kata sandi yang sedang dilihat jangan tertutup.
  if (JSON.stringify(next) === JSON.stringify(pwData) && $('pwList').childElementCount) return;
  pwData = next;
  $('pwAuthHint').hidden = next.touchId;
  showPasswords();
}

$('pwSwitch').onclick = () => call(api.pw.enable(!isOn($('pwSwitch'))).catch((e) => { throw new Error(errorText(e)); }));
$('pwSearch').oninput = showPasswords;
$('pwAdd').onclick = () => editPassword(null);
$('pwCancel').onclick = closePwForm;
$('pwForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  if (await pwTry(api.pw.save({ id: e.target.dataset.id || null, host: f.host.value, user: f.user.value, password: f.password.value }), t('Tersimpan'))) closePwForm();
};
$('pwImport').onclick = () => pwTry(api.pw.import());
$('pwExport').onclick = () => pwTry(api.pw.export(), t('Diekspor. Hapus filenya setelah dipakai.'));
$('pwRemoveAll').onclick = () => pwTry(api.pw.removeAll());
