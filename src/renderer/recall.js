// Halaman Riwayat, tampilan "Isi halaman": cari halaman yang pernah dibaca dari isinya (Mesin Ingatan).
// Dimuat sebelum history.js; fungsi bersama ($, row, highlight, …) dipakai saat menggambar.
window.recallView = (() => {
  const api = window.ch;
  const t = window.i18n.t;
  const size = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toLocaleString(LOCALE, { maximumFractionDigits: 1 })} MB`);

  // Hari ini dan kemarin disebut; selebihnya tanggal pendek.
  const when = (ms) => (ms >= new Date().setHours(0, 0, 0, 0) - 86400000 ? dayLabel(ms) : new Date(ms).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }));

  // Kata yang cocok ditandai \u0001 … \u0002 oleh pencarian.
  function marked(el, text) {
    for (const part of String(text || '').split(/(\u0001[^\u0002]*\u0002)/)) {
      if (part[0] !== '\u0001') { el.append(part); continue; }
      const m = document.createElement('mark');
      m.textContent = part.slice(1, -1);
      el.append(m);
    }
  }

  function item(e) {
    const el = $('found').content.firstElementChild.cloneNode(true);
    favicon(el.querySelector('.fav'), e);
    el.querySelector('.title').textContent = e.title || short(e.url);
    el.querySelector('.url').textContent = short(e.url);
    marked(el.querySelector('.snippet'), e.snippet);
    el.querySelector('.time').textContent = query ? when(e.at) : clock(e.at);
    el.title = e.url;
    el.addEventListener('click', (ev) => { if (!ev.target.closest('button')) api.open(e.url, ev.metaKey || ev.ctrlKey); });
    el.addEventListener('auxclick', (ev) => { if (ev.button === 1) api.open(e.url, true); });
    el.querySelector('.remove').addEventListener('click', () => api.recallRemove(e.id).then(refresh));
    el.querySelector('.never').title = t('Jangan ingat {site}', { site: e.site });
    el.querySelector('.never').addEventListener('click', () => {
      if (confirm(t('Jangan ingat {site}? Semua halaman situs ini yang sudah diingat ikut dihapus.', { site: e.site }))) api.recallSkip(e.site, true).then(refresh);
    });
    return el;
  }

  const card = (list) => {
    const el = document.createElement('div');
    el.className = 'card';
    el.append(...list.map(item));
    return [el];
  };

  function render(data) {
    renderFrame(data);
    $('clear').disabled = !data.pages;
    $('intro').hidden = $('more').hidden = $('foldAll').hidden = true;
    $('recallIntro').hidden = data.on;
    // Hasil pencarian diurutkan dari yang paling cocok, jadi tidak dikelompokkan per hari.
    if (query && data.entries.length) $('days').replaceChildren(...card(data.entries));
    else renderDays(data.entries, (e) => e.at, card);
    $('empty').hidden = !data.on || data.entries.length > 0;
    $('emptyText').textContent = query ? t('Tidak ada yang cocok dengan "{q}"', { q: query }) : t('Belum ada yang diingat. Halaman disimpan setelah kamu melihatnya sekitar 8 detik.');
    $('recallFoot').hidden = !data.on;
    $('recallSize').textContent = t('{n} halaman diingat · {size}', { n: data.pages.toLocaleString(LOCALE), size: size(data.bytes) });
    $('recallSkipped').replaceChildren(...data.skipped.map((site) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = `${site} ×`;
      b.title = t('Ingat lagi situs ini');
      b.onclick = () => api.recallSkip(site, false).then(refresh);
      return b;
    }));
    $('recallSkipRow').hidden = !data.skipped.length;
  }

  document.getElementById('recallOn').onclick = () => api.setRecall().then(() => refresh());
  return { render };
})();
