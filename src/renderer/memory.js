// Panel pemakaian memori: baris dari main process (memory-panel.js), satu baris per proses halaman.
const $ = (id) => document.getElementById(id);
const t = (s, v) => window.i18n?.t(s, v) ?? s;
const LOCALE = window.i18n?.lang === 'en' ? 'en-US' : 'id-ID';
const el = (tag, className, text) => { const e = document.createElement(tag); if (className) e.className = className; if (text !== undefined) e.textContent = text; return e; };
const size = (bytes) => {
  const mb = bytes / 1024 ** 2;
  return mb >= 1000 ? `${(mb / 1024).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB` : `${Math.round(mb)} MB`;
};
const letter = (title) => el('span', 'letter', (title || '•').trim().charAt(0).toUpperCase());

function render(s) {
  $('wait').hidden = !!s;
  $('foot').hidden = !s;
  $('total').textContent = s ? t('Total {size}', { size: size(s.total) }) : '';
  // Fokus keyboard tetap di tombol yang sama setelah angka diperbarui.
  const focus = document.activeElement?.dataset.id;
  const max = Math.max(1, ...(s?.rows || []).map((r) => r.bytes));
  $('list').replaceChildren(...(s?.rows || []).map((row) => {
    const li = el('li', row.asleep ? 'asleep' : '');
    const tabs = el('div', 'tabs');
    row.items.forEach((item, i) => {
      const b = el('button', 'tab');
      b.dataset.id = `${row.key}:${i}`;
      b.title = item.title;
      if (item.favicon) { const img = el('img'); img.src = item.favicon; img.onerror = () => img.replaceWith(letter(item.title)); b.append(img); } else b.append(letter(item.title));
      b.append(el('span', 'name', item.title));
      if (item.active) b.append(el('span', 'now', t('aktif')));
      b.onclick = () => window.mem.send('mem:open', row.key, i);
      tabs.append(b);
    });
    if (!row.asleep) { const bar = el('div', 'bar'); const fill = el('i'); fill.style.width = `${Math.round((row.bytes / max) * 100)}%`; bar.append(fill); tabs.append(bar); }
    const act = el('div', 'act');
    if (row.canSleep) {
      const b = el('button', '', t('Tidurkan'));
      b.dataset.id = `${row.key}:sleep`;
      b.onclick = () => { b.disabled = true; window.mem.send('mem:sleep', row.key); };
      act.append(b);
    }
    li.append(tabs, el('span', 'size', row.asleep ? t('tidur') : size(row.bytes)), act);
    return li;
  }));
  if (s) $('ownSize').textContent = size(s.own);
  if (focus) document.querySelector(`[data-id="${CSS.escape(focus)}"]`)?.focus();
  // Tinggi isi sebenarnya, walaupun daftarnya sedang terpotong.
  const rest = document.querySelector('header').offsetHeight + $('wait').offsetHeight + (s ? $('foot').offsetHeight + 8 : 0) + 2; // 8 = jarak kaki, 2 = garis tepi
  window.mem.send('mem:resize', rest + $('list').scrollHeight);
}
window.mem.onState(render);
render(null);
addEventListener('keydown', (e) => { if (e.key === 'Escape') window.mem.send('mem:close'); });
