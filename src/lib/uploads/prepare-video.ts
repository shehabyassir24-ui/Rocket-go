import { VIDEO_MAX_BYTES, VIDEO_MAX_DURATION_MS, VIDEO_MAX_EDGE, VIDEO_MAX_INPUT_BYTES } from "./video-policy";

const FORMATS = ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm", "video/mp4;codecs=avc1.42001E", "video/mp4"];
export function supportedVideoFormat(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !HTMLCanvasElement.prototype.captureStream) return undefined;
  return FORMATS.find(type => MediaRecorder.isTypeSupported(type));
}

/** Decode and re-encode locally (no original ever leaves the device), silent to keep catalog playback small. */
export async function prepareVideo(file: File, onProgress: (progress: number) => void, signal?: AbortSignal): Promise<File> {
  if (!file.size || file.size > VIDEO_MAX_INPUT_BYTES) throw new Error("اختار فيديو لا يتجاوز 75 ميجابايت.");
  const type = supportedVideoFormat();
  if (!type) throw new Error("المتصفح لا يدعم ضغط الفيديو. جرّب Chrome أو Firefox حديثًا، ولن نرفع الملف الأصلي.");
  const video = document.createElement("video");
  video.muted = true; video.playsInline = true; video.preload = "metadata";
  const url = URL.createObjectURL(file);
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  const abort = () => new Error("تم إلغاء تجهيز الفيديو.");
  const waitMetadata = () => new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => { clearTimeout(timer); video.removeEventListener("loadedmetadata", loaded); video.removeEventListener("error", failed); signal?.removeEventListener("abort", canceled); if (error) reject(error); else resolve(); };
    const loaded = () => finish(); const failed = () => finish(new Error("تعذر قراءة الفيديو. جرّب MP4 أو WebM صالحًا.")); const canceled = () => finish(abort());
    const timer = setTimeout(() => finish(new Error("انتهت مهلة قراءة الفيديو.")), 10_000);
    video.addEventListener("loadedmetadata", loaded, { once: true }); video.addEventListener("error", failed, { once: true }); signal?.addEventListener("abort", canceled, { once: true });
    if (signal?.aborted) canceled(); else video.src = url;
  });
  try {
    await waitMetadata();
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration * 1000 > VIDEO_MAX_DURATION_MS || !video.videoWidth || !video.videoHeight) throw new Error("الفيديو لازم يكون صالحًا ومدته 15 ثانية أو أقل.");
    const scale = Math.min(1, VIDEO_MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(2, Math.floor(video.videoWidth * scale / 2) * 2);
    canvas.height = Math.max(2, Math.floor(video.videoHeight * scale / 2) * 2);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("تعذر تجهيز الفيديو على جهازك.");
    stream = canvas.captureStream(24);
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 600_000 });
    const active = recorder;
    const result = await new Promise<Blob>((resolve, reject) => {
      let chunks: Blob[] = []; let size = 0; let done = false; let failed: Error | undefined;
      const stop = (error?: Error) => {
        if (done) return; if (error) failed = error;
        cancelAnimationFrame(frame); video.pause();
        if (active.state !== "inactive") active.stop(); else complete();
      };
      const complete = () => {
        if (done) return; done = true; clearTimeout(timer); signal?.removeEventListener("abort", canceled);
        video.removeEventListener("ended", ended); video.removeEventListener("error", decodeError);
        if (failed) reject(failed); else if (!size || size > VIDEO_MAX_BYTES) reject(new Error("لم يتم ضغط الفيديو تحت 2 ميجابايت. اختار فيديو أقصر.")); else resolve(new Blob(chunks, { type: active.mimeType.split(";")[0] || type.split(";")[0] }));
        chunks = [];
      };
      const canceled = () => stop(abort()); const ended = () => stop(); const decodeError = () => stop(new Error("تعذر تشغيل الفيديو أثناء الضغط."));
      const timer = setTimeout(() => stop(new Error("انتهت مهلة ضغط الفيديو. خليك في نفس الصفحة وحاول مرة أخرى.")), 30_000);
      active.ondataavailable = event => { if (event.data.size) { size += event.data.size; if (size > VIDEO_MAX_BYTES) stop(new Error("الفيديو المضغوط أكبر من الحد. اختار فيديو أقصر.")); else chunks.push(event.data); } };
      active.onerror = () => stop(new Error("تعذر ضغط الفيديو على جهازك.")); active.onstop = complete;
      video.addEventListener("ended", ended, { once: true }); video.addEventListener("error", decodeError, { once: true }); signal?.addEventListener("abort", canceled, { once: true });
      const draw = () => { if (done || failed || video.ended) return; try { if (video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height); onProgress(Math.min(99, Math.max(0, Math.round(100 * video.currentTime / video.duration)))); frame = requestAnimationFrame(draw); } catch { stop(new Error("تعذر رسم الفيديو.")); } };
      if (signal?.aborted) { stop(abort()); return; }
      video.play().then(() => { if (done || failed) return; try { if (video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height); active.start(200); draw(); } catch { stop(new Error("تعذر بدء ضغط الفيديو.")); } }).catch(() => stop(new Error("المتصفح لم يتمكن من تشغيل الفيديو.")));
    });
    onProgress(100);
    const ext = result.type === "video/mp4" ? "mp4" : "webm";
    return new File([result], `product-video.${ext}`, { type: result.type });
  } finally {
    cancelAnimationFrame(frame); if (recorder?.state === "recording") recorder.stop(); stream?.getTracks().forEach(track => track.stop()); video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url);
  }
}
