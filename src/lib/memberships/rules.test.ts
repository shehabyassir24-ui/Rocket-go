import { describe, expect, it } from "vitest";
import { canBuyTier, DEFAULT_MEMBERSHIP_PLANS, FALLBACK_TIER } from "./rules";

describe("membership rules", () => {
  it("matches the agreed subscription prices (99 / 198 EGP a month, yearly = ten months)", () => {
    const by = Object.fromEntries(DEFAULT_MEMBERSHIP_PLANS.map((p) => [p.code, p]));
    expect(by["plus"]!.priceCents).toBe(9900);
    expect(by["premium"]!.priceCents).toBe(19800);
    expect(by["plus_yearly"]!.priceCents).toBe(99000);
    expect(by["premium_yearly"]!.priceCents).toBe(198000);
    expect(by["premium_yearly"]!.durationDays).toBe(365);
    expect(by["plus"]!.durationDays).toBe(30);
    expect(by["premium"]!.tier).toBe("BUSINESS");
    expect(by["plus"]!.tier).toBe("REGULAR");
    expect(FALLBACK_TIER).toBe("REGULAR");
  });
  it("never lets an active Premium be replaced by a lower tier", () => {
    expect(canBuyTier(null, "REGULAR")).toBe(true);
    expect(canBuyTier("REGULAR", "BUSINESS")).toBe(true);
    expect(canBuyTier("BUSINESS", "BUSINESS")).toBe(true);
    expect(canBuyTier("BUSINESS", "REGULAR")).toBe(false);
  });
});
