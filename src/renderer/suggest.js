// Dropdown saran address bar.
const api = window.sg;
const list = document.getElementById('list');
const icon = (kind) => document.querySelector(`#icons`).content.querySelector(`[data-kind="${kind}"]`).cloneNode(true);
const short = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

function render({ items, selected }) {
  list.replaceChildren(...items.map((item, i) => {
    const li = document.createElement('li');
    if (i === selected) li.className = 'sel';
    const ic = document.createElement('span');
    ic.className = 'ic';
    if ((item.kind === 'history' || item.kind === 'bookmark') && item.favicon) {
      const img = document.createElement('img');
      img.src = item.favicon;
      img.onerror = () => img.replaceWith(icon(item.kind));
      ic.append(img);
    } else ic.append(icon(item.kind));
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = item.kind === 'url' ? short(item.title) : item.title;
    li.append(ic, title);
    const sub = item.kind === 'search' || item.kind === 'calc' ? item.sub : item.kind === 'history' || item.kind === 'bookmark' ? short(item.url) : '';
    if (item.kind === 'calc') li.classList.add('calc');
    if (item.kind === 'bookmark') li.classList.add('bookmark');
    if (sub) {
      const sep = document.createElement('span'); sep.className = 'sep'; sep.textContent = '—';
      const s = document.createElement('span'); s.className = 'sub'; s.textContent = sub;
      li.append(sep, s);
    }
    li.addEventListener('mousemove', () => { if (!li.classList.contains('sel')) api.send('sg:hover', i); });
    li.addEventListener('mousedown', (e) => e.preventDefault());
    li.addEventListener('click', () => api.send('sg:pick', i));
    return li;
  }));
}

api.onItems(render);
new ResizeObserver(() => api.send('sg:resize', list.getBoundingClientRect().height)).observe(list);
