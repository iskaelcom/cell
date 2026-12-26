// Bacakan halaman (opsional, Pengaturan → Tab & Jendela) dengan suara bawaan sistem, tanpa internet.
// Dibacakan per kalimat; di Mode Baca kalimat yang sedang dibaca ditandai.
const settings = require('./settings');
const { t } = require('./i18n');

const RATES = [0.8, 1, 1.25, 1.5, 2];
const enabled = () => settings.get('readAloud') === true;
const rate = () => (RATES.includes(settings.get('readAloudRate')) ? settings.get('readAloudRate') : 1);

// Isi artikel (HTML bersih dari Mode Baca) → paragraf teks.
function paragraphs(html) {
  return html.replace(/<\/(p|div|li|h[1-6]|blockquote|figcaption|tr|td|th|pre|dd|dt)>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .split('\n').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// Berjalan di dunia preload (999): `cellSend` disediakan preload/page.js.
function pageScript(o) {
  window.__cellSpeak?.stop();
  const synth = window.speechSynthesis;
  const blocks = []; // { text, at(i) → [node, offset] | null }
  if (o.mode === 'selection') for (const s of String(getSelection()).split('\n')) blocks.push({ text: s });
  else if (o.mode === 'page') for (const s of o.paragraphs) blocks.push({ text: s });
  else {
    const SEL = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,td,th,dt,dd,pre,div';
    for (const el of document.querySelectorAll('main > h1.title, main > article, main > article *')) {
      if (!el.matches('article') && !el.matches(SEL)) continue;
      const nodes = [], offs = [];
      let text = '';
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest(SEL + ',article') === el ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT));
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let i = 0; i < n.nodeValue.length; i++) { text += n.nodeValue[i]; nodes.push(n); offs.push(i); }
      blocks.push({ text, at: (i) => [nodes[i], offs[i]] });
    }
  }

  // Bahasa: dihitung dari kata umum (atribut lang situs sering salah), lalu baru atribut lang.
  const all = blocks.map((b) => b.text).join(' ').slice(0, 20000).toLowerCase();
  const count = (re) => (all.match(re) || []).length;
  const id = count(/\b(yang|dan|di|ke|dengan|untuk|ini|itu|dari|adalah|pada|tidak|akan)\b/g);
  const en = count(/\b(the|and|of|to|is|that|for|with|was|are|this|it)\b/g);
  const lang = id > en ? 'id' : en > id ? 'en' : (o.lang || document.documentElement.lang || o.ui).slice(0, 2).toLowerCase();

  const parts = [];
  const seg = new Intl.Segmenter(lang, { granularity: 'sentence' });
  for (const b of blocks) {
    for (const { segment, index } of seg.segment(b.text)) {
      const text = segment.trim();
      if (!/[\p{L}\p{N}]/u.test(text)) continue;
      const start = index + segment.indexOf(text);
      parts.push({ text, range: b.at && (() => { const r = new Range(); r.setStart(...b.at(start)); const [n, i] = b.at(start + text.length - 1); r.setEnd(n, i + 1); return r; }) });
    }
  }
  if (!parts.length) return 'empty';

  // ---- Bilah kontrol (shadow DOM: gaya situs tidak ikut campur) ----
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`.bar { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647; display: flex; align-items: center; gap: 2px; padding: 5px;
      border-radius: 22px; background: rgba(30,30,32,.9); color: #fff; font: 500 13px -apple-system, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.3); }
    button { min-width: 34px; height: 34px; padding: 0 9px; border: 0; border-radius: 17px; background: none; color: inherit; font: inherit; }
    button:hover { background: rgba(255,255,255,.16); }
    .msg { padding: 0 6px 0 12px; max-width: 420px; line-height: 1.4; }
    svg { width: 16px; height: 16px; display: block; margin: auto; fill: currentColor; }`);
  root.adoptedStyleSheets = [sheet];
  const bar = document.createElement('div');
  bar.className = 'bar';
  root.append(bar);
  const NS = 'http://www.w3.org/2000/svg';
  const ICON = { pause: 'M4 3h3v10H4zM9 3h3v10H9z', play: 'M5 3l8 5-8 5z', prev: 'M4 3h2v10H4zM13 3v10L7 8z', next: 'M10 3h2v10h-2zM3 3l6 5-6 5z', close: 'M4.4 3.3 8 6.9l3.6-3.6 1.1 1.1L9.1 8l3.6 3.6-1.1 1.1L8 9.1l-3.6 3.6-1.1-1.1L6.9 8 3.3 4.4z' };
  const setIcon = (b, name) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 16 16'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICON[name]); s.append(p); b.replaceChildren(s); };
  const button = (name, title, fn) => { const b = document.createElement('button'); b.type = 'button'; b.title = title; b.setAttribute('aria-label', title); if (name) setIcon(b, name); b.onclick = fn; bar.append(b); return b; };

  let at = 0, playing = true, rate = o.rate, voice = null, turn = 0, current = null;
  const mark = () => {
    CSS.highlights?.delete('cell-speak');
    const r = playing && parts[at]?.range?.();
    if (!r) return;
    CSS.highlights.set('cell-speak', new Highlight(r));
    const box = r.getBoundingClientRect();
    if (box.top < 70 || box.bottom > innerHeight - 90) scrollBy({ top: box.top - innerHeight / 3, behavior: 'smooth' });
  };
  // Jeda = berhenti lalu mengulang kalimatnya: pause() bawaan tidak bisa diandalkan di semua suara.
  function speak() {
    const mine = ++turn;
    synth.cancel();
    mark();
    if (!playing) return;
    current = new SpeechSynthesisUtterance(parts[at].text);
    current.voice = voice; current.lang = voice.lang; current.rate = rate;
    current.onend = () => { if (mine !== turn) return; if (at + 1 < parts.length) { at++; speak(); } else stop(); };
    current.onerror = (e) => { if (mine === turn && !['canceled', 'interrupted'].includes(e.error)) message(o.L.failed); };
    synth.speak(current);
  }
  const move = (d) => { at = Math.min(parts.length - 1, Math.max(0, at + d)); speak(); };
  function stop() {
    turn++;
    synth.cancel();
    CSS.highlights?.delete('cell-speak');
    host.remove();
    removeEventListener('pagehide', stop);
    if (window.__cellSpeak === me) delete window.__cellSpeak;
  }
  function message(text) {
    turn++;
    synth.cancel();
    const m = document.createElement('span'); m.className = 'msg'; m.textContent = text;
    bar.replaceChildren(m);
    button('close', o.L.stop, stop);
  }
  const me = { stop, state: () => ({ at, playing, rate, lang, voice: voice?.name, total: parts.length, text: parts[at].text }), root };
  window.__cellSpeak = me;

  button('prev', o.L.prev, () => move(-1));
  const toggle = button('pause', o.L.pause, () => { playing = !playing; setIcon(toggle, playing ? 'pause' : 'play'); toggle.title = playing ? o.L.pause : o.L.play; speak(); });
  button('next', o.L.next, () => move(1));
  const label = () => `${String(rate).replace('.', o.ui === 'en' ? '.' : ',')}×`;
  const speed = button(null, o.L.speed, () => { rate = o.rates[(o.rates.indexOf(rate) + 1) % o.rates.length]; speed.textContent = label(); globalThis.cellSend?.('speakRate', rate); speak(); });
  speed.textContent = label();
  button('close', o.L.stop, stop);
  document.documentElement.append(host);
  addEventListener('pagehide', stop);

  // Suara di perangkat yang paling bagus untuk bahasa itu. Daftarnya kadang baru siap sesaat kemudian.
  const pick = () => {
    const own = synth.getVoices().filter((v) => v.localService && v.lang.toLowerCase().replace('_', '-').split('-')[0] === lang);
    const score = (v) => (/premium/i.test(v.name) ? 8 : 0) + (/enhanced|ditingkatkan/i.test(v.name) ? 4 : 0) + (v.default ? 2 : 0) + (/^(Samantha|Damayanti|Microsoft)/.test(v.name) ? 1 : 0);
    return own.sort((a, b) => score(b) - score(a))[0];
  };
  let tries = 0;
  (function begin() {
    if (window.__cellSpeak !== me) return;
    voice = pick();
    if (voice) speak();
    else if (++tries < 15) setTimeout(begin, 100);
    else message(o.L.noVoice.replace('{lang}', new Intl.DisplayNames([o.ui], { type: 'language' }).of(lang) || lang));
  })();
  return 'ok';
}

function script(mode, { list = null, lang = '' } = {}) {
  const mac = process.platform === 'darwin';
  return `(${pageScript})(${JSON.stringify({
    mode, paragraphs: list, lang, rate: rate(), rates: RATES, ui: require('./i18n').lang(),
    L: {
      pause: t('Jeda'), play: t('Lanjutkan'), prev: t('Kalimat sebelumnya'), next: t('Kalimat berikutnya'), speed: t('Kecepatan'), stop: t('Berhenti'), failed: t('Suara gagal diputar'),
      noVoice: mac ? t('Suara {lang} belum ada. Unduh di Pengaturan Sistem → Aksesibilitas → Konten Lisan → Suara Sistem.') : t('Suara {lang} belum ada. Tambahkan di pengaturan bahasa & suara komputermu.'),
    },
  })})`;
}

module.exports = { RATES, enabled, rate, paragraphs, script };
