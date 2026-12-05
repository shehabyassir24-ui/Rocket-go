/**
 * Smart operations + budget planner (real PostgreSQL):  DATABASE_URL=... npm run test:integration
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { subscribeShop } from "@/test/subscribe";
import { loadOpsReport } from "./service";
import { loadMerchantHub } from "./hub";
import { askAssistant } from "./assistant";
import { suggestBaskets } from "./budget";

process.env.APP_URL ??= "http://localhost:3000";
process.env.SESSION_SECRET ??= "s".repeat(48);
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
delete process.env.ANTHROPIC_API_KEY; // the built-in answers must work on their own

let n = 0;
async function user(role: "CUSTOMER" | "MERCHANT") {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2012${String(n).padStart(8, "0")}`, name: `U${n} Family`, passwordHash: "x", role, status: "ACTIVE", phoneVerifiedAt: new Date() } });
  return { u, actor: { id: u.id, role, isSuperAdmin: false, permissions: [] } as Actor };
}

async function setup() {
  const owner = await user("MERCHANT");
  const customer = await user("CUSTOMER");
  const shop = await db.merchant.create({ data: { ownerId: owner.u.id, name: `shop${n}`, businessType: "restaurant", status: "APPROVED" } });
  await subscribeShop(db, shop.id);
  const category = await db.category.create({ data: { nameAr: "عام" } });
  const burger = await db.product.create({ data: { merchantId: shop.id, categoryId: category.id, nameAr: "برجر", priceCents: 8_000 } });
  const fries = await db.product.create({ data: { merchantId: shop.id, categoryId: category.id, nameAr: "بطاطس", priceCents: 2_500 } });
  await db.product.create({ data: { merchantId: shop.id, categoryId: category.id, nameAr: "شوربة", priceCents: 3_000 } });
  for (let i = 0; i < 6; i++) {
    const createdAt = new Date(Date.now() - (i + 1) * 86_400_000);
    const order = await db.order.create({ data: { customerId: customer.u.id, merchantId: shop.id, orderStatus: "DELIVERED", subtotalCents: 10_500, deliveryFeeCents: 2_000, totalCents: 12_500, merchantTierSnap: "REGULAR", commissionBp: 0, commissionBaseCents: 0, commissionCents: 0, deliveryRuleSnap: {}, addressSnap: {}, createdAt, approvedAt: new Date(createdAt.getTime() + 120_000) } });
    await db.orderEvent.create({ data: { orderId: order.id, field: "orderStatus", toValue: "DELIVERED", createdAt: new Date(createdAt.getTime() + 40 * 60_000) } });
    await db.orderItem.createMany({ data: [
      { orderId: order.id, productId: burger.id, nameSnapshot: "برجر", unitPriceCents: 8_000, quantity: 1, lineTotalCents: 8_000 },
      { orderId: order.id, productId: fries.id, nameSnapshot: "بطاطس", unitPriceCents: 2_500, quantity: 1, lineTotalCents: 2_500 },
    ] });
  }
  return { owner, customer, shop, burger, fries };
}

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "OrderItem","OrderEvent","Order","Product","Category","RateLimitHit","Notification","AuditLog","Merchant","BusinessType","User" RESTART IDENTITY CASCADE');
  await db.businessType.create({ data: { code: "restaurant", nameAr: "مطعم" } });
});

describe("smart operations", () => {
  it("builds the report only for the shop owner", async () => {
    const { owner, customer } = await setup();
    const { report } = await loadOpsReport(owner.actor, 30);
    expect(report.kpis.orders).toBe(6);
    expect(report.kpis.delivered).toBe(6);
    expect(report.products.abc[0]!.name).toBe("برجر");
    expect(report.products.slow.map((p) => p.name)).toContain("شوربة");
    expect(report.products.pairs[0]).toMatchObject({ together: 6 });
    await expect(loadOpsReport(customer.actor, 30)).rejects.toBeInstanceOf(AuthorizationError);
    const lonely = await user("MERCHANT");
    await expect(loadOpsReport(lonely.actor, 30)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("hub counts and the assistant answer without an AI key", async () => {
    const { owner, customer } = await setup();
    const hub = await loadMerchantHub(owner.actor);
    expect(hub).toBeTruthy();
    const a = await askAssistant(owner.actor, "ايه أحسن منتجاتي؟");
    expect(a).toMatchObject({ ok: true, source: "rules" });
    if (a.ok) expect(a.answer).toContain("برجر");
    expect(await askAssistant(owner.actor, "x")).toEqual({ ok: false, error: "INVALID_REQUEST" });
    await expect(askAssistant(customer.actor, "مرحبا")).rejects.toBeInstanceOf(AuthorizationError);
  });
});

describe("budget planner", () => {
  it("suggests a basket within budget with the most popular items first", async () => {
    const { shop, burger } = await setup();
    const r = await suggestBaskets({ budgetEgp: 200, people: 2, zoneFeeCents: 2_000 });
    expect(r.baskets).toHaveLength(1);
    const b = r.baskets[0]!;
    expect(b.shopId).toBe(shop.id);
    expect(b.totalCents).toBeLessThanOrEqual(20_000);
    expect(b.lines[0]).toMatchObject({ productId: burger.id, quantity: 2 });
    expect((await suggestBaskets({ budgetEgp: 30, people: 1, zoneFeeCents: 2_000 })).baskets).toHaveLength(0);
  });
});
