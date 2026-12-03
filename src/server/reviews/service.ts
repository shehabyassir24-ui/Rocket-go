import "server-only";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { consumeRateLimit } from "@/lib/rate-limit";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { notifyInTx } from "@/server/notifications/service";

/*
 * Shop reviews. Rules:
 * - Only the customer of a sub-order that reached DELIVERED can rate its shop, once per sub-order (later saves edit it).
 * - Rating 1..5, optional comment up to 500 characters (also enforced in the database).
 * - Admins with complaints.manage hide or restore a review (never delete). Hidden reviews leave every public number.
 * - Public reads expose only the rating, the comment, the date and the author's FIRST name.
 */

export type ReviewError = "INVALID_REQUEST" | "NOT_DELIVERED" | "RATE_LIMITED";
export type ReviewResult = { ok: true; reviewId: string } | { ok: false; error: ReviewError };

export const REVIEW_COMMENT_MAX = 500;

export interface RatingSummary {
  average: number;
  count: number;
}

function cleanComment(raw: unknown): string | null | undefined {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") return undefined;
  // Drop control characters (keep new lines), collapse runs of blank lines.
  const text = raw.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length === 0) return null;
  return text.length > REVIEW_COMMENT_MAX ? undefined : text;
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0]?.slice(0, 30) || "عميل";
}

/** The customer rates the shop of one of THEIR delivered sub-orders. Saving again edits the same review. */
export async function submitReview(actor: Actor, input: { orderId: string; rating: number; comment?: string | null }): Promise<ReviewResult> {
  if (actor.role !== "CUSTOMER") throw new AuthorizationError();
  const rating = Number(input.rating);
  const comment = cleanComment(input.comment);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || comment === undefined) return { ok: false, error: "INVALID_REQUEST" };
  const order = await db.order.findFirst({ where: { id: String(input.orderId).slice(0, 64), customerId: actor.id }, select: { id: true, number: true, merchantId: true, orderStatus: true, merchant: { select: { ownerId: true } } } }); // owner-scoped
  if (!order) throw new NotFoundError();
  if (order.orderStatus !== "DELIVERED") return { ok: false, error: "NOT_DELIVERED" };
  if (!(await consumeRateLimit(`review:${actor.id}`, 30, 86_400))) return { ok: false, error: "RATE_LIMITED" };

  return db.$transaction(async (tx) => {
    const existing = await tx.shopReview.findUnique({ where: { orderId: order.id }, select: { id: true, rating: true } });
    if (existing) {
      await tx.shopReview.update({ where: { id: existing.id }, data: { rating, comment } });
      await writeAudit({ actorId: actor.id, action: "REVIEW_EDITED", entityType: "ShopReview", entityId: existing.id, before: { rating: existing.rating }, after: { rating } }, tx);
      return { ok: true as const, reviewId: existing.id };
    }
    const row = await tx.shopReview.create({ data: { orderId: order.id, merchantId: order.merchantId, customerId: actor.id, rating, comment } });
    await notifyInTx(tx, { userId: order.merchant.ownerId, type: "REVIEW_RECEIVED", title: "تقييم جديد لنشاطك", body: `قيّم عميل الطلب رقم ${order.number} بـ ${rating} من 5.`, data: { orderId: order.id, reviewId: row.id }, dedupeKey: `review-received:${row.id}` });
    await writeAudit({ actorId: actor.id, action: "REVIEW_CREATED", entityType: "ShopReview", entityId: row.id, after: { orderId: order.id, rating } }, tx);
    return { ok: true as const, reviewId: row.id };
  });
}

/** The customer's own reviews for the given sub-orders (to pre-fill the form on the order page). */
export async function getMyReviews(actor: Actor, orderIds: string[]) {
  if (actor.role !== "CUSTOMER") throw new AuthorizationError();
  if (orderIds.length === 0) return [];
  return db.shopReview.findMany({ where: { customerId: actor.id, orderId: { in: orderIds.slice(0, 50) } }, select: { orderId: true, rating: true, comment: true, hiddenAt: true } });
}

/** Average and count of VISIBLE reviews per shop. Shops without reviews are absent from the map. */
export async function getRatingSummaries(merchantIds: string[]): Promise<Map<string, RatingSummary>> {
  const out = new Map<string, RatingSummary>();
  if (merchantIds.length === 0) return out;
  const rows = await db.shopReview.groupBy({ by: ["merchantId"], where: { merchantId: { in: merchantIds }, hiddenAt: null }, _avg: { rating: true }, _count: { _all: true } });
  for (const r of rows) out.set(r.merchantId, { average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count._all });
  return out;
}

/** Visible reviews of a publicly listed shop, newest first, with the rating breakdown (5 stars → 1 star). */
export async function listPublicReviews(merchantId: string, take = 20) {
  const where = { merchantId, hiddenAt: null };
  const [rows, groups] = await Promise.all([
    db.shopReview.findMany({ where, orderBy: { createdAt: "desc" }, take: Math.min(take, 50), select: { id: true, rating: true, comment: true, createdAt: true, customer: { select: { name: true } } } }),
    db.shopReview.groupBy({ by: ["rating"], where, _count: { _all: true } }),
  ]);
  const breakdown = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: groups.find((g) => g.rating === stars)?._count._all ?? 0 }));
  const count = breakdown.reduce((n, b) => n + b.count, 0);
  const average = count ? Math.round((breakdown.reduce((n, b) => n + b.stars * b.count, 0) / count) * 10) / 10 : 0;
  return {
    summary: { average, count, breakdown },
    reviews: rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, author: firstName(r.customer.name) })),
  };
}

/** The merchant's own reviews (visible and hidden), newest first. */
export async function listMerchantReviews(actor: Actor) {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
  const shop = await db.merchant.findUnique({ where: { ownerId: actor.id }, select: { id: true } });
  if (!shop) return null;
  const data = await listPublicReviews(shop.id, 50);
  const hidden = await db.shopReview.count({ where: { merchantId: shop.id, hiddenAt: { not: null } } });
  return { ...data, hidden };
}

/** Admin moderation list: newest first, optionally only hidden ones. */
export async function listReviewsForAdmin(actor: Actor, filter: { hidden?: boolean } = {}) {
  if (!hasPermission(actor, "complaints.manage")) throw new AuthorizationError();
  const rows = await db.shopReview.findMany({
    where: filter.hidden === undefined ? {} : filter.hidden ? { hiddenAt: { not: null } } : { hiddenAt: null },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, rating: true, comment: true, createdAt: true, hiddenAt: true, order: { select: { number: true } }, merchant: { select: { id: true, name: true } }, customer: { select: { name: true } } },
  });
  return rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, hiddenAt: r.hiddenAt, orderNumber: r.order.number, shop: r.merchant, author: r.customer.name }));
}

/** Admin hides (or restores) a review. Audited; the text is kept. */
export async function setReviewHidden(actor: Actor, reviewId: string, hidden: boolean): Promise<void> {
  if (!hasPermission(actor, "complaints.manage")) throw new AuthorizationError();
  await db.$transaction(async (tx) => {
    const row = await tx.shopReview.findUnique({ where: { id: String(reviewId).slice(0, 64) }, select: { id: true, hiddenAt: true } });
    if (!row) throw new NotFoundError();
    if ((row.hiddenAt !== null) === hidden) return; // already in that state
    await tx.shopReview.update({ where: { id: row.id }, data: hidden ? { hiddenAt: new Date(), hiddenById: actor.id } : { hiddenAt: null, hiddenById: null } });
    await writeAudit({ actorId: actor.id, action: hidden ? "REVIEW_HIDDEN" : "REVIEW_RESTORED", entityType: "ShopReview", entityId: row.id }, tx);
  });
}
