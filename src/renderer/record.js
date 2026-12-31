// Perekam tab: menerima gambar & suara tab, mengirim hasilnya potongan demi potongan ke proses utama.
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

// Dua sumber, dua pengolahan. Suara tab apa adanya: peredam bising & gema mengecilkan musik dan suara video sampai hampir hilang.
const TAB = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } };
// Mikrofon dibersihkan: suara tab yang keluar dari speaker dibuang, supaya tidak terekam dua kali.
const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

// Suara tab dan mikrofon digabung jadi satu jalur (MediaRecorder hanya merekam satu).
async function withMic(stream) {
  const voice = await navigator.mediaDevices.getUserMedia({ audio: MIC }).catch((err) => { throw new Error(`MIC_FAILED ${err.name}`); });
  const ctx = new AudioContext({ sampleRate: 48000 });
  const mix = ctx.createMediaStreamDestination();
  for (const tracks of [stream.getAudioTracks(), voice.getAudioTracks()]) if (tracks.length) ctx.createMediaStreamSource(new MediaStream(tracks)).connect(mix);
  await ctx.resume();
  return { stream: new MediaStream([...stream.getVideoTracks(), ...mix.stream.getAudioTracks()]), close: () => { voice.getTracks().forEach((x) => x.stop()); ctx.close(); } };
}

window.record = async ({ width, height, silent, mic, fps, bitrate }) => {
  const tab = await navigator.mediaDevices.getDisplayMedia({
    video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps } },
    audio: silent ? false : TAB,
  });
  const { stream, close } = mic ? await withMic(tab) : { stream: tab, close() {} };
  const mimeType = TYPES.find((x) => MediaRecorder.isTypeSupported(x));
  // Bingkai kunci tiap 2 detik: rekaman bisa digeser, dan potongannya tidak tertahan di memori.
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: 192000, videoKeyFrameIntervalDuration: 2000 });
  let queue = Promise.resolve(); // urutan potongan dijaga
  recorder.ondataavailable = (e) => { if (e.data.size) queue = queue.then(async () => window.rec.data(new Uint8Array(await e.data.arrayBuffer()))); };
  recorder.onstop = () => { close(); tab.getTracks().forEach((x) => x.stop()); queue.finally(() => window.rec.end()); };
  const stop = () => { if (recorder.state === 'inactive') window.rec.end(); else recorder.stop(); };
  recorder.onerror = stop;
  tab.getVideoTracks()[0].onended = stop; // tabnya ditutup
  window.rec.onGo(() => recorder.start(1000));
  window.rec.onStop(stop);
  return mimeType;
};
