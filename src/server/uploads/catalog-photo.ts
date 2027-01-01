import "server-only";
import sharp from "sharp";
import { PHOTO_PRESETS, type PhotoKind } from "@/lib/uploads/catalog-photo";
import { detectImage, MAX_RECEIPT_BYTES } from "@/lib/uploads/image-sniff";

export type PhotoResult = { ok: true; bytes: Buffer } | { ok: false; error: "INVALID_FILE" | "FILE_TOO_LARGE" };
/** Decode, orient, fit without cutting off the item or logo, remove metadata, and enforce a real encoded size limit. */
export async function optimizeCatalogPhoto(bytes: Uint8Array, kind: PhotoKind): Promise<PhotoResult> {
  if (bytes.length > MAX_RECEIPT_BYTES) return { ok: false, error: "FILE_TOO_LARGE" };
  if (!detectImage(bytes)) return { ok: false, error: "INVALID_FILE" };
  const { width, height, maxBytes } = PHOTO_PRESETS[kind];
  try {
    const image = sharp(bytes, { limitInputPixels: 32_000_000, failOn: "warning", pages: 1 });
    const meta = await image.metadata();
    if (!meta.width || !meta.height || (meta.pages ?? 1) > 1) return { ok: false, error: "INVALID_FILE" };
    const fitted = image.autoOrient().resize(width, height, { fit: "contain", background: "#ffffff" }).flatten({ background: "#ffffff" });
    // Re-encode only if necessary. No EXIF, GPS or original file is persisted.
    for (const quality of [82, 70, 55, 40, 25, 10]) {
      const encoded = await fitted.clone().webp({ quality, effort: 3 }).toBuffer();
      if (encoded.length <= maxBytes) return { ok: true, bytes: encoded };
    }
    return { ok: false, error: "FILE_TOO_LARGE" };
  } catch {
    return { ok: false, error: "INVALID_FILE" };
  }
}
