// Kata sandi di tab: ikon kunci, isi, dan tawaran menyimpan. Dipasang ke TabManager (tabs.js).
const passwords = require('./passwords');
const { SCRIPT } = require('./login-page');
const { run } = require('./page-tools');
const { t } = require('./i18n');

const KEEP = 2 * 60_000; // isian login yang belum disimpan dilupakan setelah 2 menit
const KEEP_USER = 10 * 60_000; // nama akun dari langkah pertama login dua langkah
const FORMS = ['login', 'signup', 'change'];
const pwOf = (tab) => (tab.pw ??= { kind: null, script: false, pending: null, offer: null, user: null, timer: null });
const originOf = (url) => { try { return new URL(url).origin; } catch { return null; } };
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

const passwordMethods = {
  // Pasang skrip pengenal login di halaman ini (sekali per halaman).
  watchLogin(tab) {
    const wc = tab.view.webContents;
    if (!passwords.enabled() || tab.internal || wc.isDestroyed() || !passwords.placeOf(wc.getURL())) return;
    const pw = pwOf(tab);
    if (pw.script) return;
    pw.script = true;
    run(wc, SCRIPT);
  },

  // Fitur dinyalakan/dimatikan: halaman yang sudah terbuka ikut.
  syncPasswords() {
    for (const tab of this.panes) {
      if (passwords.enabled()) { if (!tab.slept && !tab.sleeping) this.watchLogin(tab); continue; }
      if (!tab.pw) continue;
      this.forgetLogin(tab);
      if (tab.pw.script && !tab.view.webContents.isDestroyed()) run(tab.view.webContents, 'window.__cellLogin?.stop()');
      tab.pw = null;
    }
    if (!passwords.enabled()) this.passwordPanel?.hide();
  },

  // Halaman baru di tab ini.
  loginNavigated(tab) {
    if (!tab.pw) return;
    tab.pw.kind = null;
    tab.pw.script = false;
    if (this.passwordPanel?.mode === 'list' && this.passwordPanel.tab === tab) this.passwordPanel.hide();
    if (tab.pw.pending) this.checkLoginSoon(tab, 4000); // halaman yang tidak pernah siap tetap ditawari
  },
  loginReady(tab) {
    this.watchLogin(tab);
    if (tab.pw?.pending) this.checkLoginSoon(tab, 1200); // beri waktu formulirnya muncul lagi (login gagal)
  },

  forgetLogin(tab) {
    const pw = tab.pw;
    if (!pw) return;
    clearTimeout(pw.timer); clearTimeout(pw.expire);
    pw.pending = null;
    pw.offer = null;
    if (this.passwordPanel?.mode === 'save' && this.passwordPanel.tab === tab) this.passwordPanel.hide();
  },

  // Pesan dari skrip di halaman. url: alamat bingkai pengirim.
  loginMessage(tab, what, value, url) {
    if (!passwords.enabled() || tab.internal) return;
    const place = passwords.placeOf(url);
    if (!place) return;
    const pw = pwOf(tab);
    if (what === 'pw:fields') {
      pw.kind = [...FORMS, 'user'].includes(value) ? value : null;
      // Formulir login muncul lagi: loginnya gagal, tawaran ditarik.
      if (pw.offer?.kind === 'login' && pw.kind === 'login' && passwords.sameSite(pw.offer.url, url)) this.forgetLogin(tab);
      this.emit();
      return;
    }
    if (tab.private || passwords.isNever(place.host)) return; // tidak pernah dicatat
    if (what === 'pw:user') pw.user = { url, value: text(value, 300), at: Date.now() };
    if (what === 'pw:attempt' && value && FORMS.includes(value.kind) && text(value.password, 2001).length <= 2000 && value.password) {
      const earlier = pw.user && Date.now() - pw.user.at < KEEP_USER && passwords.sameSite(pw.user.url, url) ? pw.user.value : '';
      this.forgetLogin(tab);
      pw.pending = { url, host: place.host, kind: value.kind, user: text(value.user, 300) || earlier, password: text(value.password, 2000), old: text(value.old, 2000) };
      pw.expire = setTimeout(() => this.forgetLogin(tab), KEEP);
    }
    if (what === 'pw:gone' && pw.pending) this.checkLoginSoon(tab, 0);
  },

  checkLoginSoon(tab, ms) {
    clearTimeout(tab.pw.timer);
    tab.pw.timer = setTimeout(() => this.checkLogin(tab).catch(() => {}), ms);
  },

  // Loginnya berhasil? Tawarkan menyimpan, atau memperbarui kalau kata sandinya berganti.
  async checkLogin(tab) {
    const pw = tab.pw;
    const p = pw?.pending;
    if (!p || !this.panes.includes(tab)) return;
    const again = p.kind === 'login' ? FORMS.includes(pw.kind) : pw.kind === p.kind;
    if (again && passwords.sameSite(p.url, tab.url)) { this.forgetLogin(tab); return; }
    const target = await passwords.match(p);
    if (tab.pw?.pending !== p || !passwords.enabled()) return;
    if (target.same) { passwords.touch(target.id); this.forgetLogin(tab); return; }
    pw.pending = null;
    pw.offer = { ...p, id: target.id, user: target.user ?? p.user, update: !!target.id };
    if (this.active === tab) this.passwordPanel?.showSave(tab);
  },

  // Kembali ke tab yang masih punya tawaran.
  resumeOffer() {
    if (this.active?.pw?.offer) this.passwordPanel?.showSave(this.active);
  },

  async saveOffer(tab, user) {
    const o = tab.pw?.offer;
    if (!o) return;
    this.forgetLogin(tab);
    try {
      await passwords.put({ id: o.update && user === o.user ? o.id : null, host: o.update && user === o.user ? passwords.hostOf(o.id) || o.host : o.host, user, password: o.password });
      this.flash(t(o.update ? 'Kata sandi diperbarui' : 'Kata sandi disimpan'), true);
    } catch (e) { this.flash(t(e.message), true); }
  },

  // ---- Ikon & daftar ----
  passwordState() {
    const tab = this.active;
    if (!passwords.enabled() || !tab?.pw?.kind || tab.internal || tab.reader || this.locked || (this.privateLocked && tab.private)) return null;
    const has = passwords.itemsFor(tab.view.webContents.getURL()).length > 0;
    return has || tab.pw.kind !== 'user' ? { has } : null;
  },

  togglePasswords(right) {
    const tab = this.active;
    if (!passwords.enabled() || !tab) return;
    if (!passwords.placeOf(tab.view.webContents.getURL()) || tab.internal) { this.flash(t('Kata sandi hanya bisa diisi di situs https atau alamat lokal'), true); return; }
    this.passwordPanel?.toggleList(tab, Number.isFinite(right) ? right : null);
  },

  // Kata sandi acak hanya ditawarkan kalau nanti juga bisa disimpan.
  canGenerate(tab) {
    const place = passwords.placeOf(tab.view.webContents.getURL());
    return !tab.private && ['signup', 'change'].includes(tab.pw?.kind) && !!place && !passwords.isNever(place.host);
  },

  // id: akun tersimpan; null: kata sandi acak baru.
  async fillPassword(tab, id) {
    const wc = tab.view.webContents;
    const url = wc.getURL();
    const origin = originOf(url);
    let s;
    if (id === null) { if (!this.canGenerate(tab)) return; s = { password: passwords.generate() }; }
    else {
      if (!passwords.itemsFor(url).some((i) => i.id === id)) return; // akun situs lain tidak pernah diisi
      try { s = await passwords.secret(id); } catch (e) { this.flash(t(e.message), true); return; }
    }
    // Halaman bisa berpindah selagi dibuka: dicek lagi di sini dan sekali lagi di dalam halamannya.
    if (!s || wc.isDestroyed() || originOf(wc.getURL()) !== origin) return;
    wc.focus();
    const done = await run(wc, `window.__cellLogin?.fill(${JSON.stringify({ origin, what: id === null ? 'new' : 'account', user: s.user || '', password: s.password })}) || null`);
    if (!done?.user && !done?.password) { this.flash(t('Kolom login tidak ditemukan di halaman ini'), true); return; }
    if (id !== null) passwords.touch(id);
    else this.flash(t('Kata sandi kuat diisi. Setelah kamu mendaftar, Cell menawarkan menyimpannya.'), true);
  },
};

module.exports = { passwordMethods };
