import "server-only";
import { db } from "@/lib/db";
import { planBaskets, type Basket } from "@/lib/ops/budget";
import { listPublicMerchants } from "@/server/catalog/public";
import { listOpenZones } from "@/server/addresses/zones";
import { resolveOfferDiscounts } from "@/server/offers/service";

/** Baskets that fit the budget from shops open right now. Prices include running offers; the fee is an estimate. */
export async function suggestBaskets(input: { budgetEgp: number; people: number; businessType?: string; zoneFeeCents?: number | null }, now = new Date()): Promise<{ baskets: Basket[]; feeCents: number; feeIsEstimate: boolean; openShops: number }> {
  const budgetCents = Math.round(Math.min(5000, Math.max(20, input.budgetEgp)) * 100);
  const shops = (await listPublicMerchants(input.businessType ? { businessType: input.businessType } : {}, now)).filter((s) => s.isOpen);
  const zones = input.zoneFeeCents == null ? await listOpenZones() : [];
  const feeCents = input.zoneFeeCents ?? (zones.length ? Math.min(...zones.map((z) => z.feeCents)) : 0);
  if (shops.length === 0) return { baskets: [], feeCents, feeIsEstimate: input.zoneFeeCents == null, openShops: 0 };
  const ids = shops.map((s) => s.id);
  const since = new Date(now.getTime() - 60 * 86_400_000);
  const [products, sales] = await Promise.all([
    db.product.findMany({
      where: { merchantId: { in: ids }, archivedAt: null, isAvailable: true, category: { isActive: true, archivedAt: null } },
      select: { id: true, merchantId: true, nameAr: true, priceCents: true },
      take: 3000,
    }),
    db.orderItem.groupBy({ by: ["productId"], where: { order: { merchantId: { in: ids }, orderStatus: "DELIVERED", createdAt: { gte: since } } }, _sum: { quantity: true } }),
  ]);
  const discounts = await resolveOfferDiscounts(db, products.map((p) => ({ id: p.id, priceCents: p.priceCents })), now);
  const pop = new Map(sales.map((s) => [s.productId, s._sum.quantity ?? 0]));
  const byShop = shops.map((s) => ({
    id: s.id,
    name: s.name,
    products: products.filter((p) => p.merchantId === s.id).map((p) => ({ id: p.id, name: p.nameAr, priceCents: p.priceCents - (discounts.get(p.id)?.unitDiscountCents ?? 0), popularity: pop.get(p.id) ?? 0 })),
  }));
  return { baskets: planBaskets(byShop, budgetCents, feeCents, input.people), feeCents, feeIsEstimate: input.zoneFeeCents == null, openShops: shops.length };
}
