// Baca tulisan di gambar dengan Vision bawaan macOS, di perangkat ini saja. Dijalankan lewat osascript, jadi tidak
// perlu program tambahan; gambarnya dikirim lewat stdin dan tidak pernah ditulis ke disk.
const { execFile } = require('child_process');

const available = () => process.platform === 'darwin';

const SCRIPT = `
ObjC.import('Foundation'); ObjC.import('Vision');
function run() {
  const data = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile;
  const handler = $.VNImageRequestHandler.alloc.initWithDataOptions(data, $());
  const request = $.VNRecognizeTextRequest.alloc.init;
  request.recognitionLevel = 0; // akurat
  request.usesLanguageCorrection = true;
  const known = ObjC.deepUnwrap(request.supportedRecognitionLanguagesAndReturnError($())) || [];
  const wanted = ['id-ID', 'en-US'].filter((x) => known.includes(x));
  if (wanted.length) request.recognitionLanguages = $(wanted);
  try { request.automaticallyDetectsLanguage = true; } catch (e) {}
  if (!handler.performRequestsError($([request]), $())) throw new Error('Vision gagal');
  const out = [];
  for (let i = 0; i < request.results.count; i++) {
    const r = request.results.objectAtIndex(i), b = r.boundingBox;
    out.push({ text: r.topCandidates(1).objectAtIndex(0).string.js, x: b.origin.x, y: 1 - b.origin.y - b.size.height, h: b.size.height });
  }
  return JSON.stringify(out);
}`;

// Potongan yang berurutan dan sejajar (misalnya "Total" dan "Rp5.000") jadi satu baris.
function join(items) {
  const lines = [];
  for (const i of items) {
    const last = lines.at(-1);
    const same = last && Math.abs(i.y + i.h / 2 - (last.y + last.h / 2)) < Math.min(i.h, last.h) * 0.4 && i.x > last.x;
    if (same) { last.text += ` ${i.text}`; last.x = i.x; } else lines.push({ ...i });
  }
  return lines.map((l) => l.text).join('\n');
}

// png: Buffer → teks (kosong kalau tidak ada tulisan).
function read(png) {
  return new Promise((resolve, reject) => {
    const child = execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', SCRIPT], { timeout: 30_000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
      if (err) { reject(err); return; }
      try { resolve(join(JSON.parse(stdout))); } catch (e) { reject(e); }
    });
    child.stdin.on('error', () => {}); // prosesnya berhenti lebih dulu: ditangani di atas
    child.stdin.end(png);
  });
}

module.exports = { available, read, join };
