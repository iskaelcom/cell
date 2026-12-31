// Perekam tab: menerima gambar & suara tab, mengirim hasilnya potongan demi potongan ke proses utama.
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

window.record = async ({ width, height, fps, bitrate }) => {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps } }, audio: true });
  const mimeType = TYPES.find((x) => MediaRecorder.isTypeSupported(x));
  // Bingkai kunci tiap 2 detik: rekaman bisa digeser, dan potongannya tidak tertahan di memori.
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: 128000, videoKeyFrameIntervalDuration: 2000 });
  let queue = Promise.resolve(); // urutan potongan dijaga
  recorder.ondataavailable = (e) => { if (e.data.size) queue = queue.then(async () => window.rec.data(new Uint8Array(await e.data.arrayBuffer()))); };
  recorder.onstop = () => { stream.getTracks().forEach((x) => x.stop()); queue.finally(() => window.rec.end()); };
  const stop = () => { if (recorder.state === 'inactive') window.rec.end(); else recorder.stop(); };
  recorder.onerror = stop;
  stream.getVideoTracks()[0].onended = stop; // tabnya ditutup
  window.rec.onGo(() => recorder.start(1000));
  window.rec.onStop(stop);
  return mimeType;
};
