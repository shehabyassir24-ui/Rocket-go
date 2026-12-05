import { describe, expect, it } from "vitest";
import { planBasket, planBaskets } from "./budget";

const shop = (id: string, products: [string, number, number][]) => ({ id, name: id, products: products.map(([pid, price, pop]) => ({ id: pid, name: pid, priceCents: price, popularity: pop })) });

describe("budget planner", () => {
  it("never goes over the budget including delivery", () => {
    const s = shop("a", [["burger", 6000, 50], ["fries", 2000, 30], ["cola", 1500, 20], ["salad", 3000, 1]]);
    for (const budget of [5000, 10000, 20000, 33333]) {
      const b = planBasket(s, budget, 1500, 2);
      if (b) {
        expect(b.totalCents).toBeLessThanOrEqual(budget);
        expect(b.leftCents).toBe(budget - b.totalCents);
      }
    }
  });

  it("feeds everyone with the most popular main when it fits", () => {
    const b = planBasket(shop("a", [["burger", 6000, 50], ["fries", 2000, 30]]), 20000, 1500, 2)!;
    expect(b.lines.find((l) => l.productId === "burger")?.quantity).toBe(2);
  });

  it("returns null when the fee alone eats the budget", () => {
    expect(planBasket(shop("a", [["x", 100, 1]]), 1000, 1000, 1)).toBeNull();
  });

  it("ranks shops and drops those that cannot fit", () => {
    const list = planBaskets([shop("cheap", [["a", 1000, 10]]), shop("pricey", [["b", 900000, 99]]), shop("popular", [["c", 3000, 80]])], 10000, 1000, 1);
    expect(list.map((b) => b.shopId)).toEqual(["popular", "cheap"]);
  });
});
