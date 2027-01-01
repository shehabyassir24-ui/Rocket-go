import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { publicImageRevision, resizePublicImage } from "./public-image";
describe("public WebP derivatives", () => {
  it("uses a stable opaque version which changes for each uploaded key", () => {
    const old = publicImageRevision("product-images/id/a.webp");
    expect(old).toMatch(/^[a-f0-9]{24}$/);
    expect(publicImageRevision("product-images/id/a.webp")).toBe(old);
    expect(publicImageRevision("product-images/id/b.webp")).not.toBe(old);
    expect(publicImageRevision(null)).toBeNull();
  });
  it("keeps proportions, reduces transferred bytes and never enlarges a picture", async () => {
    const pixels = Buffer.alloc(768 * 432 * 3);
    for (let i = 0; i < pixels.length; i++) pixels[i] = (i * 13 + Math.floor(i / 7) * 29) % 256;
    const original = await sharp(pixels, { raw: { width: 768, height: 432, channels: 3 } }).webp({ quality: 85 }).toBuffer();
    const smaller = await resizePublicImage(original, 192);
    expect(await sharp(smaller).metadata()).toMatchObject({ width: 192, height: 108, format: "webp" });
    expect(smaller.length).toBeLessThan(original.length);
    const noUpscale = await resizePublicImage(smaller, 768);
    expect(await sharp(noUpscale).metadata()).toMatchObject({ width: 192, height: 108 });
  });
});
