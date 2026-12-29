// Ubah hasil simpan Chromium (MHTML) jadi satu file .html biasa: gambar, gaya, font, dan iframe ditanam di dalamnya.
// MHTML sendiri tidak bisa dibuka di Safari, Firefox, atau HP.

// Halaman tersimpan tidak boleh menghubungi internet atau menjalankan skrip.
const CSP = "default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline' data:; frame-src data:";
const DROP_LINKS = /\b(preload|prefetch|modulepreload|preconnect|dns-prefetch|manifest)\b/i;
const TAG = /<([a-zA-Z][^\s/>]*)((?:[^">]|"[^"]*")*)>/g;
const ATTR = /([^\s"=/]+)(?:="([^"]*)")?/g;
const CSS_URL = /url\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^)\s"']*))\s*\)/gi;

const unescape = (s) => s.replace(/&(quot|lt|gt|nbsp|amp);/g, (_m, n) => ({ quot: '"', lt: '<', gt: '>', nbsp: '\u00a0', amp: '&' }[n]));
const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/\u00a0/g, '&nbsp;');
const fromQuoted = (s) => Buffer.from(s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_m, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
const text = (bytes, charset) => { try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch { return new TextDecoder().decode(bytes); } };

// Pecah file MHTML jadi bagian-bagiannya: { type, id, location, encoding, body }.
function parse(raw) {
  const boundary = raw.slice(0, 4000).match(/boundary="([^"]+)"/)?.[1];
  if (!boundary) throw new Error('MHTML');
  return raw.split(`--${boundary}`).slice(1).map((chunk) => {
    const cut = chunk.indexOf('\r\n\r\n');
    if (cut < 0) return null; // penutup
    const head = Object.fromEntries(chunk.slice(0, cut).replace(/\r\n[ \t]+/g, ' ').split('\r\n').filter(Boolean).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).toLowerCase(), l.slice(i + 1).trim()]; }));
    return {
      type: (head['content-type'] || '').split(';')[0].trim().toLowerCase(),
      id: head['content-id']?.replace(/^<|>$/g, ''),
      location: head['content-location'] || '',
      encoding: (head['content-transfer-encoding'] || '').toLowerCase(),
      body: chunk.slice(cut + 4).replace(/\r\n$/, ''),
    };
  }).filter(Boolean);
}

const bytesOf = (p) => (p.encoding === 'base64' ? Buffer.from(p.body, 'base64') : p.encoding === 'quoted-printable' ? fromQuoted(p.body) : Buffer.from(p.body, 'latin1'));

// shadow: gaya di dalam shadow DOM (tidak ikut di MHTML), urut nomor data-cell-shadow. css: gaya tambahan dari Cell.
function toHtml(raw, { url = '', date = new Date(), shadow = [], css = '' } = {}) {
  const parts = parse(raw);
  const byUrl = new Map();
  for (const p of parts) { if (p.location) byUrl.set(p.location.split('#')[0], p); if (p.id) byUrl.set(`cid:${p.id}`, p); }
  const find = (ref, base) => {
    if (!ref || /^(data:|#)/i.test(ref)) return null;
    let full = ref;
    if (!/^cid:/i.test(ref)) { try { full = new URL(ref, /^cid:/.test(base) ? undefined : base).href; } catch { return null; } }
    return byUrl.get(full.split('#')[0]) || null;
  };
  // type/css bersarang (@import) dan iframe yang saling memuat: yang sedang dikerjakan tidak dimasuki lagi.
  const open = new Set();
  const data = (p, base) => {
    if (p.data) return p.data;
    if (p.type !== 'text/css') p.data = `data:${p.type || 'application/octet-stream'};base64,${p.encoding === 'base64' ? p.body.replace(/\s+/g, '') : bytesOf(p).toString('base64')}`;
    else {
      if (open.has(p)) return 'data:,';
      open.add(p);
      const bytes = bytesOf(p);
      const source = text(bytes, bytes.toString('latin1', 0, 60).match(/^@charset "([^"]+)"/)?.[1]).replace(/^@charset "[^"]*";/, '');
      // Gaya di dalam halaman (<style>) memakai alamat relatif terhadap halamannya.
      p.data = `data:text/css;charset=utf-8;base64,${Buffer.from(cssText(source, /^cid:/.test(p.location) ? base : p.location)).toString('base64')}`;
      open.delete(p);
    }
    return p.data;
  };
  const cssText = (source, base) => source.replace(CSS_URL, (all, a, b, c) => {
    const p = find((a ?? b ?? c ?? '').replace(/\\(.)/g, '$1'), base);
    return p ? `url("${data(p, base)}")` : all;
  });

  const page = (part) => {
    open.add(part);
    const bytes = bytesOf(part);
    const base = part.location;
    const source = text(bytes, bytes.toString('latin1', 0, 3000).match(/<meta[^>]*charset="?([\w-]+)/i)?.[1]);
    let top = part === parts[0];
    const html = source.replace(TAG, (all, tag, rest) => {
      const name = tag.toLowerCase();
      if (name === 'base' || name === 'script') return '';
      if (!rest && name !== 'head') return all;
      const attrs = new Map([...rest.matchAll(ATTR)].map((m) => [m[1], m[2] === undefined ? null : unescape(m[2])]));
      const has = (k) => attrs.get(k) != null;
      const embed = (k) => { const p = has(k) && find(attrs.get(k), base); if (p) attrs.set(k, data(p, base)); return !!p; };
      if (name === 'meta' && has('http-equiv') && /^(content-type|refresh|content-security-policy.*|x-dns.*)$/i.test(attrs.get('http-equiv'))) return '';
      if (name === 'meta' && attrs.has('charset')) return '';
      if (name === 'link') {
        const rel = attrs.get('rel') || '';
        if (DROP_LINKS.test(rel)) return '';
        if (/\b(stylesheet|icon)\b/i.test(rel) && !embed('href')) return '';
        attrs.delete('integrity');
      } else if (name === 'iframe' || name === 'frame') {
        const p = has('src') && find(attrs.get('src'), base);
        attrs.delete('src'); attrs.delete('srcdoc');
        if (p && p.type === 'text/html' && !open.has(p)) {
          if (name === 'iframe') attrs.set('srcdoc', page(p));
          else attrs.set('src', `data:text/html;charset=utf-8;base64,${Buffer.from(page(p)).toString('base64')}`);
        } else if (p && p.type !== 'text/html') attrs.set('src', data(p, base));
      } else {
        for (const k of ['src', 'poster', 'background', ...(name === 'object' ? ['data'] : []), ...(/^(image|feimage)$/.test(name) ? ['href', 'xlink:href'] : [])]) embed(k);
        if (name === 'source' && has('srcset')) {
          // Hanya kandidat yang benar-benar termuat yang ikut.
          const hit = attrs.get('srcset').split(/,\s+|\s+/).map((u) => find(u, base)).find(Boolean);
          if (hit) attrs.set('srcset', data(hit, base)); else attrs.delete('srcset');
        } else attrs.delete('srcset');
        attrs.delete('loading');
      }
      if (has('style')) attrs.set('style', cssText(attrs.get('style'), base));
      if (name === 'template' && attrs.has('shadowmode')) { attrs.set('shadowrootmode', attrs.get('shadowmode')); attrs.delete('shadowmode'); }
      const mark = attrs.get('data-cell-shadow');
      attrs.delete('data-cell-shadow');
      let out = `<${tag}${[...attrs].map(([k, v]) => (v === null ? ` ${k}` : ` ${k}="${escape(v)}"`)).join('')}>`;
      if (mark != null && shadow[mark]) out += `\u0000${mark}\u0000`; // diisi setelah <template> di belakangnya
      if (name === 'head') out += `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}">`;
      return out;
    }).replace(/\u0000(\d+)\u0000(<template [^>]*>)?/g, (_m, i, template) => (template ? `${template}<style>${styleSafe(cssText(shadow[i], base))}</style>` : ''));
    open.delete(part);
    if (!top) return html;
    top = false;
    const note = `<!-- ${`${url} · ${date.toISOString()} · Cell`.replace(/--+/g, '-')} -->`;
    const extra = css ? `<style>${styleSafe(css)}</style>` : '';
    return html.replace(/^(\s*<!DOCTYPE[^>]*>)?/i, (d) => `${d}${note}`).replace(/<\/head>/i, () => `${extra}</head>`);
  };
  if (parts[0]?.type !== 'text/html' && parts[0]?.type !== 'application/xhtml+xml') throw new Error('MHTML');
  return page(parts[0]);
}
const styleSafe = (s) => s.replace(/<\/(style)/gi, '<\\/$1');

module.exports = { toHtml, parse };
