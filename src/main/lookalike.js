// Alamat tiruan: huruf dari aksara lain yang bentuknya sama ("аpple.com" dengan а Rusia), atau ejaan yang dimiripkan
// dengan situs terkenal ("paypa1.com", "rnicrosoft.com"). Diperiksa di perangkat; toolbar menampilkan tandanya.
const { domainToUnicode } = require('url');
const { site } = require('./site');

// Huruf yang mirip huruf Latin biasa.
const LOOKS = Object.fromEntries(Object.entries({
  a: 'аɑα', b: 'ьъƅ', c: 'сϲ', d: 'ԁɗđ', e: 'еҽє', g: 'ɡց', h: 'һհħ', i: 'іıιɩ', j: 'јϳ', k: 'кκ', l: 'ӏłⅼ', m: 'м', n: 'пոη',
  o: 'оοօøσ', p: 'рρ', q: 'ԛզ', r: 'гᴦ', s: 'ѕ', t: 'тτ', u: 'սυ', v: 'ѵν', w: 'ѡԝω', x: 'хχ', y: 'уүγ', z: 'ᴢ',
}).flatMap(([latin, others]) => [...others].map((c) => [c, latin])));
const plain = (s) => [...s.normalize('NFKD').replace(/\p{M}/gu, '')].map((c) => LOOKS[c] || c).join('');
// Ejaan yang dimiripkan: angka dan pasangan huruf.
const spelled = (s) => plain(s).replace(/0/g, 'o').replace(/1/g, 'l').replace(/rn/g, 'm').replace(/vv/g, 'w');

const KNOWN = ['google.com', 'youtube.com', 'facebook.com', 'instagram.com', 'whatsapp.com', 'telegram.org', 'twitter.com', 'tiktok.com', 'linkedin.com', 'discord.com',
  'microsoft.com', 'outlook.com', 'apple.com', 'icloud.com', 'amazon.com', 'netflix.com', 'spotify.com', 'adobe.com', 'dropbox.com', 'github.com', 'yahoo.com',
  'wikipedia.org', 'paypal.com', 'binance.com', 'coinbase.com', 'steampowered.com', 'steamcommunity.com', 'roblox.com', 'openai.com', 'chatgpt.com',
  'tokopedia.com', 'shopee.co.id', 'bukalapak.com', 'blibli.com', 'lazada.co.id', 'traveloka.com', 'gojek.com', 'grab.com', 'klikbca.com', 'bankmandiri.co.id',
  'danamon.co.id', 'cimbniaga.co.id', 'jenius.com', 'indodax.com', 'kompas.com', 'detik.com'];
const known = new Map(KNOWN.map((d) => { const name = d.split('.')[0]; return [spelled(name), { name, domain: d }]; }));

const LATIN = /\p{Script=Latin}/u;
const OTHER = /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}\p{Script=Cherokee}]/u;
const ASCII = /^[\x00-\x7f]+$/;

// null = biasa saja; { like } = mirip alamat itu (like null: aksaranya campuran, tapi tidak jelas meniru apa).
function inspect(host) {
  const shown = domainToUnicode(host) || host;
  if (/^[\d.]+$/.test(host) || host.includes(':')) return null;
  const name = site(shown).split('.')[0];
  const match = known.get(spelled(name));
  if (match && match.name !== name) return { like: match.domain };
  const labels = shown.split('.');
  if (!labels.some((l) => OTHER.test(l))) return null;
  const twin = plain(shown);
  if (ASCII.test(twin)) return { like: twin }; // seluruhnya terbaca seperti huruf Latin
  return labels.some((l) => OTHER.test(l) && LATIN.test(l)) ? { like: null } : null;
}

let last = { host: null, result: null };
function check(url) {
  let host;
  try { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) return null; host = u.hostname; } catch { return null; }
  if (last.host !== host) last = { host, result: inspect(host) };
  return last.result;
}

module.exports = { check, inspect };
