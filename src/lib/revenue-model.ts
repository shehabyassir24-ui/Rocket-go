interface MonthlyScenario {
  orders: number;
  merchantSubscriptions: number;
  ordinaryDays: number;
  premiumDays: number;
  delivery: number;
  rider: number;
  other: number;
  monthlyCosts: number;
  dailyAd: number;
  premiumAd: number;
  monthlyMerchant: number;
}
export function estimateMonth(s: MonthlyScenario) {
  const orders = s.orders * 30;
  const revenue = Math.round(orders * s.delivery * 100 + s.merchantSubscriptions * s.monthlyMerchant + s.ordinaryDays * s.dailyAd + s.premiumDays * s.premiumAd);
  const cost = Math.round((orders * (s.rider + s.other) + s.monthlyCosts) * 100);
  return { revenue, cost, net: revenue - cost, perOrder: Math.round((s.delivery - s.rider - s.other) * 100) };
}
