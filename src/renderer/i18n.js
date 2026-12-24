// Menerjemahkan teks statis di HTML (isi teks, placeholder, title) memakai kamus dari preload.
// Dimuat sebelum skrip halaman; teks dinamis memakai window.i18n.t(...).
// Di Windows/Linux, simbol shortcut macOS (⌘ ⌥ ⇧ ⌃) di semua teks — termasuk yang muncul belakangan — diganti Ctrl+/Alt+/Shift+.
(() => {
  const MAC = /Mac/i.test(navigator.platform);
  const MOD = { '⌘': 'Ctrl', '⌃': 'Ctrl', '⌥': 'Alt', '⇧': 'Shift' };
  const ORDER = ['Ctrl', 'Alt', 'Shift'];
  const SYM = /[⌃⌥⇧⌘]/;
  const keys = (text) => (MAC || typeof text !== 'string' || !SYM.test(text) ? text : text.replace(/[⌃⌥⇧⌘]+/g, (m, at, s) => {
    const next = s[at + m.length] || '';
    const mods = m === '⌃' && /\d/.test(next) ? ['Alt'] : [...new Set([...m].map((c) => MOD[c]))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    return mods.join('+') + (next && !/[\s+]/.test(next) ? '+' : '');
  }));
  window.cellKeys = keys;
  if (!MAC) document.documentElement.classList.add('not-mac');

  // Teks versi Windows/Linux di HTML: data-win (isi) & data-win-title (title), misalnya "Mac" → "komputer".
  if (!MAC) {
    document.querySelectorAll('[data-win]').forEach((el) => { el.textContent = el.dataset.win; });
    document.querySelectorAll('[data-win-title]').forEach((el) => { el.title = el.dataset.winTitle; });
    document.querySelectorAll('template').forEach((tpl) => {
      tpl.content.querySelectorAll('[data-win]').forEach((el) => { el.textContent = el.dataset.win; });
      tpl.content.querySelectorAll('[data-win-title]').forEach((el) => { el.title = el.dataset.winTitle; });
    });
  }

  const i18n = window.i18n;
  if (i18n) document.documentElement.lang = i18n.lang;
  const tr = (s) => {
    const key = s.trim();
    if (!key || !i18n) return keys(s);
    const out = i18n.t(key);
    return keys(out === key ? s : s.replace(key, out));
  };
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const walk = (root) => {
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeValue = tr(n.nodeValue);
    root.querySelectorAll?.('[placeholder],[title],[aria-label]').forEach((el) => {
      for (const a of ATTRS) if (el.hasAttribute(a)) el.setAttribute(a, tr(el.getAttribute(a)));
    });
    root.querySelectorAll?.('template').forEach((tpl) => walk(tpl.content));
  };
  walk(document);
  document.title = tr(document.title);
  if (MAC) return;

  // Teks yang ditulis skrip halaman setelahnya (palette, pesan toolbar, Pengaturan, …).
  const fixNode = (n) => {
    if (n.nodeType === Node.TEXT_NODE) { if (SYM.test(n.nodeValue)) n.nodeValue = keys(n.nodeValue); return; }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    for (const a of ATTRS) { const v = n.getAttribute(a); if (v && SYM.test(v)) n.setAttribute(a, keys(v)); }
    const it = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let t = it.nextNode(); t; t = it.nextNode()) if (SYM.test(t.nodeValue)) t.nodeValue = keys(t.nodeValue);
    n.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => {
      for (const a of ATTRS) { const v = el.getAttribute(a); if (v && SYM.test(v)) el.setAttribute(a, keys(v)); }
    });
  };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData' || m.type === 'attributes') fixNode(m.target);
      else m.addedNodes.forEach(fixNode);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const titleEl = document.querySelector('title');
  if (titleEl) new MutationObserver(() => { if (SYM.test(document.title)) document.title = keys(document.title); }).observe(titleEl, { childList: true, characterData: true, subtree: true });
})();
