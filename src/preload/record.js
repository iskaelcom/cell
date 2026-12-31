// Jembatan untuk halaman perekam tab (tidak pernah ditampilkan).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rec', {
  data: (bytes) => ipcRenderer.send('rec:data', bytes),
  end: () => ipcRenderer.send('rec:end'),
  onGo: (cb) => ipcRenderer.on('rec:go', () => cb()),
  onStop: (cb) => ipcRenderer.on('rec:stop', () => cb()),
});
