import { expect, it } from "vitest";
import { amount, durations, rankedAds } from "./ad-pricing";

const prices = { daily: 3000, priorityDaily: 2000, packages: [7500, 15000, 25000, 40000] };
it("retains standard rates and applies the upgrade once per booked day", () => {
  expect(durations.map(d => amount(prices, d))).toEqual([3000, 6000, 7500, 15000, 25000, 40000]);
  expect(durations.map(d => amount(prices, d, true))).toEqual([5000, 10000, 13500, 29000, 55000, 100000]);
  expect(amount({ ...prices, priorityDaily: 500 }, 7, true)).toBe(18500);
});
it("rotates the first slot while keeping every standard ad in order", () => {
  const a = { priority: false, id: 1 }, b = { priority: true, id: 2 };
  const c = { priority: false, id: 3 }, d = { priority: true, id: 4 };
  const ads = [a,b,c,d];
  expect(rankedAds(ads, 0)).toEqual([b,d,a,c]);
  expect(rankedAds(ads, 60000)).toEqual([d,b,a,c]);
  expect(rankedAds(ads, 120000)).toEqual([b,d,a,c]);
  expect(rankedAds([a,c])).toEqual([a,c]);
  expect(rankedAds([])).toEqual([]);
});
