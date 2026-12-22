// Perkiraan "site" (eTLD+1) tanpa daftar Public Suffix lengkap, misalnya
// "www.bing.com" -> "bing.com", "news.detik.co.id" -> "detik.co.id".
const SECOND_LEVEL = new Set(['co', 'com', 'ac', 'go', 'or', 'net', 'org', 'gov', 'edu', 'sch', 'web', 'my', 'biz', 'ne']);

function site(host) {
  const p = String(host).split('.');
  if (p.length <= 2 || /^\d+$/.test(p.at(-1))) return host;
  const n = SECOND_LEVEL.has(p.at(-2)) && p.at(-1).length === 2 ? 3 : 2;
  return p.slice(-n).join('.');
}

module.exports = { site };
