import { describe, expect, it } from "vitest";
import { analyzeOperations, percentile, type OpsOrder } from "./analyze";

const now = new Date("2026-12-05T12:00:00Z");
function order(i: number, minutesAgo: number, items: [string, number][]): OpsOrder {
  const createdAt = new Date(now.getTime() - minutesAgo * 60_000);
  const plus = (m: number) => new Date(createdAt.getTime() + m * 60_000);
  return {
    id: `o${i}`, createdAt, awaitingAt: createdAt, approvedAt: plus(2), readyAt: plus(22), deliveredAt: plus(40),
    cancelled: false, declined: false, promisedMinutes: 45,
    subtotalCents: items.reduce((n, [, q]) => n + q * 5000, 0),
    items: items.map(([p, q]) => ({ productId: p, name: p, quantity: q, lineTotalCents: q * 5000 })),
  };
}

describe("operations analysis", () => {
  it("percentile", () => {
    expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3);
    expect(percentile([], 50)).toBeNull();
  });

  it("computes KPIs, ABC classes, pairs and a prep suggestion", () => {
    const orders = Array.from({ length: 40 }, (_, i) => order(i, 60 * 24 * (i % 20) + 30, i % 2 ? [["burger", 2], ["fries", 1]] : [["burger", 1], ["fries", 1]]));
    const r = analyzeOperations({
      orders,
      products: [{ id: "burger", name: "burger", priceCents: 5000, isAvailable: true }, { id: "fries", name: "fries", priceCents: 5000, isAvailable: true }, { id: "soup", name: "soup", priceCents: 5000, isAvailable: true }],
      prepMinutes: 10, ratings: [5, 4], days: 30, now,
    });
    expect(r.kpis.orders).toBe(40);
    expect(r.kpis.delivered).toBe(40);
    expect(r.products.abc[0]!.name).toBe("burger");
    expect(r.products.abc[0]!.cls).toBe("A");
    expect(r.products.slow.map((p) => p.name)).toContain("soup");
    expect(r.products.pairs[0]).toMatchObject({ together: 40 });
    expect(r.suggestedPrepMinutes).toBeGreaterThanOrEqual(20);
    expect(r.recommendations.some((x) => x.id === "prep-up")).toBe(true);
  });

  it("handles a shop with no orders", () => {
    const r = analyzeOperations({ orders: [], products: [], prepMinutes: null, ratings: [], days: 30, now });
    expect(r.kpis.orders).toBe(0);
    expect(r.recommendations.some((x) => x.id === "first-orders")).toBe(true);
  });
});
