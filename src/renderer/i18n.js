// Menerjemahkan teks statis di HTML (isi teks, placeholder, title) memakai kamus dari preload.
// Dimuat sebelum skrip halaman; teks dinamis memakai window.i18n.t(...).
(() => {
  const i18n = window.i18n;
  if (!i18n) return;
  document.documentElement.lang = i18n.lang;
  const tr = (s) => {
    const key = s.trim();
    if (!key) return s;
    const out = i18n.t(key);
    return out === key ? s : s.replace(key, out);
  };
  const walk = (root) => {
    const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) n.nodeValue = tr(n.nodeValue);
    root.querySelectorAll?.('[placeholder],[title],[aria-label]').forEach((el) => {
      for (const a of ['placeholder', 'title', 'aria-label']) if (el.hasAttribute(a)) el.setAttribute(a, tr(el.getAttribute(a)));
    });
    root.querySelectorAll?.('template').forEach((tpl) => walk(tpl.content));
  };
  walk(document);
  document.title = tr(document.title);
})();
