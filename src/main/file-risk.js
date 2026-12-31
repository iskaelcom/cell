// Unduhan yang bisa menjalankan program: tanya dulu sebelum dibuka, terutama kalau namanya menipu (faktur.pdf.exe).
const { dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { t } = require('./i18n');

// .dmg, .zip, dan .iso tidak termasuk: membukanya hanya menampilkan isinya.
const PROGRAM = new Set(['exe', 'msi', 'msix', 'appx', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'hta', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'ps1', 'reg', 'lnk', 'jar', 'jnlp',
  'app', 'pkg', 'mpkg', 'command', 'tool', 'terminal', 'workflow', 'action', 'scpt', 'scptd', 'applescript', 'sh', 'bash', 'zsh', 'py', 'rb', 'pl', 'fileloc', 'inetloc', 'webloc', 'mobileconfig', 'appimage', 'deb', 'rpm', 'run', 'desktop', 'url']);
const MACRO = new Set(['docm', 'dotm', 'xlsm', 'xltm', 'xlam', 'pptm', 'potm', 'ppsm']);
const HARMLESS = /^(pdf|docx?|xlsx?|pptx?|rtf|odt|txt|csv|jpe?g|png|gif|webp|heic|bmp|svg|mp[34]|mov|mkv|avi|m4a|wav|zip|rar|7z)$/;
const BINARY = /^(pdf|docx?|xlsx?|pptx?|odt|jpe?g|png|gif|webp|heic|bmp|mp[34]|mov|mkv|avi|m4a|wav|zip|rar|7z)$/; // isinya tidak mungkin diawali tanda program
const HIDDEN = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u00ad\ufeff]/; // huruf tak terlihat yang bisa membalik urutan nama

const extOf = (name) => path.extname(String(name).trimEnd()).slice(1).toLowerCase();
const shown = (name) => String(name).replace(new RegExp(HIDDEN, 'g'), '').replace(/\s{2,}/g, ' ');

// null | { kind: 'program' | 'macro' | 'disguise', ext, as } ; as: jenis yang ditirunya.
function inspect(name) {
  const clean = shown(name);
  const ext = extOf(clean);
  const risky = PROGRAM.has(ext) || MACRO.has(ext);
  const before = extOf(clean.slice(0, -(ext.length + 1)).replace(/\s*\(\d+\)\s*$/, '')); // "faktur.pdf (1).exe": diunduh dua kali
  if (risky && HARMLESS.test(before)) return { kind: 'disguise', ext, as: before };
  if (HIDDEN.test(name)) return { kind: 'disguise', ext, as: null };
  if (risky && /\s{3,}/.test(name)) return { kind: 'disguise', ext, as: null };
  return PROGRAM.has(ext) ? { kind: 'program', ext } : MACRO.has(ext) ? { kind: 'macro', ext } : null;
}

// Isi file: program yang diberi nama seperti dokumen atau gambar, atau yang namanya tidak menunjukkan jenisnya.
function inspectFile(file, name = path.basename(file)) {
  const risk = inspect(name);
  const ext = extOf(name);
  if (risk || (HARMLESS.test(ext) && !BINARY.test(ext))) return risk; // teks biasa: tidak perlu dilihat isinya
  let head;
  try { const fd = fs.openSync(file, 'r'); try { head = Buffer.alloc(4); fs.readSync(fd, head, 0, 4, 0); } finally { fs.closeSync(fd); } } catch { return null; }
  const magic = head.toString('hex');
  const program = magic.startsWith('4d5a') || magic === '7f454c46' || ['feedface', 'feedfacf', 'cefaedfe', 'cffaedfe', 'cafebabe'].includes(magic) || magic.startsWith('2321');
  if (!program) return null;
  return BINARY.test(ext) ? { kind: 'disguise', ext: null, as: ext } : { kind: 'program', ext: null }; // tanpa akhiran nama, atau akhiran yang tidak dikenal
}

const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };

// Buka file unduhan. Yang berisiko: tanya dulu.
async function open(win, { path: file, filename, page, url }) {
  const risk = inspectFile(file, filename);
  if (risk) {
    const host = hostOf(page) || hostOf(url);
    const why = {
      disguise: risk.ext === null ? t('File ini bernama .{as}, tapi isinya sebuah program. Ini cara yang sering dipakai untuk menipu.', { as: risk.as })
        : risk.as ? t('Namanya dibuat mirip file .{as}, padahal ini file .{ext} yang bisa menjalankan program. Ini cara yang sering dipakai untuk menipu.', { as: risk.as, ext: risk.ext })
          : t('Nama file ini berisi huruf atau spasi tersembunyi supaya jenis aslinya tidak kelihatan. Ini cara yang sering dipakai untuk menipu.'),
      program: risk.ext === null ? t('File ini sebuah program dan bisa berjalan di komputermu. Buka hanya kalau kamu percaya sumbernya.') : t('File .{ext} bisa menjalankan program di komputermu. Buka hanya kalau kamu percaya sumbernya.', { ext: risk.ext }),
      macro: t('File .{ext} bisa berisi macro, yaitu program kecil di dalam dokumen. Buka hanya kalau kamu percaya sumbernya.', { ext: risk.ext }),
    }[risk.kind];
    const options = {
      type: 'warning', buttons: [t('Batal'), t('Tampilkan di Folder'), t('Tetap Buka')], defaultId: 0, cancelId: 0,
      message: t(risk.kind === 'disguise' ? 'Hati-hati, "{name}" menyamar' : 'Buka "{name}"?', { name: shown(filename) }),
      detail: host ? `${why}\n\n${t('Diunduh dari {host}', { host })}` : why,
    };
    const { response } = await (win && !win.isDestroyed() ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
    if (response === 1) shell.showItemInFolder(file);
    if (response !== 2) return;
  }
  if (fs.existsSync(file)) shell.openPath(file);
}

module.exports = { inspect, inspectFile, open, shown };
