import { describe, expect, it } from "vitest";
import { activeReturnTrip, canOfferRepair, repairDate, repairMoney } from "./rules";
describe("repair rules", () => {
  it("parses bounded exact money", () => {
    expect(repairMoney("0")).toBe(0);
    expect(repairMoney("1250.09")).toBe(125009);
    for (const raw of ["-1", "1e3", "1.001", "1000000.01", "NaN", ""]) expect(repairMoney(raw)).toBeNull();
  });
  it("validates calendar days and offer capability", () => {
    expect(repairDate("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(repairDate("2027-02-29")).toBeNull();
    expect(canOfferRepair({ businessType: "phones", phoneRepairEnabled: false })).toBe(false);
    expect(canOfferRepair({ businessType: "phones", phoneRepairEnabled: true })).toBe(true);
    expect(canOfferRepair({ businessType: "phone_repair", phoneRepairEnabled: false })).toBe(true);
    expect(canOfferRepair({ businessType: "restaurant", phoneRepairEnabled: true })).toBe(false);
    expect(activeReturnTrip("CANCELLED")).toBe(false);
    expect(activeReturnTrip("DELIVERED")).toBe(true);
  });
});
