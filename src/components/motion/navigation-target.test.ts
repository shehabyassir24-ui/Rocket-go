import { describe, expect, it } from "vitest";
import { navigationTarget } from "./navigation-target";

const home = "https://rocket-go.online/";
describe("navigation progress target", () => {
  it("accepts internal paths and query filters", () => {
    expect(navigationTarget(home, "/explore")).toBe("/explore");
    expect(navigationTarget(home + "explore", "?type=pharmacy")).toBe("/explore?type=pharmacy");
    expect(navigationTarget(home, "https://rocket-go.online/services#new")).toBe("/services");
  });
  it("does not treat same page, anchors, external URLs or downloads as routes", () => {
    for (const href of ["#main", "/", "https://example.com/", "mailto:hello@example.com", "tel:101", "/api/foo", "/brand/rocket-r.svg", "/local/media?id=one", "https://someone@rocket-go.online/shops"]) {
      expect(navigationTarget(home, href)).toBeNull();
    }
    expect(navigationTarget(home + "explore?type=one", "?type=one#shops")).toBeNull();
  });
});
