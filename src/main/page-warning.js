// Halaman peringatan sebelum membuka situs (HTTPS saja, sertifikat bermasalah).
const { t } = require('./i18n');

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// body: HTML yang sudah aman. go: alamat tombol "Tetap buka", atau null kalau tidak boleh.
function warningUrl({ title, heading, body, go, note }) {
  const html = `<meta charset="utf-8"><title>${esc(title)}</title>
    <style>body{font:15px -apple-system,'Segoe UI',sans-serif;color:#666;display:grid;place-items:center;height:90vh;margin:0;text-align:center}
    .box{max-width:460px;padding:0 24px}.ico{font-size:40px}h2{color:#333;font-weight:600;margin:10px 0}b{color:#333}p{line-height:1.5}
    .btns{margin-top:22px;display:flex;gap:10px;justify-content:center}a{padding:8px 16px;border-radius:8px;text-decoration:none;font-weight:500}
    .back{background:#0a84ff;color:#fff}.go{color:#c0392b;border:1px solid rgba(192,57,43,.35)}small{display:block;margin-top:18px;color:#999}
    @media(prefers-color-scheme:dark){body{background:#1e1e1e;color:#aaa}h2,b{color:#eee}}</style>
    <div class="box"><div class="ico">⚠️</div><h2>${esc(heading)}</h2>
    <p>${body}</p>
    <div class="btns"><a class="back" href="javascript:history.length>1?history.back():window.close()">${esc(t('Kembali'))}</a>
    ${go ? `<a class="go" href="${esc(go)}">${esc(t('Tetap buka (tidak aman)'))}</a>` : ''}</div>
    <small>${esc(note)}</small></div>`;
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
}

module.exports = { esc, warningUrl };
