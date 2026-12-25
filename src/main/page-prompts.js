// Pertanyaan yang diminta halaman web dan tidak disediakan Electron: login HTTP, "Tinggalkan halaman?", dan berbagi layar.
const { app, dialog, desktopCapturer, systemPreferences, shell, webContents } = require('electron');
const { ask } = require('./ask');
const { siteOf } = require('./site-data');
const { t } = require('./i18n');

// find(wc) → TabManager pemilik halaman itu (tab atau jendela intip); blocked(tabs, wc) → jendelanya sedang terkunci.
function install({ find, blocked }) {
  const declined = new WeakMap(); // webContents → Set("host|realm") yang dibatalkan, sampai pindah halaman

  // ---- Login HTTP (Basic/Digest) & proxy ----
  app.on('login', async (e, wc, details, auth, callback) => {
    const tabs = wc && find(wc);
    if (!tabs || blocked(tabs, wc)) return; // tanpa preventDefault: login dibatalkan, halaman 401 tampil
    // Gambar/bingkai dari situs lain tidak boleh memunculkan kotak login (cara umum mencuri kata sandi).
    if (!auth.isProxy && !details.isRequestForNavigation && siteOf(details.url) !== siteOf(wc.getURL())) return;
    const key = `${auth.isProxy ? 'proxy' : details.url && new URL(details.url).origin}|${auth.realm}`;
    if (declined.get(wc)?.has(key)) return;
    e.preventDefault();
    const gone = new AbortController();
    const abort = () => gone.abort();
    wc.once('destroyed', abort);
    const answer = await ask(tabs.win, {
      kind: 'login', proxy: !!auth.isProxy, retry: !details.firstAuthAttempt,
      host: auth.port && ![80, 443].includes(auth.port) ? `${auth.host}:${auth.port}` : auth.host,
      insecure: !auth.isProxy && String(details.url).startsWith('http:'),
    }, gone.signal);
    if (!wc.isDestroyed()) wc.removeListener('destroyed', abort);
    if (answer && typeof answer.user === 'string' && typeof answer.password === 'string') { callback(answer.user, answer.password); return; }
    if (!declined.has(wc)) declined.set(wc, new Set());
    declined.get(wc).add(key);
    callback();
  });

  app.on('web-contents-created', (_e, wc) => {
    wc.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) declined.delete(wc); });
    // ---- Halaman dengan perubahan yang belum disimpan ----
    // Electron membatalkan perpindahan halaman diam-diam; preventDefault di sini berarti "tetap pindah".
    wc.on('will-prevent-unload', (e) => {
      const tabs = find(wc);
      if (!tabs || blocked(tabs, wc)) return;
      const choice = dialog.showMessageBoxSync(tabs.win, {
        type: 'question', buttons: [t('Tinggalkan'), t('Tetap di Sini')], defaultId: 1, cancelId: 1,
        message: t('Tinggalkan halaman ini?'),
        detail: t('Perubahan yang belum disimpan mungkin hilang.'),
      });
      if (choice === 0) e.preventDefault();
      else tabs.emit(); // kolom alamat kembali ke halaman ini
    });
  });
}

// ---- Berbagi layar (getDisplayMedia) ----
// macOS 15+ memakai pemilih bawaan sistem; selain itu pemilih Cell. Izin situsnya sudah ditanyakan sebelumnya (privacy.js).
function setupScreenShare(ses, find) {
  ses.setDisplayMediaRequestHandler(async (request, callback) => {
    const deny = () => { try { callback(null); } catch { /* Electron melempar error saat permintaan ditolak */ } };
    try {
      const wc = request.frame && webContents.fromFrame(request.frame);
      const tabs = wc && find(wc);
      if (!tabs || !request.videoRequested) { deny(); return; }
      if (process.platform === 'darwin' && ['denied', 'restricted'].includes(systemPreferences.getMediaAccessStatus('screen'))) {
        const { response } = await dialog.showMessageBox(tabs.win, {
          type: 'info', buttons: [t('Buka Pengaturan Mac'), t('Batal')], defaultId: 0, cancelId: 1,
          message: t('Cell belum diizinkan merekam layar'),
          detail: t('Nyalakan Cell di Pengaturan Sistem → Privasi & Keamanan → Perekaman Layar, lalu buka ulang Cell.'),
        });
        if (response === 0) shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
        deny();
        return;
      }
      const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 320, height: 200 } });
      const answer = await ask(tabs.win, {
        kind: 'screens', host: new URL(request.securityOrigin).host,
        sources: sources.map((s) => ({ id: s.id, name: s.name, image: s.thumbnail.isEmpty() ? null : s.thumbnail.toDataURL() })),
      });
      const source = sources.find((s) => s.id === answer?.id);
      if (source) callback({ video: source }); else deny();
    } catch (err) {
      console.error('[berbagi layar]', err?.message || err);
      deny();
    }
  }, { useSystemPicker: true });
}

module.exports = { install, setupScreenShare };
