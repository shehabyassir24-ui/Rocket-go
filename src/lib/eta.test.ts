import { describe, expect, it } from "vitest";
import { distanceKm, estimateEta, formatEta, type EtaInput, promisedMinutes } from "./eta";

const now = new Date("2026-12-04T12:00:00Z");
const shop = { lat: 29.97, lng: 31.26 };
const home = { lat: 29.96, lng: 31.25 }; // ~1.45 km from the shop
const base: EtaInput = { orderStatus: "APPROVED", deliveryStatus: "AWAITING_DRIVER", approvedAt: now, prepMinutes: 20, shop, destination: home, driver: null, now };

describe("delivery estimate", () => {
  it("measures distance", () => {
    expect(distanceKm(shop, home)).toBeGreaterThan(1.3);
    expect(distanceKm(shop, home)).toBeLessThan(1.6);
  });

  it("no estimate before the shop accepts, or once it is over", () => {
    expect(estimateEta({ ...base, orderStatus: "AWAITING_MERCHANT_APPROVAL" })).toBeNull();
    expect(estimateEta({ ...base, orderStatus: "DELIVERED", deliveryStatus: "DELIVERED" })).toBeNull();
    expect(estimateEta({ ...base, orderStatus: "CANCELLED" })).toBeNull();
    expect(estimateEta({ ...base, deliveryStatus: "FAILED" })).toBeNull();
  });

  it("just accepted: prep time plus the ride, as a window", () => {
    const eta = estimateEta(base)!;
    // 20 prep + ~4.7 ride + 3 handover ≈ 28
    expect(eta.fromMinutes).toBeLessThanOrEqual(28);
    expect(eta.toMinutes).toBeGreaterThanOrEqual(28);
    expect(eta.toMinutes - eta.fromMinutes).toBeGreaterThanOrEqual(5);
  });

  it("gets shorter as prep time passes, and a slower shop takes longer", () => {
    const later = estimateEta({ ...base, approvedAt: new Date(now.getTime() - 15 * 60_000) })!;
    const slow = estimateEta({ ...base, prepMinutes: 45 })!;
    const fresh = estimateEta(base)!;
    expect(later.toMinutes).toBeLessThan(fresh.toMinutes);
    expect(slow.fromMinutes).toBeGreaterThan(fresh.toMinutes);
  });

  it("on the way: only the ride from the driver's position", () => {
    const near = estimateEta({ ...base, orderStatus: "OUT_FOR_DELIVERY", deliveryStatus: "PICKED_UP", driver: { lat: 29.961, lng: 31.251 } })!;
    expect(near.toMinutes).toBeLessThanOrEqual(10);
    const unknown = estimateEta({ ...base, orderStatus: "OUT_FOR_DELIVERY", deliveryStatus: "PICKED_UP", shop: null, destination: null })!;
    expect(unknown.fromMinutes).toBeGreaterThan(5); // no coordinates: a safe default, not zero
  });

  it("extra stops of a multi-shop trip add time", () => {
    const one = estimateEta({ ...base, deliveryStatus: "DRIVER_ASSIGNED" })!;
    const two = estimateEta({ ...base, deliveryStatus: "DRIVER_ASSIGNED", extraStops: 1 })!;
    expect(two.toMinutes).toBeGreaterThan(one.toMinutes);
  });

  it("formats", () => {
    expect(formatEta({ fromMinutes: 15, toMinutes: 25 })).toBe("15–25 دقيقة");
  });
});

describe("promisedMinutes (what the customer could expect at acceptance)", () => {
  it("covers prep, the ride and the handover, and grows with the distance and extra stops", () => {
    const shop = { lat: 30.0, lng: 31.0 };
    const near = promisedMinutes({ prepMinutes: 20, shop, destination: { lat: 30.005, lng: 31.0 } });
    const far = promisedMinutes({ prepMinutes: 20, shop, destination: { lat: 30.08, lng: 31.0 } });
    expect(near).toBeGreaterThanOrEqual(25);
    expect(far).toBeGreaterThan(near);
    expect(promisedMinutes({ prepMinutes: 20, shop, destination: { lat: 30.005, lng: 31.0 }, extraStops: 1 })).toBeGreaterThan(near);
    expect(promisedMinutes({ prepMinutes: null, shop: null, destination: null }) % 5).toBe(0);
  });
});
