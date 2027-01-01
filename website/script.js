// Tombol salin dan animasi. Tanpa skrip ini halamannya tetap lengkap, hanya diam.
{
  const $ = (q) => document.querySelector(q);

  // Pindah bahasa: bagian yang sedang dibaca tetap di tempatnya.
  const height = () => document.documentElement.scrollHeight - innerHeight;
  try {
    const at = sessionStorage.getItem('at');
    sessionStorage.removeItem('at');
    if (at) scrollTo({ top: at * height(), behavior: 'instant' });
    $('.lang').onclick = (e) => {
      const link = e.target.closest('a');
      if (!link) return;
      if (link.ariaCurrent) e.preventDefault(); else sessionStorage.setItem('at', scrollY / height());
    };
  } catch { /* penyimpanan diblokir: halaman dibuka dari atas */ }

  const copy = $('#copy');
  if (navigator.clipboard) {
    const label = copy.textContent;
    copy.hidden = false;
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText($('#cmd').textContent); copy.textContent = copy.dataset.done; } catch { copy.textContent = copy.dataset.fail; }
      setTimeout(() => { copy.textContent = label; }, 1800);
    };
  }

  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // Bagian yang tidak terlihat dijeda, supaya halaman tetap ringan.
    const live = new Set();
    const seen = new IntersectionObserver((list) => {
      for (const e of list) {
        e.target.classList.toggle('still', !e.isIntersecting);
        if (e.isIntersecting) live.add(e.target); else live.delete(e.target);
      }
    });
    seen.observe($('.hero'));
    seen.observe($('.stage'));

    // Skor di potongan melayang terus berubah, seperti halaman aslinya.
    const score = $('#score');
    const games = ['2 : 1', '2 : 2', '3 : 2', '0 : 0', '1 : 0', '1 : 1'];
    let turn = 0;
    setInterval(() => {
      if (!live.has($('.stage')) || document.hidden) return;
      turn = (turn + 1) % games.length;
      score.textContent = games[turn];
      score.classList.remove('tick');
      void score.offsetWidth; // ulangi animasinya dari awal
      score.classList.add('tick');
    }, 3200);

    // Mengetik pencarian sekali, saat bagiannya terlihat.
    const figure = $('.recall figure');
    const ask = $('#ask');
    const text = ask.textContent;
    const typing = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      typing.disconnect();
      figure.classList.add('typing');
      for (let i = 0; i <= text.length; i++) { ask.textContent = text.slice(0, i) || '\u200b'; await wait(i ? 55 : 350); }
      await wait(250);
      figure.classList.remove('typing');
    }, { threshold: 0.6 });
    typing.observe(figure);
  }
}
