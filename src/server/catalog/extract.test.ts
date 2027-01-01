import { beforeEach, describe, expect, it, vi } from "vitest";
const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({ default: class { messages = { create }; } }));
import { aiConfigured, extractCatalog, parseExtracted, scanMime } from "./extract";
beforeEach(() => { vi.unstubAllEnvs(); create.mockReset(); });
describe("catalog document extraction", () => {
  it("validates PDF and image signatures, rejects other content", () => {
    expect(scanMime(Buffer.from("%PDF-1.7\nexample"))).toBe("application/pdf");
    expect(scanMime(Uint8Array.from([137,80,78,71,13,10,26,10,1,2,3,4]))).toBe("image/png");
    expect(scanMime(Buffer.from("<html>invalid file"))).toBeNull();
  });
  it("does not guess missing prices, enforces a strict output shape", () => {
    expect(parseExtracted('[{"name":"لبن"}]')[0]).toMatchObject({name:"لبن",price:"",stock:"",categoryId:""});
    expect(()=>parseExtracted('[{"name":"x","price":10}]')).toThrow();
    expect(()=>parseExtracted('[{"name":"x","id":"other"}]')).toThrow();
  });
  it("uses only authorized configured provider, attaches correct image/PDF and handles truncated output", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY",""); vi.stubEnv("ROCKET_AI_MODEL","");
    expect(aiConfigured()).toBe(false);
    await expect(extractCatalog(Buffer.from("data"),"application/pdf")).rejects.toThrow("Not configured");
    vi.stubEnv("ANTHROPIC_API_KEY","test-only"); vi.stubEnv("ROCKET_CATALOG_AI_MODEL","test-model");
    create.mockResolvedValue({stop_reason:"end_turn",content:[{type:"text",text:'[{"name":"لبن","price":"10.50","stock":"4","barcode":"00123456"}]'}]});
    for (const mime of ["image/png","application/pdf"] as const) {
      expect(await extractCatalog(Buffer.from("fake test payload"),mime)).toMatchObject([{name:"لبن",price:"10.50",stock:"4"}]);
      expect(create.mock.lastCall?.[0].messages[0].content[0]).toMatchObject({type:mime==="application/pdf"?"document":"image",source:{media_type:mime}});
    }
    create.mockResolvedValue({stop_reason:"max_tokens",content:[{type:"text",text:"[]"}]});
    await expect(extractCatalog(Buffer.from("test"),"application/pdf")).rejects.toThrow("Incomplete extraction");
    vi.unstubAllEnvs();
  });
});
