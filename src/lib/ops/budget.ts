// "اطلب بميزانيتك": the customer says how much they want to spend and for how many people; we build the best basket
// from each open shop that fits the budget INCLUDING the delivery fee (pure, unit-tested).
//
// It is a small knapsack: value = how popular an item is (what other customers order most), cost = its price.
// A greedy pass by popularity, one portion per person, then filling what's left, is close to optimal for menus this
// size and explains itself ("الأكتر طلباً").

export interface BudgetProduct { id: string; name: string; priceCents: number; popularity: number }
export interface BudgetShop { id: string; name: string; products: BudgetProduct[] }
export interface BasketLine { productId: string; name: string; priceCents: number; quantity: number }
export interface Basket { shopId: string; shopName: string; lines: BasketLine[]; itemsCents: number; feeCents: number; totalCents: number; leftCents: number; score: number }

export function planBasket(shop: BudgetShop, budgetCents: number, feeCents: number, people: number): Basket | null {
  const room = budgetCents - feeCents;
  if (room <= 0) return null;
  const portions = Math.min(10, Math.max(1, Math.trunc(people)));
  const items = shop.products.filter((p) => p.priceCents > 0).sort((a, b) => b.popularity - a.popularity || b.priceCents - a.priceCents);
  const qty = new Map<string, number>();
  let spent = 0;
  // 1) the most popular item that feeds everyone, then others while money allows (one portion per person each)
  for (const p of items) {
    const q = Math.min(portions, Math.floor((room - spent) / p.priceCents));
    if (q <= 0) continue;
    if (qty.size === 0 && q < portions && items.some((o) => o.priceCents * portions <= room)) continue; // prefer a main that feeds all
    qty.set(p.id, q);
    spent += q * p.priceCents;
    if (qty.size >= 4) break;
  }
  // 2) top up with the cheapest popular extras
  for (const p of [...items].sort((a, b) => a.priceCents - b.priceCents)) {
    if (spent + p.priceCents > room || qty.size >= 6) continue;
    if (!qty.has(p.id)) { qty.set(p.id, 1); spent += p.priceCents; }
  }
  if (qty.size === 0) return null;
  const byId = new Map(items.map((p) => [p.id, p]));
  const lines = [...qty].map(([id, quantity]) => ({ productId: id, name: byId.get(id)!.name, priceCents: byId.get(id)!.priceCents, quantity }));
  const popularity = lines.reduce((n, l) => n + (byId.get(l.productId)!.popularity + 1) * l.quantity, 0);
  const use = spent / room; // how well the budget is used
  return { shopId: shop.id, shopName: shop.name, lines, itemsCents: spent, feeCents, totalCents: spent + feeCents, leftCents: budgetCents - spent - feeCents, score: popularity * (0.5 + use) };
}

export function planBaskets(shops: BudgetShop[], budgetCents: number, feeCents: number, people: number, limit = 6): Basket[] {
  return shops
    .map((s) => planBasket(s, budgetCents, feeCents, people))
    .filter((b): b is Basket => b !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
