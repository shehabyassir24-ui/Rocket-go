import { describe, expect, it } from "vitest";
import { catalogPicture, catalogCacheControl, parseCatalogImageRequest } from "./catalog";
describe("bounded responsive public image delivery", () => {
  const rev = "a".repeat(24);
  it("uses explicit responsive sizes and versioned URLs", () => {
    const p = catalogPicture("product", "abc", rev, [96, 192, 288], "96px");
    expect(p.src).toBe(`/api/v1/products/abc/image?w=96&rev=${rev}`);
    expect(p.srcSet).toContain(`w=288&rev=${rev} 288w`);
    expect(p.sizes).toBe("96px");
  });
  it("rejects arbitrary resize widths and malformed revisions, retains cache-busting legacy URLs", () => {
    expect(parseCatalogImageRequest("shop", new URLSearchParams("w=256&rev=" + rev))).toEqual({ width: 256, revision: rev });
    expect(parseCatalogImageRequest("shop", new URLSearchParams("w=1234"))).toBeNull();
    expect(parseCatalogImageRequest("product", new URLSearchParams("w=96&rev=evil"))).toBeNull();
    expect(parseCatalogImageRequest("product", new URLSearchParams("v=123"))).toEqual({ width: undefined, revision: undefined });
  });
  it("only offers a long cache lifetime for a verified revision", () => {
    expect(catalogCacheControl({ width: 192, revision: rev })).toContain("max-age=86400");
    expect(catalogCacheControl({ width: 192 })).toContain("max-age=60,");
  });
});
