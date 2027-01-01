import { describe, expect, it } from "vitest";
import { deliverySplit, settlementReady } from "./delivery-split";

describe("Rocket delivery finance", () => {
  it("splits cash exactly in piasters including odd amounts", () => {
    expect(deliverySplit(1500, 80, null)).toEqual({ rocketRiderPercent: 80, rocketShareCents: 300 });
    expect(deliverySplit(1001, 80, null).rocketShareCents).toBe(200);
    expect(deliverySplit(1001, 100, null).rocketShareCents).toBe(0);
    expect(deliverySplit(1001, 0, null).rocketShareCents).toBe(1001);
  });
  it("never creates a fee for a legacy, opted-out or free delivery", () => {
    expect(deliverySplit(1500, null, null).rocketShareCents).toBeNull();
    expect(deliverySplit(1500, 80, "FREE_DELIVERY").rocketShareCents).toBeNull();
  });
  it("only allows actual collected deliveries to settle once", () => {
    const row = { rocketShareCents: 300, rocketSettledAt: null, deliveredAt: new Date(), collectedAt: new Date(), collectionStatus: "COLLECTED", orderStatus: "DELIVERED", deliveryStatus: "DELIVERED" };
    expect(settlementReady(row)).toBe(true);
    for (const change of [{ rocketSettledAt: new Date() }, { collectedAt: null }, { deliveredAt: null }, { rocketShareCents: 0 }, { rocketShareCents: null }, { collectionStatus: "EXCEPTION" }, { orderStatus: "CANCELLED" }, { deliveryStatus: "FAILED" }]) {
      expect(settlementReady({ ...row, ...change })).toBe(false);
    }
  });
});
