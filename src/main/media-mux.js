// Worker: menyusun potongan video (MPEG-TS atau fMP4) jadi satu MP4. Isinya disalin apa adanya, tidak dikodekan ulang.
// Suara yang datang terpisah digabung di sini.
const fs = require('fs');
const { parentPort, workerData } = require('worker_threads');
const { Input, FilePathSource, FilePathTarget, Output, Mp4OutputFormat, EncodedPacketSink, EncodedVideoPacketSource, EncodedAudioPacketSource, ALL_FORMATS } = require('mediabunny');

const load = (file) => new Input({ source: new FilePathSource(file), formats: ALL_FORMATS });

async function main({ video, audio, out }) {
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new FilePathTarget(out) });
  let sinks = null;
  let offset = 0; // tempat kelompok berikutnya mulai
  for (let i = 0; i < video.length; i++) {
    const input = load(video[i]);
    const other = audio?.[i] && fs.existsSync(audio[i]) ? load(audio[i]) : null;
    const tracks = { video: await input.getPrimaryVideoTrack(), audio: await (other || input).getPrimaryAudioTrack() };
    if (!sinks) {
      sinks = {};
      for (const kind of ['video', 'audio']) {
        const track = tracks[kind];
        const codec = await track?.getCodec();
        if (!codec) continue;
        const source = new (kind === 'video' ? EncodedVideoPacketSource : EncodedAudioPacketSource)(codec);
        if (kind === 'video') output.addVideoTrack(source, { rotation: await track.getRotation() }); else output.addAudioTrack(source);
        sinks[kind] = { source, codec };
      }
      if (!Object.keys(sinks).length) throw new Error('tidak ada gambar maupun suara');
      await output.start();
    }
    const active = [];
    for (const [kind, sink] of Object.entries(sinks)) {
      const track = tracks[kind];
      if (!track || await track.getCodec() !== sink.codec) continue;
      const packets = new EncodedPacketSink(track).packets();
      active.push({ ...sink, packets, start: await track.getFirstTimestamp(), config: await track.getDecoderConfig(), item: await packets.next() });
    }
    const base = Math.min(...active.map((x) => x.start));
    let end = offset;
    // Selang-seling menurut waktu, supaya gambar dan suara berdekatan di filenya.
    for (;;) {
      const now = active.filter((x) => !x.item.done).sort((a, b) => a.item.value.timestamp - b.item.value.timestamp)[0];
      if (!now) break;
      const p = now.item.value;
      const at = Math.max(0, p.timestamp - base + offset);
      end = Math.max(end, at + p.duration);
      await now.source.add(p.clone({ timestamp: at }), now.config ? { decoderConfig: now.config } : undefined);
      now.item = await now.packets.next();
    }
    offset = end;
    input.dispose();
    other?.dispose();
  }
  await output.finalize();
}

main(workerData).then(() => parentPort.postMessage({ ok: true }), (err) => parentPort.postMessage({ ok: false, error: String(err?.stack || err) }));
