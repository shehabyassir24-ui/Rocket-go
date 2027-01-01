import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { CatalogImageRequest } from "@/lib/images/catalog";
import { getStorage } from "@/server/uploads/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/** Opaque content revision; no storage key or private owner information is exposed. Each upload uses a fresh key. */
export function publicImageRevision(key: string | null): string | null {
  return key ? createHash("sha256").update(key).digest("hex").slice(0, 24) : null;
}

/** Smaller WebP derivatives, without upscaling or changing the picture's aspect ratio. No paid image service. */
export async function resizePublicImage(bytes: Uint8Array, width: number): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: 32_000_000, pages: 1 }).autoOrient()
    .resize({ width, withoutEnlargement: true }).webp({ quality: 76, effort: 3 }).toBuffer();
}

/** Caller must first enforce public visibility. A stale revision cannot be used to fetch a newer image. */
export async function readPublicCatalogImage(key: string, ifNoneMatch?: string | null, request: CatalogImageRequest = {}) {
  const revision = publicImageRevision(key);
  if (request.revision && request.revision !== revision) return null;
  const originalType = TYPES[key.split(".").pop() ?? ""];
  if (!originalType) return null;
  const filename = key.split("/").pop();
  const etag = request.width ? `"${revision}-w${request.width}-r1"` : `"${filename}"`;
  const contentType = request.width ? "image/webp" : originalType;
  if (ifNoneMatch === etag) return { etag, bytes: null, contentType };
  const original = await getStorage().get(key);
  if (!original) return null;
  const bytes = request.width ? await resizePublicImage(original, request.width) : original;
  return { etag, bytes, contentType };
}
