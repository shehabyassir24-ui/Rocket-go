// Scenario models. All values are merchant-supplied estimates, not historical facts.
const finite = (...values: number[]) => values.every(v => Number.isFinite(v) && v >= 0 && v <= 1e9);
export function profitScenario(price: number, cost: number, fee: number, fixed: number, orders: number) {
  if (!finite(price, cost, fee, fixed, orders) || !Number.isInteger(orders) || price === 0) return null;
  const [priceCents, costCents, feeCents, fixedCents] = [price, cost, fee, fixed].map(v => Math.round(v * 100));
  if (!priceCents || !Number.isSafeInteger(priceCents! * orders) || !Number.isSafeInteger((costCents! + feeCents!) * orders + fixedCents!)) return null;
  const contribution = priceCents! - costCents! - feeCents!;
  return { contribution: contribution / 100, margin: contribution / priceCents!, breakEven: contribution > 0 ? Math.ceil(fixedCents! / contribution) : null,
    revenue: orders * priceCents! / 100, profit: (orders * contribution - fixedCents!) / 100 };
}
/** EOQ = sqrt(2DS/H); reorder point = daily demand × lead time + safety stock. */
export function inventoryScenario(dailyDemand: number, orderCost: number, holdingCost: number, leadDays: number, safety: number, stock: number) {
  if (!finite(dailyDemand, orderCost, holdingCost, leadDays, safety, stock) || holdingCost < 0.01 || dailyDemand < 0.001 || orderCost < 0.01) return null;
  const eoq = Math.max(1, Math.round(Math.sqrt(2 * dailyDemand * 365 * orderCost / holdingCost)));
  const reorderPoint = Math.ceil(dailyDemand * leadDays + safety);
  return { eoq, reorderPoint, shouldOrder: stock <= reorderPoint, coverageDays: stock / dailyDemand };
}
/** Capacity for an independent preparer (one order at a time) at a target utilisation, not a queue delay prediction. */
export function capacityScenario(ordersHour: number, prepMinutes: number, workers: number, utilisationPercent: number) {
  if (!finite(ordersHour, prepMinutes, workers, utilisationPercent) || prepMinutes < 0.01 || workers < 1 || !Number.isInteger(workers) || utilisationPercent < 1 || utilisationPercent >= 100) return null;
  const capacity = workers * 60 / prepMinutes;
  const planned = capacity * utilisationPercent / 100;
  return { capacity, planned, load: ordersHour / capacity, required: Math.max(1, Math.ceil(ordersHour / (60 / prepMinutes * utilisationPercent / 100))), gap: Math.max(0, ordersHour - planned) };
}
