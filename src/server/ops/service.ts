import "server-only";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { promisedMinutes } from "@/lib/eta";
import { analyzeOperations, type OpsOrder, type OpsReport } from "@/lib/ops/analyze";
import { AuthorizationError, NotFoundError } from "@/server/errors";

export const OPS_WINDOWS = [7, 30, 90] as const;
export type OpsWindow = (typeof OPS_WINDOWS)[number];

function pt(lat: unknown, lng: unknown) {
  return typeof lat === "number" && typeof lng === "number" ? { lat, lng } : null;
}

/** The shop owner's operations report over the last `days` days. Only their own shop's orders are read. */
export async function loadOpsReport(actor: Actor, days: OpsWindow = 30, now = new Date()): Promise<{ shopName: string; report: OpsReport; truncated: boolean }> {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
  const shop = await db.merchant.findUnique({ where: { ownerId: actor.id }, select: { id: true, name: true, lat: true, lng: true, prepMinutes: true } });
  if (!shop) throw new NotFoundError();
  const since = new Date(now.getTime() - days * 86_400_000);
  const [rows, products, reviews] = await Promise.all([
    db.order.findMany({
      where: { merchantId: shop.id, createdAt: { gte: since, lte: now } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5001,
      select: {
        id: true,
        createdAt: true,
        approvedAt: true,
        orderStatus: true,
        subtotalCents: true,
        addressSnap: true,
        delivery: { select: { deliveredAt: true } },
        items: { select: { productId: true, nameSnapshot: true, quantity: true, lineTotalCents: true } },
        events: { where: { field: "orderStatus", toValue: { in: ["AWAITING_MERCHANT_APPROVAL", "READY", "DELIVERED"] } }, orderBy: { createdAt: "asc" }, select: { toValue: true, createdAt: true } },
      },
    }),
    db.product.findMany({ where: { merchantId: shop.id, archivedAt: null }, select: { id: true, nameAr: true, priceCents: true, isAvailable: true } }),
    db.shopReview.findMany({ where: { merchantId: shop.id, createdAt: { gte: since, lte: now } }, select: { rating: true } }),
  ]);
  const shopPt = pt(shop.lat, shop.lng);
  const orders: OpsOrder[] = [];
  for (const r of rows.slice(0,5000)) {
    const at = (v: string) => r.events.find((e) => e.toValue === v)?.createdAt ?? null;
    const awaitingAt = at("AWAITING_MERCHANT_APPROVAL");
    if (!awaitingAt && !r.approvedAt) continue; // never paid: the customer walked away, not the shop's doing
    const snap = (r.addressSnap ?? null) as { lat?: unknown; lng?: unknown } | null;
    orders.push({
      id: r.id,
      createdAt: r.createdAt,
      awaitingAt,
      approvedAt: r.approvedAt,
      readyAt: at("READY"),
      deliveredAt: r.orderStatus === "DELIVERED" ? (r.delivery?.deliveredAt ?? at("DELIVERED")) : null,
      cancelled: r.orderStatus === "CANCELLED",
      declined: r.orderStatus === "REJECTED" || (r.orderStatus === "CANCELLED" && !r.approvedAt),
      subtotalCents: r.subtotalCents,
      promisedMinutes: promisedMinutes({ prepMinutes: shop.prepMinutes, shop: shopPt, destination: pt(snap?.lat, snap?.lng) }),
      items: r.items.map((i) => ({ productId: i.productId, name: i.nameSnapshot, quantity: i.quantity, lineTotalCents: i.lineTotalCents })),
    });
  }
  const report = analyzeOperations({
    orders,
    products: products.map((p) => ({ id: p.id, name: p.nameAr, priceCents: p.priceCents, isAvailable: p.isAvailable })),
    prepMinutes: shop.prepMinutes,
    ratings: reviews.map((r) => r.rating),
    days,
    now,
  });
  return { shopName: shop.name, report, truncated: rows.length > 5000 };
}
