// Jendela tanya: login HTTP atau pilih layar/jendela untuk dibagikan.
const $ = (id) => document.getElementById(id);
const t = (s, v) => window.i18n?.t(s, v) ?? s;
const cancel = () => window.ask.done(null);

document.querySelectorAll('.cancel').forEach((b) => { b.onclick = cancel; });
addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel(); });

function login(s) {
  $('loginTitle').textContent = t(s.proxy ? 'Proxy {host} meminta login' : 'Masuk ke {host}', { host: s.host });
  $('loginHint').textContent = s.insecure ? t('Sambungan ke situs ini tidak aman: kata sandi bisa terbaca pihak lain di jaringan.') : t('Situs ini meminta nama pengguna dan kata sandi.');
  if (s.proxy) $('loginHint').hidden = true;
  $('loginHint').classList.toggle('warn', !!s.insecure);
  $('retry').hidden = !s.retry;
  $('login').onsubmit = (e) => { e.preventDefault(); window.ask.done({ user: $('user').value, password: $('password').value }); };
  $('login').hidden = false;
  $('user').focus();
}

function screens(s) {
  let chosen = null;
  $('screenHint').textContent = t('{host} akan melihat layar atau jendela yang kamu pilih.', { host: s.host });
  $('sources').replaceChildren(...s.sources.map((src) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'source';
    b.setAttribute('role', 'option');
    const pic = document.createElement(src.image ? 'img' : 'div');
    pic.className = 'pic';
    if (src.image) { pic.src = src.image; pic.alt = ''; }
    const name = document.createElement('span');
    name.textContent = src.name;
    b.append(pic, name);
    b.title = src.name;
    b.onclick = () => {
      chosen = src.id;
      for (const x of $('sources').children) x.setAttribute('aria-selected', String(x === b));
      $('share').disabled = false;
    };
    b.ondblclick = () => window.ask.done({ id: src.id });
    return b;
  }));
  $('screens').onsubmit = (e) => { e.preventDefault(); if (chosen) window.ask.done({ id: chosen }); };
  $('screens').hidden = false;
}

function rename(s) {
  $('nameText').value = s.value;
  $('nameText').placeholder = s.original;
  $('name').onsubmit = (e) => { e.preventDefault(); window.ask.done({ name: $('nameText').value }); };
  $('name').hidden = false;
  $('nameText').select();
}

window.ask.get().then((s) => { if (s) ({ login, screens, name: rename })[s.kind](s); });
