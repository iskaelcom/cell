// Bersihkan link pelacak: buang parameter pelacak iklan/analitik dari alamat sebelum halaman dimuat.
// Parameter affiliate (tag, ref, aff_id, …) dan parameter halaman tidak disentuh.
// Bisa dimatikan di Pengaturan → Privasi (misalnya saat butuh link utuh untuk affiliate/kampanye).
const settings = require('./settings');

const PREFIXES = ['utm_', 'pk_', 'mtm_', 'hsa_', 'oly_', 'vero_'];
const PARAMS = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'ttclid',
  'igshid', 'igsh', 'li_fat_id', 'mc_cid', 'mc_eid', 'mkt_tok', '_hsenc', '_hsmi', '__hstc', '__hssc', '__hsfp',
  'ga_source', 'ga_medium', 'ga_campaign', 'ga_content', 'ga_term', '_ga', '_gl', 'gad_source', 'srsltid',
  'spm', 'scm', 'wickedid', 'rb_clickid', 's_cid', 'ef_id', 'epik', 'cmpid', 'zanpid', 'obclid', 'dicbo',
]);
// Parameter yang hanya pelacak di situs tertentu (di situs lain bisa berarti hal lain).
const SITE_PARAMS = {
  'youtube.com': ['si', 'pp', 'feature'],
  'youtu.be': ['si', 'feature'],
  'open.spotify.com': ['si', 'context'],
  'x.com': ['s', 't', 'ref_src', 'ref_url'],
  'twitter.com': ['s', 't', 'ref_src', 'ref_url'],
  'instagram.com': ['igsh', 'img_index'],
  'tiktok.com': ['_t', '_r', 'is_from_webapp', 'sender_device', 'share_app_id'],
  'linkedin.com': ['trk', 'trackingId', 'lipi', 'midToken', 'midSig'],
  'amazon.com': ['ref_', 'pd_rd_r', 'pd_rd_w', 'pd_rd_wg', 'pf_rd_p', 'pf_rd_r', 'content-id'],
  'shopee.co.id': ['sp_atk', 'xptdk'],
  'tokopedia.com': ['extParam', 'src', 'whid'],
};

const enabled = () => settings.get('stripTracking') !== false;

function siteParams(host) {
  for (const [domain, params] of Object.entries(SITE_PARAMS)) {
    if (host === domain || host.endsWith('.' + domain)) return params;
  }
  return [];
}

// Kembalikan alamat bersih, atau null kalau tidak ada yang perlu dibuang.
function clean(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || !url.search) return null;
  const extra = siteParams(url.hostname.replace(/^www\./, ''));
  let removed = 0;
  for (const key of [...url.searchParams.keys()]) {
    const k = key.toLowerCase();
    if (PARAMS.has(k) || PREFIXES.some((p) => k.startsWith(p)) || extra.includes(key)) {
      url.searchParams.delete(key);
      removed++;
    }
  }
  return removed ? url.toString() : null;
}

// Untuk "Salin Alamat Tautan": versi bersih kalau fitur menyala.
const forCopy = (rawUrl) => (enabled() && clean(rawUrl)) || rawUrl;

module.exports = { clean, enabled, forCopy };
