// Dipanggil dari proses utama (tab-drag.js).
window.show = (title, hint) => {
  document.getElementById('title').textContent = title;
  document.getElementById('hint').textContent = hint;
};
