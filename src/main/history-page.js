// Halaman Riwayat (cell://history). Hanya tab Riwayat yang boleh memanggil IPC ini.
const { ipcMain } = require('electron');
const history = require('./history');
const settings = require('./settings');
const trails = require('./trails');
const recall = require('./recall');

// isPrivate(webContents): apakah halaman Riwayat ini ada di jendela privat (tampilkan riwayat privat).
// sandboxesOf(webContents): sandbox privat di jendela halaman Riwayat ini.
// openNodes(): id halaman yang sedang terbuka di tab. openNode: lanjutkan jejak dari halaman itu.
function registerHistoryIpc({ isHistory, historyContents, openUrl, openNodes, openNode, openMany, onSetting, isPrivate = () => false, sandboxesOf = () => null }) {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!isHistory(e.sender)) throw new Error('ditolak');
    return fn(...args, e.sender); // pengirim terakhir: untuk tahu jendela asal
  });
  const snapshot = (query, sender) => {
    const priv = isPrivate(sender);
    const sandboxes = priv ? sandboxesOf(sender) : null;
    return { entries: history.search(query, { private: priv, sandboxes }), enabled: priv || history.enabled(), total: history.count({ private: priv, sandboxes }), private: priv, view: settings.get('historyView'), recall: !priv && recall.enabled() };
  };

  handle('ch:list', (query, sender) => snapshot(String(query || ''), sender));
  handle('ch:remove', (ids, query, sender) => { history.remove(Array.isArray(ids) ? ids : [], { private: isPrivate(sender) }); return snapshot(query, sender); });
  handle('ch:clear', (sender) => {
    const priv = isPrivate(sender);
    history.clear({ private: priv, sandboxes: priv ? sandboxesOf(sender) : null });
    return snapshot('', sender);
  });
  handle('ch:open', (url, background, sender) => { if (/^https?:\/\//i.test(String(url))) openUrl(String(url), !!background, sender); });

  // Jejak: pohonnya baru disusun saat diminta halaman ini.
  handle('ch:trails', (query, limit, sender) => {
    const priv = isPrivate(sender);
    const sandboxes = priv ? sandboxesOf(sender) : null;
    const info = { on: trails.enabled(), enabled: priv || history.enabled(), total: history.count({ private: priv, sandboxes }), private: priv, trees: [], more: 0 };
    if (!info.on) return info;
    const n = Math.min(Math.max(Number(limit) || 60, 1), 10000);
    return { ...info, ...trails.build({ query, limit: n, private: priv, sandboxes, open: openNodes() }) };
  });
  handle('ch:setTrails', () => { settings.set('trails', true); onSetting(); });
  handle('ch:setView', (view) => { settings.set('historyView', ['trails', 'recall'].includes(view) ? view : 'list'); });

  // Mesin Ingatan. Di jendela privat tidak tersedia.
  const open = (fn) => (...args) => { if (!isPrivate(args.at(-1))) return fn(...args); };
  handle('ch:recall', open((query, sender) => { const { total: pages, ...s } = recall.state(String(query || '')); return { ...snapshot('', sender), ...s, pages }; }));
  handle('ch:setRecall', open(() => { settings.set('recall', true); onSetting(); }));
  handle('ch:recallRemove', open((id) => recall.remove(id)));
  handle('ch:recallSkip', open((site, on) => recall.skip(String(site), !!on)));
  handle('ch:recallClear', open(() => recall.clear()));
  handle('ch:openNode', (id, background, sender) => {
    const entry = history.byId(String(id), { private: isPrivate(sender) });
    if (entry) openNode(entry, !!background, sender);
  });
  handle('ch:mark', (id, patch, sender) => { if (patch && typeof patch === 'object') history.mark(String(id), patch, { private: isPrivate(sender) }); });
  handle('ch:openMany', (ids, sender) => {
    const priv = isPrivate(sender);
    const list = (Array.isArray(ids) ? ids : []).map((id) => history.byId(String(id), { private: priv })).filter(Boolean);
    openMany(list, sender);
  });
  // Halaman di Jejak bisa mewakili beberapa kunjungan: semuanya dihapus.
  handle('ch:removeNodes', (ids, sender) => {
    const priv = isPrivate(sender);
    const set = new Set(Array.isArray(ids) ? ids : []);
    history.remove(history.search('', { limit: Infinity, private: priv }).filter((e) => set.has(e.id) || set.has(e.back)).map((e) => e.id), { private: priv });
  });

  const tell = (channel) => { for (const wc of historyContents()) if (!wc.isDestroyed()) wc.send(channel); };
  history.events.on('changed', () => tell('ch:changed'));
  recall.events.on('changed', () => tell('ch:recall-changed'));
  history.events.on('open', () => tell('ch:open-changed'));
}

module.exports = { registerHistoryIpc };
