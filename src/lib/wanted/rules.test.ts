import { describe, expect, it } from "vitest";
import { cleanText, hasContactInfo, isUnanswered, prepLabel, rankOffers } from "./rules";

describe("wanted rules", () => {
  it("refuses phone numbers and links, in Arabic or Latin digits", () => {
    expect(hasContactInfo("كلمني 01012345678")).toBe(true);
    expect(hasContactInfo("٠١٠ ١٢٣ ٤٥٦٧٨")).toBe(true);
    expect(hasContactInfo("شوف wa.me/2010")).toBe(true);
    expect(hasContactInfo("https://x.y")).toBe(true);
    expect(hasContactInfo("فلتر زيت تويوتا كورولا 2016")).toBe(false);
    expect(hasContactInfo("رقم القطعة 90915-YZZE1")).toBe(false);
  });

  it("cleans text", () => {
    expect(cleanText("  فلتر\u0007   زيت  ", 50)).toBe("فلتر زيت");
    expect(cleanText(5, 10)).toBe("");
  });

  it("ranks offers by total and badges the cheapest and fastest", () => {
    const r = rankOffers([
      { id: "a", priceCents: 50_000, deliveryFeeCents: 3_000, prepMinutes: 60 },
      { id: "b", priceCents: 45_000, deliveryFeeCents: 5_000, prepMinutes: 1440 },
      { id: "c", priceCents: 60_000, deliveryFeeCents: 0, prepMinutes: 30 },
    ]);
    expect(r.map((o) => o.id)).toEqual(["b", "a", "c"]);
    expect(r[0]!.badges).toEqual(["cheapest"]);
    expect(r[2]!.badges).toEqual(["fastest"]);
    expect(rankOffers([{ id: "x", priceCents: 1, deliveryFeeCents: 0, prepMinutes: 5 }])[0]!.badges).toEqual([]);
  });

  it("marks requests nobody answered for a day", () => {
    const now = new Date("2026-12-05T12:00:00Z");
    expect(isUnanswered({ createdAt: new Date("2026-12-04T11:00:00Z"), offerCount: 0 }, now)).toBe(true);
    expect(isUnanswered({ createdAt: new Date("2026-12-05T11:00:00Z"), offerCount: 0 }, now)).toBe(false);
    expect(isUnanswered({ createdAt: new Date("2026-12-01T11:00:00Z"), offerCount: 2 }, now)).toBe(false);
  });

  it("prep labels", () => {
    expect(prepLabel(45)).toBe("خلال 45 دقيقة");
    expect(prepLabel(120)).toBe("خلال ساعتين");
    expect(prepLabel(2880)).toBe("خلال يومين");
  });
});
