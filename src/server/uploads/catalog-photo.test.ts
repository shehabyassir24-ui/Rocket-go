import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { randomBytes } from "node:crypto";
import { optimizeCatalogPhoto } from "./catalog-photo";
import { PHOTO_PRESETS } from "@/lib/uploads/catalog-photo";

describe("catalog media processing", () => {
  it("fits images to both card sizes and removes metadata", async () => {
    const original = await sharp({ create: { width: 1500, height: 900, channels: 3, background: "#ffcc00" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    for (const kind of ["product", "shop"] as const) {
      const result = await optimizeCatalogPhoto(original, kind);
      expect(result.ok).toBe(true);
      if (!result.ok) throw new Error("optimization failed");
      const meta = await sharp(result.bytes).metadata();
      expect(meta).toMatchObject({ format: "webp", width: PHOTO_PRESETS[kind].width, height: PHOTO_PRESETS[kind].height });
      expect(meta.exif).toBeUndefined();
      expect(result.bytes.length).toBeLessThanOrEqual(PHOTO_PRESETS[kind].maxBytes);
    }
  });
  it("bounds noisy photo storage and keeps the original in frame", async () => {
    const image = await sharp(randomBytes(1200 * 1000 * 3), { raw: { width: 1200, height: 1000, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
    const result = await optimizeCatalogPhoto(image, "product");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("optimization failed");
    expect(result.bytes.length).toBeLessThanOrEqual(180 * 1024);
    expect(result.bytes.length).toBeLessThan(image.length / 2);
    const portrait = await sharp({ create: { width: 100, height: 300, channels: 3, background: "#ff0000" } }).png().toBuffer();
    const fit = await optimizeCatalogPhoto(portrait, "shop");
    if (!fit.ok) throw new Error("optimization failed");
    const raw = await sharp(fit.bytes).raw().toBuffer();
    expect(raw[0]).toBeGreaterThan(245); expect(raw[1]).toBeGreaterThan(245); // white padding
  });
  it("rejects fake headers and oversize files instead of storing them", async () => {
    expect(await optimizeCatalogPhoto(Buffer.alloc(6 * 1024 * 1024), "shop")).toEqual({ ok: false, error: "FILE_TOO_LARGE" });
    expect(await optimizeCatalogPhoto(Buffer.from([0xff,0xd8,0xff,...Array(80).fill(0)]), "product")).toEqual({ ok: false, error: "INVALID_FILE" });
    expect(await optimizeCatalogPhoto(Buffer.from("<svg>unsafe content</svg>"), "product")).toEqual({ ok: false, error: "INVALID_FILE" });
  });
});
