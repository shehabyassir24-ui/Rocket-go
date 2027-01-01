"use client";
import { MAX_SOURCE_PHOTO_BYTES, PHOTO_PRESETS, type PhotoKind } from "./catalog-photo";

const MIME = ["image/jpeg", "image/png", "image/webp"];
function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("تعذر تجهيز الصورة.")), type, quality));
}

/** Shrinks before sending (including large camera files), while preserving the entire image. */
export async function preparePhoto(file: File, kind: PhotoKind | "scan"): Promise<File> {
  if (!MIME.includes(file.type) || !file.size) throw new Error("اختر صورة JPG أو PNG أو WebP صالحة.");
  if (file.size > MAX_SOURCE_PHOTO_BYTES) throw new Error("حجم الصورة الأصلية أكبر من 25 ميجابايت.");
  const image = await createImageBitmap(file);
  try {
    if (!image.width || !image.height || image.width * image.height > 48_000_000) throw new Error("أبعاد الصورة كبيرة جدًا.");
    const scan = kind === "scan";
    const preset = scan ? { width: 2800, height: 2800, maxBytes: 3 * 1024 * 1024 } : PHOTO_PRESETS[kind];
    const scale = Math.min(preset.width / image.width, preset.height / image.height, scan ? 1 : 2);
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = scan ? width : preset.width;
    canvas.height = scan ? height : preset.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("تعذر تجهيز الصورة.");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, Math.floor((canvas.width - width) / 2), Math.floor((canvas.height - height) / 2), width, height);
    for (const quality of scan ? [0.94, 0.85, 0.75, 0.65] : [0.88, 0.78, 0.65, 0.5, 0.35]) {
      const blob = await encode(canvas, "image/webp", quality);
      if (blob.size <= (scan ? preset.maxBytes : 800 * 1024)) return new File([blob], file.name.replace(/\.[^.]*$/, "") + (blob.type === "image/webp" ? ".webp" : ".png"), { type: blob.type });
    }
    throw new Error("تعذر ضغط الصورة بالحجم المطلوب. اختر صورة أصغر.");
  } finally { image.close(); }
}
