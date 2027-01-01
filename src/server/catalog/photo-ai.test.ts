import { afterEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { generateCatalogPhoto, photoAIConfigured } from "./photo-ai";

afterEach(() => vi.unstubAllEnvs());
describe("AI catalog illustration", () => {
  it("keeps API credentials server-side, returns a watermarked fitted preview, without storing a file", async () => {
    vi.stubEnv("ROCKET_IMAGE_API_KEY", "test-only");
    vi.stubEnv("ROCKET_IMAGE_AI_MODEL", "gpt-image-2.6-flare");
    const source = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#ffffff" } }).webp().toBuffer();
    const mock = vi.fn(async () => new Response(JSON.stringify({ data: [{ b64_json: source.toString("base64") }] }), { status: 200 }));
    const bytes = await generateCatalogPhoto("product", "Tea", "Box", mock as unknown as typeof fetch);
    expect(mock).toHaveBeenCalledTimes(1);
    expect(mock).toHaveBeenCalledWith("https://api.openai.com/v1/images/generations", expect.objectContaining({ method: "POST", body: expect.stringContaining('"model":"gpt-image-2.6-flare"') }));
    expect(await sharp(bytes).metadata()).toMatchObject({ format: "webp", width: 768, height: 768 });
    expect(bytes.length).toBeLessThan(180 * 1024);
    const sample = await sharp(bytes).extract({ left: 560, top: 713, width: 1, height: 1 }).raw().toBuffer();
    expect(sample[0]).toBeLessThan(100);
  });
  it("fails safely when not configured or when the provider does not return a real image", async () => {
    vi.stubEnv("ROCKET_IMAGE_API_KEY", "");
    expect(photoAIConfigured()).toBe(false);
    await expect(generateCatalogPhoto("shop", "shop", "")).rejects.toThrow("AI_NOT_CONFIGURED");
    vi.stubEnv("ROCKET_IMAGE_API_KEY", "test-only");
    const mock = async () => new Response(JSON.stringify({ data: [{ b64_json: "invalid" }] }), { status: 200 });
    await expect(generateCatalogPhoto("shop", "shop", "", mock)).rejects.toThrow("IMAGE_GENERATION_FAILED");
  });
});
