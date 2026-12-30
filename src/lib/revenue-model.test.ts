import { expect, it } from "vitest";
import { estimateMonth } from "./revenue-model";
it("calculates contribution, costs and negative margins without double-counting rider earnings", () => {
  const s = { orders: 15, merchantSubscriptions: 10, ordinaryDays: 20, premiumDays: 20, delivery: 15, rider: 12, other: 2, monthlyCosts: 1500, dailyAd: 3000, premiumAd: 5000, monthlyMerchant: 20000 };
  expect(estimateMonth(s)).toEqual({ revenue: 1035000, cost: 780000, net: 255000, perOrder: 100 });
  expect(estimateMonth({ ...s, delivery: 10 }).perOrder).toBe(-400);
});
