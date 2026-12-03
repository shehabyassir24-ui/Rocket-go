import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("keeps plain paths on this site, with their query", () => {
    expect(safeNext("/checkout")).toBe("/checkout");
    expect(safeNext("/account/orders?tab=active")).toBe("/account/orders?tab=active");
  });

  it("refuses anything that could leave the site or loop back to sign-in", () => {
    for (const bad of ["", "checkout", "//evil.com", "/\\evil.com", "https://evil.com", "/x?u=https://evil.com", "/login", "/login?next=/x", "/register", "/api/v1/x", "/a\nb", undefined, 42, "/" + "a".repeat(400)]) {
      expect(safeNext(bad)).toBeNull();
    }
  });
});
