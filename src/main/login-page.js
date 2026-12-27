// Skrip pengenal formulir login. Dijalankan di dunia preload (page-tools.js), hanya saat fitur kata sandi menyala dan
// halamannya https/lokal. Situs tidak bisa melihatnya. Tugasnya: melapor ada kolom login, mencatat isian saat pengguna
// menekan Masuk, dan mengisi kolom saat diminta Cell. Tidak pernah mengisi sendiri.
const SCRIPT = `(() => {
  if (window.__cellLogin) return;
  const roots = new Set([document]); // dokumen + shadow root yang pernah difokus
  const wasPassword = new WeakSet(); // kolom sandi yang diubah jadi teks oleh tombol "lihat"
  const USER = /user|e-?mail|login|identif|account|akun|phone|ponsel|telepon|no_?hp|nik\\b/i;
  const NOT_PASSWORD = /cvv|cvc|csc|otp|one-?time|captcha|security-?code/i;
  const LOGIN_PAGE = /log-?in|sign-?in|masuk|auth|sso|account|session/i;
  const tokens = (el) => (el.getAttribute('autocomplete') || '').toLowerCase().split(/\\s+/);
  const label = (el) => [el.name, el.id, el.getAttribute('autocomplete'), el.placeholder, el.getAttribute('aria-label')].join(' ');
  const visible = (el) => {
    if (!el.isConnected || el.disabled) return false;
    const r = el.getBoundingClientRect();
    return r.width > 8 && r.height > 8 && getComputedStyle(el).visibility !== 'hidden';
  };
  const inputs = () => [...roots].flatMap((r) => (r === document || r.host?.isConnected ? [...r.querySelectorAll('input')] : (roots.delete(r), [])));
  const isPassword = (el) => {
    if (el.type === 'password') wasPassword.add(el);
    return wasPassword.has(el) && !tokens(el).some((x) => x === 'one-time-code' || x.startsWith('cc-')) && !NOT_PASSWORD.test(el.name + ' ' + el.id);
  };
  const isText = (el) => ['text', 'email', 'tel', ''].includes(el.type) && !isPassword(el) && !tokens(el).includes('one-time-code');
  const scopeOf = (el) => el.form || el.getRootNode();

  // Kolom login yang sedang tampil: { kind, user, passwords, scope } atau null.
  function find() {
    const all = inputs();
    const pw = all.filter((el) => isPassword(el) && visible(el));
    if (pw.length) {
      const focused = pw.find((el) => el.getRootNode().activeElement === el);
      const scope = scopeOf(focused || pw[0]);
      const passwords = pw.filter((el) => scopeOf(el) === scope);
      const fresh = passwords.filter((el) => tokens(el).includes('new-password'));
      const current = passwords.find((el) => tokens(el).includes('current-password'));
      let kind = 'login';
      if (passwords.length > 2 || (fresh.length && current)) kind = 'change';
      else if (fresh.length || passwords.length === 2) kind = 'signup';
      const texts = all.filter((el) => isText(el) && scopeOf(el) === scope);
      const seen = texts.filter((el) => visible(el) && !el.readOnly);
      const before = seen.filter((el) => el.compareDocumentPosition(passwords[0]) & Node.DOCUMENT_POSITION_FOLLOWING);
      const user = seen.find((el) => tokens(el).includes('username')) || seen.find((el) => el.type === 'email' || tokens(el).includes('email'))
        || before.filter((el) => USER.test(label(el))).pop() || before.pop() || null;
      // Login dua langkah: nama akunnya sering ada di kolom tersembunyi atau yang tidak bisa diubah.
      const hidden = user ? null : texts.find((el) => el.value && (tokens(el).includes('username') || el.type === 'email' || USER.test(label(el))));
      return { kind, user, known: hidden?.value || '', passwords, scope };
    }
    const names = all.filter((el) => isText(el) && visible(el) && !el.readOnly);
    const user = names.find((el) => tokens(el).includes('username'))
      || (LOGIN_PAGE.test(location.hostname + location.pathname) && names.filter((el) => USER.test(label(el)) || el.type === 'email').length === 1 && names.find((el) => USER.test(label(el)) || el.type === 'email'));
    return user ? { kind: 'user', user, known: '', passwords: [], scope: scopeOf(user) } : null;
  }

  let last = null;
  function report(force) {
    const kind = find()?.kind || null;
    if (kind === last && !force) return kind;
    last = kind;
    cellSend('pw:fields', kind);
    return kind;
  }
  let timer = null;
  const soon = () => { timer ??= setTimeout(() => { timer = null; report(); }, 400); };

  // Pengguna menekan Masuk / Daftar / Enter.
  let watching = null;
  function attempt() {
    const f = find();
    if (!f) return;
    if (f.scope instanceof HTMLFormElement && !f.scope.noValidate && f.scope.matches(':invalid')) return; // ditahan browser, belum terkirim
    const user = (f.user?.value || f.known || '').trim();
    if (f.kind === 'user') { if (user) cellSend('pw:user', user); return; }
    const values = f.passwords.map((el) => el.value);
    if (!values.some(Boolean)) return;
    const fresh = f.passwords.find((el) => tokens(el).includes('new-password'));
    let kind = f.kind;
    let password = values[0];
    let old = '';
    if (fresh) password = fresh.value;
    else if (values.length > 2) password = values[1];
    else if (values.length === 2 && values[0] !== values[1]) { password = values[1]; kind = 'change'; }
    if (kind === 'change') old = (f.passwords.find((el) => tokens(el).includes('current-password')) || f.passwords[0]).value;
    if (!password) return;
    cellSend('pw:attempt', { kind, user, password, old });
    // Situs tanpa pindah halaman: kolom sandinya hilang selama 1,5 detik = berhasil.
    clearInterval(watching);
    let gone = 0;
    let left = 120;
    watching = setInterval(() => {
      const k = report();
      gone = k && k !== 'user' ? 0 : gone + 1;
      if (gone >= 3) cellSend('pw:gone');
      if (gone >= 3 || !--left) clearInterval(watching);
    }, 500);
  }

  let touched = 0; // klik/ketikan asli terakhir
  const NOT_SUBMIT = /cancel|batal|close|tutup|forgot|lupa|show|tampil|lihat|hide|sembunyi|toggle|reveal/i;
  const on = {
    focusin: (e) => {
      const el = e.composedPath()[0];
      const root = el?.getRootNode?.();
      if (root instanceof ShadowRoot && !roots.has(root)) { roots.add(root); observer.observe(root, { childList: true, subtree: true }); }
      if (el instanceof HTMLInputElement) soon();
    },
    // Klik buatan skrip situs juga menghasilkan submit "tepercaya", jadi harus ada klik/ketikan asli barusan.
    submit: (e) => { if (e.isTrusted && Date.now() - touched < 3000) attempt(); },
    pointerdown: (e) => { if (e.isTrusted) touched = Date.now(); },
    keydown: (e) => { if (e.isTrusted) touched = Date.now(); if (e.isTrusted && e.key === 'Enter' && !e.isComposing && e.composedPath()[0] instanceof HTMLInputElement) attempt(); },
    click: (e) => {
      if (!e.isTrusted) return;
      const b = e.composedPath().find((x) => x instanceof Element && x.matches('button, input[type=submit], input[type=button], input[type=image], [role=button], a'));
      if (b && !NOT_SUBMIT.test([b.textContent.slice(0, 80), b.value, b.id, b.className?.baseVal ?? b.className, b.title, b.getAttribute('aria-label')].join(' '))) attempt();
    },
    pageshow: (e) => { if (e.persisted) report(true); }, // "Kembali" dari cache
  };
  const observer = new MutationObserver(soon);
  observer.observe(document, { childList: true, subtree: true });
  for (const [type, fn] of Object.entries(on)) window.addEventListener(type, fn, true);

  const put = (el, value) => {
    el.focus();
    el.value = value; // dari dunia ini memakai setter asli, jadi React dkk. melihat perubahannya
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  window.__cellLogin = {
    // what: 'account' = isi akun tersimpan; 'new' = isi kata sandi baru di semua kolom kata sandi baru.
    fill({ origin, what, user, password }) {
      if (location.origin !== origin) return null;
      const f = find();
      if (!f) return null;
      const done = { user: false, password: false };
      if (what === 'account' && user && f.user) { put(f.user, user); done.user = true; }
      const targets = what === 'new'
        ? (f.kind === 'change' ? f.passwords.filter((el) => (f.passwords.some((x) => tokens(x).includes('new-password')) ? tokens(el).includes('new-password') : el !== f.passwords[0])) : f.passwords)
        : f.passwords.slice(0, 1);
      for (const el of targets) { put(el, password); done.password = true; }
      return done;
    },
    stop() {
      observer.disconnect(); clearInterval(watching); clearTimeout(timer);
      for (const [type, fn] of Object.entries(on)) window.removeEventListener(type, fn, true);
      delete window.__cellLogin;
    },
  };
  report();
})()`;

module.exports = { SCRIPT };
