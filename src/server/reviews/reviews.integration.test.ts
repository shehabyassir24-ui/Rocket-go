/**
 * Shop reviews (real PostgreSQL):  DATABASE_URL=... npm run test:integration
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { getMyReviews, getRatingSummaries, listMerchantReviews, listPublicReviews, listReviewsForAdmin, setReviewHidden, submitReview } from "./service";
import { subscribeShop } from "@/test/subscribe";

process.env.APP_URL ??= "http://localhost:3000";
process.env.SESSION_SECRET ??= "s".repeat(48);
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");

const admin: Actor = { id: "admin-1", role: "ADMIN", isSuperAdmin: true, permissions: [] };
const limited: Actor = { id: "admin-2", role: "ADMIN", isSuperAdmin: false, permissions: ["users.view"] };
let n = 0;

async function user(role: "CUSTOMER" | "MERCHANT", name = `U${n + 1} Family`) {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2011${String(n).padStart(8, "0")}`, name, passwordHash: "x", role, status: "ACTIVE", phoneVerifiedAt: new Date() } });
  return { u, actor: { id: u.id, role, isSuperAdmin: false, permissions: [] } as Actor };
}

async function setup(status: "DELIVERED" | "PREPARING" = "DELIVERED") {
  const owner = await user("MERCHANT");
  const customer = await user("CUSTOMER", "Mona Ali");
  const shop = await db.merchant.create({ data: { ownerId: owner.u.id, name: `shop${n}`, businessType: "restaurant", status: "APPROVED" } });
  await subscribeShop(db, shop.id);
  const order = await db.order.create({ data: { customerId: customer.u.id, merchantId: shop.id, orderStatus: status, subtotalCents: 10_000, deliveryFeeCents: 2_000, totalCents: 12_000, merchantTierSnap: "REGULAR", commissionBp: 800, commissionBaseCents: 10_000, commissionCents: 800, deliveryRuleSnap: {}, addressSnap: {} } });
  return { owner, customer, shop, order };
}

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "ShopReview","OrderEvent","Order","RateLimitHit","Notification","AuditLog","Merchant","BusinessType","User" RESTART IDENTITY CASCADE');
  await db.businessType.create({ data: { code: "restaurant", nameAr: "مطعم" } });
});

describe("shop reviews", () => {
  it("lets only the customer of a delivered sub-order rate it, once, and edits on a second save", async () => {
    const { owner, customer, shop, order } = await setup();
    const stranger = await user("CUSTOMER");

    await expect(submitReview(stranger.actor, { orderId: order.id, rating: 5 })).rejects.toBeInstanceOf(NotFoundError);
    await expect(submitReview(owner.actor, { orderId: order.id, rating: 5 })).rejects.toBeInstanceOf(AuthorizationError);
    expect(await submitReview(customer.actor, { orderId: order.id, rating: 6 })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect(await submitReview(customer.actor, { orderId: order.id, rating: 3.5 })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect(await submitReview(customer.actor, { orderId: order.id, rating: 4, comment: "x".repeat(501) })).toEqual({ ok: false, error: "INVALID_REQUEST" });

    const first = await submitReview(customer.actor, { orderId: order.id, rating: 4, comment: "  أكل ممتاز\u0007  " });
    expect(first.ok).toBe(true);
    const again = await submitReview(customer.actor, { orderId: order.id, rating: 5, comment: "" });
    expect(again).toEqual(first);
    expect(await db.shopReview.count()).toBe(1);
    expect(await getMyReviews(customer.actor, [order.id])).toEqual([{ orderId: order.id, rating: 5, comment: null, hiddenAt: null }]);
    expect(await db.notification.count({ where: { userId: owner.u.id, type: "REVIEW_RECEIVED" } })).toBe(1); // only on creation
    expect(await db.auditLog.count({ where: { entityType: "ShopReview" } })).toBe(2);
    expect((await getRatingSummaries([shop.id])).get(shop.id)).toEqual({ average: 5, count: 1 });
  });

  it("refuses orders that were not delivered yet", async () => {
    const { customer, order } = await setup("PREPARING");
    expect(await submitReview(customer.actor, { orderId: order.id, rating: 5 })).toEqual({ ok: false, error: "NOT_DELIVERED" });
  });

  it("shows only visible reviews and the author's first name; admins hide and restore", async () => {
    const { owner, customer, shop, order } = await setup();
    const r = await submitReview(customer.actor, { orderId: order.id, rating: 2, comment: "اتأخر" });
    if (!r.ok) throw new Error("setup");

    const pub = await listPublicReviews(shop.id);
    expect(pub.summary).toMatchObject({ average: 2, count: 1 });
    expect(pub.reviews[0]).toMatchObject({ author: "Mona", rating: 2, comment: "اتأخر" });
    expect(JSON.stringify(pub)).not.toContain("Ali");

    await expect(setReviewHidden(limited, r.reviewId, true)).rejects.toBeInstanceOf(AuthorizationError);
    await setReviewHidden(admin, r.reviewId, true);
    expect((await listPublicReviews(shop.id)).summary.count).toBe(0);
    expect((await getRatingSummaries([shop.id])).has(shop.id)).toBe(false);
    expect(await listMerchantReviews(owner.actor)).toMatchObject({ hidden: 1, summary: { count: 0 } });
    expect(await listReviewsForAdmin(admin, { hidden: true })).toHaveLength(1);

    await setReviewHidden(admin, r.reviewId, false);
    expect((await listPublicReviews(shop.id)).summary.count).toBe(1);
    expect(await db.auditLog.count({ where: { action: { in: ["REVIEW_HIDDEN", "REVIEW_RESTORED"] } } })).toBe(2);
  });

  it("is protected in the database: rating range, no delete, owner never changes", async () => {
    const { customer, order } = await setup();
    const r = await submitReview(customer.actor, { orderId: order.id, rating: 3 });
    if (!r.ok) throw new Error("setup");
    await expect(db.$executeRawUnsafe(`UPDATE "ShopReview" SET "rating" = 9 WHERE "id" = '${r.reviewId}'`)).rejects.toThrow();
    await expect(db.shopReview.delete({ where: { id: r.reviewId } })).rejects.toThrow();
    const other = await user("CUSTOMER");
    await expect(db.shopReview.update({ where: { id: r.reviewId }, data: { customerId: other.u.id } })).rejects.toThrow();
  });
});
