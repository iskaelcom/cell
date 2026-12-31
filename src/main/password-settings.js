// Pengaturan → Kata Sandi: daftar, lihat/salin, ubah, impor & ekspor CSV. raw/handle: lihat settings-page.js.
const { app, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const passwords = require('./passwords');
const settings = require('./settings');
const { t } = require('./i18n');

function registerPasswordIpc({ raw, handle, winFor, stamp }) {
  const need = async () => { if (!(await passwords.authorize(passwords.reason()))) throw new Error(t('Dibatalkan')); };
  const friendly = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { throw new Error(t(e.message)); } };
  const confirm = async (message, detail, button) => (await dialog.showMessageBox(winFor(), {
    type: 'warning', buttons: [button, t('Batal')], defaultId: 1, cancelId: 1, message, detail,
  })).response === 0;

  handle('cs:pwEnable', friendly(async (on) => {
    if (on) await passwords.available(); // Keychain tidak bisa dipakai: fitur tidak dinyalakan
    settings.set('passwords', !!on);
  }));
  raw('cs:pwList', async () => ({ items: await passwords.list(), never: passwords.never(), touchId: process.platform === 'darwin' }));
  raw('cs:pwShow', friendly(async (id) => { await need(); return (await passwords.secret(String(id)))?.password ?? null; }));
  raw('cs:pwCopy', friendly(async (id) => {
    await need();
    const s = await passwords.secret(String(id));
    if (s) passwords.copy(s.password);
    return !!s;
  }));
  // Mengubah akun yang ada juga perlu izin: memindahkannya ke alamat lain sama saja dengan membukanya.
  raw('cs:pwSave', friendly(async (entry) => {
    const id = entry?.id ? String(entry.id) : null;
    const host = passwords.hostFrom(entry?.host);
    if (!host) throw new Error('Alamat situs tidak dikenali');
    let password = String(entry?.password ?? '');
    if (id) {
      await need();
      const old = await passwords.secret(id);
      if (!old) return false;
      password ||= old.password;
    }
    await passwords.put({ id, host, user: entry?.user, password });
    return true;
  }));
  raw('cs:pwRemove', async (id, name) => {
    if (!(await confirm(t('Hapus akun ini?'), String(name || '').slice(0, 300), t('Hapus')))) return false;
    passwords.remove(String(id));
    return true;
  });
  raw('cs:pwRemoveAll', friendly(async () => {
    if (!(await confirm(t('Hapus semua {n} kata sandi?', { n: passwords.count() }), t('Tidak bisa dibatalkan. Ekspor dulu kalau kamu masih membutuhkannya.'), t('Hapus Semua')))) return false;
    await need();
    passwords.removeAll();
    return true;
  }));
  raw('cs:pwNeverRemove', (host) => { passwords.setNever(String(host), false); return true; });

  raw('cs:pwImport', friendly(async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(winFor(), {
      title: t('Impor kata sandi dari CSV'), filters: [{ name: 'CSV', extensions: ['csv'] }], properties: ['openFile'],
    });
    if (canceled || !filePaths[0]) return null;
    const file = filePaths[0];
    if (fs.statSync(file).size > 20 * 1024 * 1024) throw new Error('File CSV terlalu besar (maksimal 20 MB)');
    const result = await passwords.importCsv(fs.readFileSync(file, 'utf8'));
    // File CSV berisi kata sandi tanpa enkripsi: tawarkan membuangnya.
    const { response } = await dialog.showMessageBox(winFor(), {
      type: 'info', buttons: [t('Pindahkan ke Sampah'), t('Biarkan')], defaultId: 0, cancelId: 1,
      message: t('{n} akun diimpor, {m} dilewati', { n: result.added, m: result.skipped }),
      detail: t('File “{file}” berisi kata sandi yang bisa dibaca siapa saja. Sebaiknya dibuang, lalu kosongkan Sampah.', { file: path.basename(file) }),
    });
    if (response === 0) await shell.trashItem(file);
    return result;
  }));
  raw('cs:pwExport', friendly(async () => {
    if (!(await confirm(t('Ekspor kata sandi ke file CSV?'), t('Isi file ini tidak terenkripsi: siapa pun yang membukanya bisa membaca semua kata sandimu. Hapus setelah selesai dipakai.'), t('Ekspor')))) return null;
    await need();
    const { canceled, filePath } = await dialog.showSaveDialog(winFor(), {
      title: t('Ekspor kata sandi'), defaultPath: path.join(app.getPath('downloads'), `Kata Sandi Cell ${stamp()}.csv`), filters: [{ name: 'CSV', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return null;
    const skipped = [];
    const text = await passwords.exportCsv(skipped);
    fs.rmSync(filePath, { force: true }); // izin file lama tidak ikut terpakai
    fs.writeFileSync(filePath, text, { mode: 0o600 });
    if (skipped.length) await dialog.showMessageBox(winFor(), { type: 'warning', message: t('{n} akun tidak ikut diekspor', { n: skipped.length }), detail: [t('Kata sandinya tidak bisa dibuka. Akun lain tetap tersimpan di file.'), ...skipped.slice(0, 10).map((h) => `• ${h}`), ...(skipped.length > 10 ? ['…'] : [])].join('\n') });
    return filePath;
  }));
}

module.exports = { registerPasswordIpc };
