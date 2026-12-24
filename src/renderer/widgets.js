// Widget halaman tab baru: sticky note & daftar tugas (opsional, Pengaturan → Umum).
// Keduanya bisa digeser ke mana saja di dalam halaman; posisi disimpan sebagai pecahan (0–1) dari area halaman.
(() => {
  const api = window.nt;
  const t = window.i18n.t;
  const layer = document.getElementById('widgets');
  const addBtn = document.getElementById('addNote');
  const COLORS = ['yellow', 'pink', 'blue', 'green', 'purple'];
  let state = null;
  const els = new Map(); // id → elemen (note-<id> / todo)
  let topZ = 1;

  const uid = () => Math.random().toString(36).slice(2, 10);
  let saveTimer;
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const { notes, todo, reading } = state;
      api.saveWidgets({ notes, todo, reading });
    }, 300);
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const icon = (d) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 16 16');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    s.append(p);
    return s;
  };
  const X = 'm4.5 4.5 7 7M11.5 4.5l-7 7';

  // ---- Geser: pegangan = handle; posisi dijaga tetap di dalam layer ----
  function place(box, obj) {
    const W = layer.clientWidth - box.offsetWidth;
    const H = layer.clientHeight - box.offsetHeight;
    box.style.left = `${Math.round(Math.max(0, Math.min(W, obj.x * Math.max(1, W))))}px`;
    box.style.top = `${Math.round(Math.max(0, Math.min(H, obj.y * Math.max(1, H))))}px`;
  }
  function draggable(box, handle, obj) {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input')) return;
      e.preventDefault();
      const start = { x: e.clientX, y: e.clientY, left: box.offsetLeft, top: box.offsetTop };
      box.classList.add('dragging');
      box.style.zIndex = String(++topZ); // yang digeser tampil paling atas (bukan append: itu melepas pointer)
      const move = (ev) => {
        const W = layer.clientWidth - box.offsetWidth;
        const H = layer.clientHeight - box.offsetHeight;
        const left = Math.max(0, Math.min(W, start.left + ev.clientX - start.x));
        const top = Math.max(0, Math.min(H, start.top + ev.clientY - start.y));
        box.style.left = `${left}px`;
        box.style.top = `${top}px`;
        obj.x = W > 0 ? left / W : 0;
        obj.y = H > 0 ? top / H : 0;
      };
      const up = () => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        box.classList.remove('dragging');
        save();
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    });
  }

  // ---- Sticky note ----
  function noteEl(note) {
    const box = el('div', `widget note ${note.color}`);
    const head = el('div', 'head');
    const color = el('button', 'color'); color.title = t('Ganti warna');
    color.onclick = () => {
      box.classList.remove(note.color);
      note.color = COLORS[(COLORS.indexOf(note.color) + 1) % COLORS.length];
      box.classList.add(note.color);
      save();
    };
    const del = el('button', 'del'); del.title = t('Hapus catatan'); del.append(icon(X));
    del.onclick = () => {
      if (note.text.trim() && !confirm(t('Hapus catatan ini?'))) return;
      state.notes = state.notes.filter((n) => n !== note);
      box.remove(); els.delete('note-' + note.id);
      save();
    };
    head.append(color, el('span', 'grip'), del);
    const text = el('textarea');
    text.value = note.text;
    text.placeholder = t('Tulis catatan…');
    text.spellcheck = false;
    text.oninput = () => { note.text = text.value; save(); };
    box.append(head, text);
    draggable(box, head, note);
    return box;
  }
  addBtn.onclick = () => {
    const note = { id: uid(), text: '', color: COLORS[state.notes.length % COLORS.length], x: 0.5 + (Math.random() - 0.5) * 0.2, y: 0.3 + (Math.random() - 0.5) * 0.2 };
    state.notes.push(note);
    const box = noteEl(note);
    els.set('note-' + note.id, box);
    layer.append(box);
    place(box, note);
    box.querySelector('textarea').focus();
    save();
  };

  // ---- Daftar tugas ----
  function todoEl(todo) {
    const box = el('div', 'widget todo');
    const head = el('div', 'head');
    const title = el('span', 'title', t('Tugas'));
    const count = el('span', 'count');
    const clear = el('button', 'clear', t('Hapus selesai'));
    head.append(title, count, clear);
    const list = el('ul');
    const form = el('form');
    const input = el('input');
    input.placeholder = t('Tambah tugas…');
    input.maxLength = 300;
    input.spellcheck = false;
    form.append(input);
    box.append(head, list, form);

    const render = () => {
      const left = todo.items.filter((i) => !i.done).length;
      count.textContent = todo.items.length ? `${left}/${todo.items.length}` : '';
      clear.hidden = !todo.items.some((i) => i.done);
      list.replaceChildren(...todo.items.map((item) => {
        const li = el('li', item.done ? 'done' : '');
        const check = el('input'); check.type = 'checkbox'; check.checked = item.done;
        check.onchange = () => { item.done = check.checked; render(); save(); };
        const label = el('span', 'text', item.text);
        label.onclick = () => { check.checked = !check.checked; check.onchange(); };
        const del = el('button', 'del'); del.title = t('Hapus'); del.append(icon(X));
        del.onclick = () => { todo.items = todo.items.filter((i) => i !== item); render(); save(); };
        li.append(check, label, del);
        return li;
      }));
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) return;
      todo.items.push({ id: uid(), text: v, done: false });
      input.value = '';
      render(); save();
      list.lastElementChild?.scrollIntoView({ block: 'nearest' });
    };
    clear.onclick = () => { todo.items = todo.items.filter((i) => !i.done); render(); save(); };
    render();
    draggable(box, head, todo);
    return box;
  }

  // ---- Daftar Baca ----
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
  let showRead = false;
  function readingEl(pos, items) {
    const box = el('div', 'widget reading');
    const head = el('div', 'head');
    const unread = items.filter((i) => !i.read);
    const done = items.filter((i) => i.read);
    head.append(el('span', 'title', t('Daftar Baca')), el('span', 'count', unread.length ? String(unread.length) : ''));
    const list = el('ul');
    const row = (r) => {
      const li = el('li', r.read ? 'done' : '');
      const fav = el('span', 'fav');
      if (r.favicon) { const img = document.createElement('img'); img.src = r.favicon; img.onerror = () => { fav.textContent = hostOf(r.url).charAt(0).toUpperCase(); }; fav.append(img); }
      else fav.textContent = hostOf(r.url).charAt(0).toUpperCase();
      const text = el('span', 'text');
      text.append(el('span', 'rt', r.title || r.url), el('span', 'rs', hostOf(r.url)));
      text.title = `${r.title}\n${r.url}`;
      text.onclick = (e) => { api.reading(r.id, 'read'); api.open(r.url, e.metaKey || e.ctrlKey); };
      text.onauxclick = (e) => { if (e.button === 1) { api.reading(r.id, 'read'); api.open(r.url, true); } };
      const mark = el('button', 'mark');
      mark.title = t(r.read ? 'Tandai belum dibaca' : 'Tandai sudah dibaca');
      mark.append(icon(r.read ? 'M3.5 8.5 6.5 11.5l6-7' : 'M3.5 8.5 6.5 11.5l6-7'));
      mark.onclick = () => api.reading(r.id, r.read ? 'unread' : 'read');
      const del = el('button', 'del'); del.title = t('Hapus'); del.append(icon(X));
      del.onclick = () => api.reading(r.id, 'remove');
      li.append(fav, text, mark, del);
      return li;
    };
    list.append(...unread.map(row));
    if (!unread.length) list.append(el('li', 'empty', t('Belum ada. Klik kanan halaman atau tautan → Simpan ke Daftar Baca (⇧⌘D).')));
    box.append(head, list);
    if (done.length) {
      const toggle = el('button', 'toggle-read', t(showRead ? 'Sembunyikan yang sudah dibaca ({n})' : 'Sudah dibaca ({n})', { n: done.length }));
      toggle.onclick = () => { showRead = !showRead; build(state, true); };
      box.append(toggle);
      if (showRead) { const old = el('ul', 'read-list'); old.append(...done.map(row)); box.append(old); }
    }
    draggable(box, head, pos);
    return box;
  }

  // ---- Bangun ulang semua widget dari data ----
  function build(data, force = false) {
    // Jangan ganggu kalau sedang mengetik di salah satu widget di halaman ini.
    if (!force && layer.contains(document.activeElement) && document.activeElement.matches('input, textarea') && state) return;
    state = data;
    layer.replaceChildren();
    els.clear();
    addBtn.hidden = !data.showNotes;
    if (data.showTodo) { const b = todoEl(data.todo); els.set('todo', b); layer.append(b); }
    if (data.showReading) { const b = readingEl(data.reading, data.readingItems || []); els.set('reading', b); layer.append(b); }
    if (data.showNotes) for (const n of data.notes) { const b = noteEl(n); els.set('note-' + n.id, b); layer.append(b); }
    layer.hidden = !data.showNotes && !data.showTodo && !data.showReading;
    relayout();
  }
  function relayout() {
    if (!state) return;
    for (const [key, box] of els) place(box, key === 'todo' ? state.todo : key === 'reading' ? state.reading : state.notes.find((n) => 'note-' + n.id === key));
  }
  addEventListener('resize', relayout);

  const load = () => api.widgets().then(build);
  load();
  api.onRefresh(load);
})();
