import { describe, expect, it } from "vitest";
import { canBuyTier, DEFAULT_MEMBERSHIP_PLANS, FALLBACK_TIER, isFreeTrialAt } from "./rules";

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

describe("first month fee waiver", () => {
  const end = new Date("2027-01-31T00:00:00Z");
  const membership = { trialEndsAt: end, expiresAt: new Date("2027-03-02T00:00:00Z") };
  it("lasts exactly 30 days, regardless of a paid renewal", () => {
    expect(isFreeTrialAt(membership, new Date("2026-12-31T23:59:59.999Z"))).toBe(false);
    expect(isFreeTrialAt(membership, new Date("2027-01-01T00:00:00Z"))).toBe(true);
    expect(isFreeTrialAt(membership, new Date(end.getTime() - 1))).toBe(true);
    expect(isFreeTrialAt(membership, end)).toBe(false);
  });
  it("is not available for a paid-only or inactive membership", () => {
    const at = new Date("2027-01-15T00:00:00Z");
    expect(isFreeTrialAt(null, at)).toBe(false);
    expect(isFreeTrialAt({ ...membership, trialEndsAt: null }, at)).toBe(false);
    expect(isFreeTrialAt({ ...membership, expiresAt: at }, at)).toBe(false);
  });
});
