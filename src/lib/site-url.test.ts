import { describe, expect, it } from "vitest";
import { siteUrl } from "./site-url";

describe("Rocket production address", () => {
  it("uses the actual storefront for links and message uploads", () => {
    for (const base of ["https://rocket-go-nu.vercel.app/", "https://rocket-go.online", "https://www.rocket-go.online"]) {
      expect(siteUrl(base, "production")).toBe("https://www.rocket-go.online");
    }
  });
  it("preserves other projects, local development and previews", () => {
    expect(siteUrl("https://rocket-go-nu.vercel.app", "preview")).toBe("https://rocket-go-nu.vercel.app");
    expect(siteUrl("http://localhost:3000", "development")).toBe("http://localhost:3000");
    expect(siteUrl("https://example.com", "production")).toBe("https://example.com");
  });
});
