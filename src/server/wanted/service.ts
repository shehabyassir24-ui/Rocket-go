import { isFreeTrialAt } from "@/lib/memberships/rules";
import "server-only";
import { queueAlert } from "@/server/notifications/whatsapp";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { isOpenAt, validateOpeningHours } from "@/lib/catalog/opening-hours";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getSetting } from "@/lib/settings";
import { detectImage, MAX_RECEIPT_BYTES } from "@/lib/uploads/image-sniff";
import {
  cleanText,
  DESCRIPTION_MAX,
  hasContactInfo,
  MAX_FEE_CENTS,
  MAX_PREP_MINUTES,
  MAX_PRICE_CENTS,
  MAX_QUANTITY,
  NOTE_MAX,
  rankOffers,
  TITLE_MAX,
  TITLE_MIN,
  WANTED_DAYS,
} from "@/lib/wanted/rules";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { buildCommissionSnapshot } from "@/server/commissions/service";
import { isSubscribed } from "@/server/memberships/active";
import { getOrderBalanceRequired, isPaused } from "@/server/merchants/availability";
import { notifyInTx, type NewNotification } from "@/server/notifications/service";
import { getStarBalance } from "@/server/stars/ledger";
import { getStorage } from "@/server/uploads/storage";

// «مطلوب»: see the WantedRequest model. An accepted offer becomes an ordinary order (same payment, approval, delivery,
// per-order fee and points), so nothing downstream needs to know it started as a request.

export type WantedError =
  | "INVALID_REQUEST"
  | "CONTACT_INFO"
  | "RATE_LIMITED"
  | "NOT_OPEN"
  | "EXPIRED"
  | "OWN_SHOP_NOT_READY"
  | "OFFER_NOT_AVAILABLE"
  | "MERCHANT_UNAVAILABLE"
  | "ADDRESS_NOT_FOUND"
  | "TRADING_NOT_CONFIGURED"
  | "INVALID_FILE"
  | "FILE_TOO_LARGE";
export type WantedResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: WantedError; field?: string };

const MAX_NOTIFY_SHOPS = 300;

function needCustomer(actor: Actor) {
  if (actor.role !== "CUSTOMER") throw new AuthorizationError();
}
function needMerchant(actor: Actor) {
  if (actor.role !== "MERCHANT") throw new AuthorizationError();
}
const isLive = (r: { status: string; expiresAt: Date }, now: Date) => r.status === "OPEN" && r.expiresAt > now;
const liveWhere = (now: Date) => ({ status: "OPEN" as const, expiresAt: { gt: now } });

async function ownShop(actor: Actor) {
  needMerchant(actor);
  return db.merchant.findUnique({ where: { ownerId: actor.id }, include: { membership: true } });
}

// ───────────── customer ─────────────

// A message from a shop page is never broadcast, even if the shop id is invalid.
export async function createDirectRequest(actor: Actor, merchantId: string, body: string, key: string, now = new Date()): Promise<WantedResult<{ id: string }>> {
  needCustomer(actor);
  const text = cleanText(body, DESCRIPTION_MAX);
  if (!merchantId || merchantId.length > 64 || !/^[a-zA-Z0-9-]{16,64}$/.test(key) || text.length < TITLE_MIN || text.length > DESCRIPTION_MAX)
    return { ok: false, error: "INVALID_REQUEST" };
  if (hasContactInfo(text)) return { ok: false, error: "CONTACT_INFO" };
  const directKey = JSON.stringify([actor.id, merchantId, key]);
  const find = () => db.wantedRequest.findUnique({ where: { directKey }, select: { id: true } });
  const existing = await find();
  if (existing) return { ok: true, id: existing.id };
  if (!(await consumeRateLimit(`wanted:direct:${actor.id}`, 20, 3600))) return { ok: false, error: "RATE_LIMITED" };
  try {
    return await db.$transaction(async (tx): Promise<WantedResult<{ id: string }>> => {
      const shop = await tx.merchant.findUnique({ where: { id: merchantId }, include: { owner: { select: { status: true } }, membership: true } });
      const hours = shop?.openingHours ? validateOpeningHours(shop.openingHours) : null;
      if (!shop || shop.status !== "APPROVED" || shop.owner.status !== "ACTIVE" || !isSubscribed(shop.membership, now)
        || isPaused(shop.pausedUntil, now) || !isOpenAt(hours?.ok ? hours.value : null, now)
        || (!isFreeTrialAt(shop.membership, now) && (await getStarBalance(tx, shop.ownerId)) < (await getOrderBalanceRequired(tx))))
        return { ok: false, error: "MERCHANT_UNAVAILABLE" };
      const request = await tx.wantedRequest.create({
        data: {
          customerId: actor.id, targetMerchantId: shop.id, directKey, businessType: shop.businessType, quantity: 1,
          title: text.length > TITLE_MAX ? text.slice(0, TITLE_MAX - 1) + "…" : text,
          description: text.length > TITLE_MAX ? text : null, expiresAt: new Date(now.getTime() + WANTED_DAYS * 86400000),
          messages: { create: { senderId: actor.id, body: text } },
        },
      });
      await notifyInTx(tx, {
        userId: shop.ownerId, type: "DIRECT_REQUEST", title: `طلب خاص لمحلك رقم ${request.number}`,
        body: "راجع التفاصيل وردّ على العميل بالسعر والتوصيل.", data: { href: `/merchant/wanted/${request.id}` },
        dedupeKey: `direct:${request.id}`,
      });
      await queueAlert(tx, shop, `wanted/${request.id}`);
      return { ok: true, id: request.id };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const replay = await find();
      if (replay) return { ok: true, id: replay.id };
    }
    throw err;
  }
}

export interface NewWantedInput { title: unknown; description?: unknown; quantity?: unknown; businessType?: unknown; addressId?: unknown }

export async function createWantedRequest(actor: Actor, input: NewWantedInput, now = new Date()): Promise<WantedResult<{ id: string }>> {
  needCustomer(actor);
  const title = cleanText(input.title, TITLE_MAX);
  const description = cleanText(input.description, DESCRIPTION_MAX);
  const quantity = input.quantity === undefined || input.quantity === "" ? 1 : Number(input.quantity);
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) return { ok: false, error: "INVALID_REQUEST", field: "title" };
  if (description.length > DESCRIPTION_MAX) return { ok: false, error: "INVALID_REQUEST", field: "description" };
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return { ok: false, error: "INVALID_REQUEST", field: "quantity" };
  if (hasContactInfo(title) || hasContactInfo(description)) return { ok: false, error: "CONTACT_INFO" };

  let businessType: string | null = null;
  if (typeof input.businessType === "string" && input.businessType) {
    const type = await db.businessType.findUnique({ where: { code: input.businessType } });
    if (!type?.isActive) return { ok: false, error: "INVALID_REQUEST", field: "businessType" };
    businessType = type.code;
  }
  let areaLabel: string | null = null;
  if (typeof input.addressId === "string" && input.addressId) {
    const address = await db.address.findFirst({ where: { id: input.addressId, userId: actor.id } }); // owner-scoped
    if (!address) return { ok: false, error: "ADDRESS_NOT_FOUND" };
    if (address.zoneId) areaLabel = (await db.deliveryZone.findUnique({ where: { id: address.zoneId }, select: { name: true } }))?.name ?? null;
  }
  if (!(await consumeRateLimit(`wanted:new:${actor.id}`, 10, 24 * 3600))) return { ok: false, error: "RATE_LIMITED" };

  return db.$transaction(async (tx) => {
    const request = await tx.wantedRequest.create({
      data: { customerId: actor.id, title, description: description || null, quantity, businessType, areaLabel, expiresAt: new Date(now.getTime() + WANTED_DAYS * 86_400_000) },
    });
    // Tell the shops that could have it (its kind, or every approved shop when the customer chose "any").
    const shops = await tx.merchant.findMany({
      where: { status: "APPROVED", owner: { status: "ACTIVE" }, ...(businessType ? { businessType } : {}) },
      select: { ownerId: true },
      orderBy: { createdAt: "desc" },
      take: MAX_NOTIFY_SHOPS,
    });
    await notifyInTx(
      tx,
      ...shops.map((s): NewNotification => ({
        userId: s.ownerId,
        type: "WANTED_NEW",
        title: "عميل بيدوّر على حاجة",
        body: `«${title}»${quantity > 1 ? ` (${quantity} قطع)` : ""}. لو عندك قدّم عرضك.`,
        data: { href: `/merchant/wanted/${request.id}` },
        dedupeKey: `wanted-new:${request.id}:${s.ownerId}`,
      })),
    );
    await writeAudit({ actorId: actor.id, action: "WANTED_CREATED", entityType: "WantedRequest", entityId: request.id, after: { title, quantity, businessType, notified: shops.length } }, tx);
    return { ok: true as const, id: request.id };
  });
}

/** The customer adds (or replaces) the photo of THEIR open request. The type is decided from the bytes. */
export async function setWantedImage(actor: Actor, requestId: string, bytes: Uint8Array, now = new Date()): Promise<WantedResult> {
  needCustomer(actor);
  const request = await db.wantedRequest.findFirst({ where: { id: requestId, customerId: actor.id } });
  if (!request) throw new NotFoundError();
  if (!isLive(request, now)) return { ok: false, error: "NOT_OPEN" };
  if (bytes.length > MAX_RECEIPT_BYTES) return { ok: false, error: "FILE_TOO_LARGE" };
  const kind = detectImage(bytes);
  if (!kind) return { ok: false, error: "INVALID_FILE" };
  const key = `wanted-images/${request.id}/${randomUUID()}.${kind.ext}`;
  await getStorage().put(key, bytes);
  await db.wantedRequest.update({ where: { id: request.id }, data: { imageKey: key } });
  return { ok: true };
}

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

/**
 * The photo is public while the request is on the Wanted list (that is the point of it). Afterwards only the customer
 * and the shops that offered on it can still see it.
 */
export async function readWantedImage(actor: Actor | null, requestId: string, ifNoneMatch?: string | null, now = new Date()) {
  const r = await db.wantedRequest.findUnique({ where: { id: requestId }, select: { targetMerchant: { select: { ownerId: true } }, imageKey: true, status: true, expiresAt: true, customerId: true, closedByAdminId: true } });
  if (!r?.imageKey || r.closedByAdminId) return null;
  if (r.targetMerchant) {
    if (!(actor?.role === "CUSTOMER" && actor.id === r.customerId) && !(actor?.role === "MERCHANT" && actor.id === r.targetMerchant.ownerId)) return null;
  } else if (!isLive(r, now)) {
    const mine = actor?.role === "CUSTOMER" && actor.id === r.customerId;
    const offered = actor?.role === "MERCHANT" && (await db.wantedOffer.count({ where: { requestId, merchant: { ownerId: actor.id } } })) > 0;
    if (!mine && !offered) return null;
  }
  const contentType = TYPES[r.imageKey.split(".").pop() ?? ""];
  if (!contentType) return null;
  const etag = `"${r.imageKey.split("/").pop()}"`;
  if (ifNoneMatch === etag) return { etag, bytes: null, contentType };
  const bytes = await getStorage().get(r.imageKey);
  return bytes ? { etag, bytes, contentType } : null;
}

export async function listMyWanted(actor: Actor) {
  needCustomer(actor);
  const rows = await db.wantedRequest.findMany({
    where: { customerId: actor.id, closedByAdminId: null },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { targetMerchant: { select: { name: true } }, offers: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, select: { priceCents: true, deliveryFeeCents: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    targetName: r.targetMerchant?.name ?? null,
    number: r.number,
    title: r.title,
    quantity: r.quantity,
    hasImage: r.imageKey !== null,
    status: r.status,
    expired: r.status === "OPEN" && r.expiresAt <= new Date(),
    createdAt: r.createdAt,
    parentOrderId: r.parentOrderId,
    offerCount: r.offers.length,
    bestTotalCents: r.offers.length ? Math.min(...r.offers.map((o) => o.priceCents + o.deliveryFeeCents)) : null,
  }));
}

export async function getMyWanted(actor: Actor, requestId: string, now = new Date()) {
  needCustomer(actor);
  const r = await db.wantedRequest.findFirst({
    where: { id: requestId, customerId: actor.id, closedByAdminId: null },
    include: { targetMerchant: { select: { name: true } }, offers: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, include: { merchant: { select: { id: true, name: true, imageKey: true, address: true } } } } },
  });
  if (!r) throw new NotFoundError();
  const ratings = await db.shopReview.groupBy({ by: ["merchantId"], where: { merchantId: { in: r.offers.map((o) => o.merchantId) }, hiddenAt: null }, _avg: { rating: true }, _count: true });
  const rating = new Map(ratings.map((x) => [x.merchantId, { average: Math.round((x._avg.rating ?? 0) * 10) / 10, count: x._count }]));
  let orderCancelled = false;
  if (r.parentOrderId) orderCancelled = (await db.order.count({ where: { parentOrderId: r.parentOrderId, orderStatus: { notIn: ["CANCELLED", "REJECTED"] } } })) === 0;
  return {
    id: r.id,
    targetName: r.targetMerchant?.name ?? null,
    number: r.number,
    title: r.title,
    description: r.description,
    quantity: r.quantity,
    businessType: r.businessType,
    areaLabel: r.areaLabel,
    hasImage: r.imageKey !== null,
    status: r.status,
    expired: r.status === "OPEN" && r.expiresAt <= now,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
    parentOrderId: r.parentOrderId,
    orderCancelled,
    offers: rankOffers(
      r.offers.map((o) => ({
        id: o.id,
        status: o.status,
        merchantId: o.merchant.id,
        merchantName: o.merchant.name,
        merchantArea: o.merchant.address,
        hasImage: o.merchant.imageKey !== null,
        rating: rating.get(o.merchantId) ?? null,
        priceCents: o.priceCents,
        deliveryFeeCents: o.deliveryFeeCents,
        prepMinutes: o.prepMinutes,
        note: o.note,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      })),
    ),
  };
}

/** The customer closes THEIR request: it leaves the Wanted list and pending offers are declined. */
export async function closeWanted(actor: Actor, requestId: string): Promise<WantedResult> {
  needCustomer(actor);
  return db.$transaction(async (tx) => {
    const r = await tx.wantedRequest.findFirst({ where: { id: requestId, customerId: actor.id } });
    if (!r) throw new NotFoundError();
    if (r.status !== "OPEN") return { ok: false, error: "NOT_OPEN" } as const;
    await tx.wantedRequest.update({ where: { id: r.id }, data: { status: "CLOSED" } });
    await declinePending(tx, r.id, r.title, null);
    await writeAudit({ actorId: actor.id, action: "WANTED_CLOSED", entityType: "WantedRequest", entityId: r.id }, tx);
    return { ok: true } as const;
  });
}

/**
 * Back on the Wanted list for another WANTED_DAYS: after it expired, after the customer closed it, or when the order
 * its accepted offer became was cancelled or rejected (the customer can then pick another shop).
 */
export async function reopenWanted(actor: Actor, requestId: string, now = new Date()): Promise<WantedResult> {
  needCustomer(actor);
  return db.$transaction(async (tx) => {
    const r = await tx.wantedRequest.findFirst({ where: { id: requestId, customerId: actor.id, targetMerchantId: null, closedByAdminId: null } });
    if (!r) throw new NotFoundError();
    const expired = r.status === "OPEN" && r.expiresAt <= now;
    let allowed = expired || r.status === "CLOSED";
    if (r.status === "FULFILLED" && r.parentOrderId) {
      allowed = (await tx.order.count({ where: { parentOrderId: r.parentOrderId, orderStatus: { notIn: ["CANCELLED", "REJECTED"] } } })) === 0;
    }
    if (!allowed) return { ok: false, error: "INVALID_REQUEST" } as const;
    if (r.acceptedOfferId) await tx.wantedOffer.updateMany({ where: { id: r.acceptedOfferId }, data: { status: "DECLINED" } });
    await tx.wantedRequest.update({ where: { id: r.id }, data: { status: "OPEN", acceptedOfferId: null, parentOrderId: null, expiresAt: new Date(now.getTime() + WANTED_DAYS * 86_400_000) } });
    await writeAudit({ actorId: actor.id, action: "WANTED_REOPENED", entityType: "WantedRequest", entityId: r.id, before: { status: r.status, parentOrderId: r.parentOrderId } }, tx);
    return { ok: true } as const;
  });
}

async function declinePending(tx: Prisma.TransactionClient, requestId: string, title: string, exceptOfferId: string | null) {
  const pending = await tx.wantedOffer.findMany({ where: { requestId, status: "PENDING", ...(exceptOfferId ? { id: { not: exceptOfferId } } : {}) }, include: { merchant: { select: { ownerId: true } } } });
  if (pending.length === 0) return;
  await tx.wantedOffer.updateMany({ where: { id: { in: pending.map((o) => o.id) } }, data: { status: "DECLINED" } });
  await notifyInTx(
    tx,
    ...pending.map((o): NewNotification => ({
      userId: o.merchant.ownerId,
      type: "WANTED_DECLINED",
      title: "العميل اختار عرض تاني",
      body: `طلب «${title}» اتقفل. شكراً إنك قدمت عرض، وفيه طلبات تانية مستنية في قائمة المطلوب.`,
      data: { href: "/merchant/wanted" },
      dedupeKey: `wanted-declined:${o.id}:${o.updatedAt.getTime()}`,
    })),
  );
}

export type AcceptResult = WantedResult<{ parentOrderId: string; replayed: boolean }>;

/**
 * The customer picks an offer: ONE transaction creates the order (as checkout does: parent + one sub-order) at the
 * offer's price and delivery cost, closes the request and declines the other offers. Safe to retry: the same offer
 * always returns the same order.
 */
export async function acceptWantedOffer(actor: Actor, input: { offerId: string; addressId: string; version?: string }, now = new Date()): Promise<AcceptResult> {
  needCustomer(actor);
  if (typeof input.offerId !== "string" || typeof input.addressId !== "string") return { ok: false, error: "INVALID_REQUEST" };
  const idempotencyKey = `wanted-${input.offerId}`.slice(0, 64);
  const existing = await db.parentOrder.findUnique({ where: { customerId_idempotencyKey: { customerId: actor.id, idempotencyKey } } });
  if (existing) return { ok: true, parentOrderId: existing.id, replayed: true };

  class Abort extends Error {
    constructor(readonly error: WantedError) {
      super(error);
    }
  }
  try {
    return await db.$transaction(async (tx): Promise<AcceptResult> => {
      const offer = await tx.wantedOffer.findFirst({
        where: { id: input.offerId, request: { customerId: actor.id } }, // owner-scoped
        include: { request: true, merchant: { include: { owner: true, membership: true } } },
      });
      if (!offer) throw new NotFoundError();
      const r = offer.request;
      if (r.targetMerchantId && r.targetMerchantId !== offer.merchantId) throw new NotFoundError();
      if ((r.targetMerchantId || input.version) && offer.updatedAt.toISOString() !== input.version) throw new Abort("OFFER_NOT_AVAILABLE");
      if (r.status !== "OPEN" || r.closedByAdminId) throw new Abort("NOT_OPEN");
      if (r.expiresAt <= now) throw new Abort("EXPIRED");
      if (offer.status !== "PENDING") throw new Abort("OFFER_NOT_AVAILABLE");
      if ((await getSetting("orders.merchant_response_minutes", tx)) === null) throw new Abort("TRADING_NOT_CONFIGURED");

      const m = offer.merchant;
      const hours = m.openingHours === null ? null : validateOpeningHours(m.openingHours);
      const canTrade =
        m.status === "APPROVED" &&
        m.owner.status === "ACTIVE" &&
        isSubscribed(m.membership, now) &&
        isOpenAt(hours?.ok ? hours.value : null, now) &&
        !isPaused(m.pausedUntil, now) &&
        (isFreeTrialAt(m.membership, now) || (await getStarBalance(tx, m.ownerId)) >= (await getOrderBalanceRequired(tx)));
      if (!canTrade) throw new Abort("MERCHANT_UNAVAILABLE");

      const address = await tx.address.findFirst({ where: { id: input.addressId, userId: actor.id } }); // owner-scoped (IDOR)
      if (!address) throw new Abort("ADDRESS_NOT_FOUND");
      const addressSnap = { label: address.label, line: address.line, landmark: address.landmark, notes: address.notes, lat: address.lat, lng: address.lng, zoneId: address.zoneId };

      const subtotal = offer.priceCents;
      const fee = offer.deliveryFeeCents;
      const parent = await tx.parentOrder.create({ data: { customerId: actor.id, idempotencyKey, subtotalCents: subtotal, deliveryFeeCents: fee, totalCents: subtotal + fee, addressSnap } });
      const merchantTrialFeeWaived = isFreeTrialAt(m.membership, now);
      const commission = await buildCommissionSnapshot(m.tier, subtotal, now, tx, merchantTrialFeeWaived);
      const order = await tx.order.create({
        data: {
          parentOrderId: parent.id,
          customerId: actor.id,
          merchantId: m.id,
          subtotalCents: subtotal,
          deliveryFeeCents: fee,
          totalCents: subtotal + fee,
          merchantTierSnap: commission.merchantTierSnap,
          commissionBp: commission.commissionBp,
          merchantTrialFeeWaived,
          commissionBaseCents: commission.commissionBaseCents,
          commissionCents: commission.commissionCents,
          deliveryRuleSnap: { source: "wanted", wantedRequestId: r.id, wantedOfferId: offer.id, feeCents: fee, prepMinutes: offer.prepMinutes },
          addressSnap,
          items: { create: [{ productId: null, nameSnapshot: r.targetMerchantId && r.description ? r.description : r.quantity > 1 ? `${r.title} × ${r.quantity}` : r.title, unitPriceCents: subtotal, quantity: 1, lineTotalCents: subtotal }] },
          events: { create: [{ field: "orderStatus", toValue: "AWAITING_PAYMENT", actorId: actor.id, note: `created from wanted #${r.number}` }] },
        },
      });
      const claimed = await tx.wantedRequest.updateMany({ where: { id: r.id, status: "OPEN" }, data: { status: "FULFILLED", acceptedOfferId: offer.id, parentOrderId: parent.id } });
      if (claimed.count !== 1) throw new Abort("NOT_OPEN"); // another accept won the race
      const accepted = await tx.wantedOffer.updateMany({ where: { id: offer.id, status: "PENDING", updatedAt: offer.updatedAt }, data: { status: "ACCEPTED" } });
      if (!accepted.count) throw new Abort("OFFER_NOT_AVAILABLE");
      await declinePending(tx, r.id, r.title, offer.id);
      await queueAlert(tx, m, `orders/${order.id}`);
      await notifyInTx(tx, {
        userId: m.ownerId,
        type: "WANTED_ACCEPTED",
        title: "العميل اختار عرضك",
        body: `طلب «${r.title}» بقى طلب رقم ${order.number}. أول ما العميل يدفع هيوصلك تأكده.`,
        data: { orderId: order.id, href: `/merchant/orders/${order.id}` },
        dedupeKey: `wanted-accepted:${offer.id}`,
      });
      await writeAudit({ actorId: actor.id, action: "WANTED_ACCEPTED", entityType: "WantedRequest", entityId: r.id, after: { offerId: offer.id, merchantId: m.id, parentOrderId: parent.id, totalCents: subtotal + fee } }, tx);
      return { ok: true, parentOrderId: parent.id, replayed: false };
    });
  } catch (error) {
    if (error instanceof Abort) return { ok: false, error: error.error };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await db.parentOrder.findUnique({ where: { customerId_idempotencyKey: { customerId: actor.id, idempotencyKey } } });
      if (again) return { ok: true, parentOrderId: again.id, replayed: true };
      return { ok: false, error: "NOT_OPEN" };
    }
    throw error;
  }
}

// ───────────── shops ─────────────

export type BoardFilter = "direct" | "all" | "mine" | "unanswered" | "offered";

/** The Wanted board: live requests (no customer identity), with how many offers each has and this shop's own offer. */
export async function listWantedBoard(actor: Actor, filter: BoardFilter = "all", now = new Date()) {
  const shop = await ownShop(actor);
  if (!shop) throw new NotFoundError();
  const where: Prisma.WantedRequestWhereInput =
    filter === "offered"
      ? { offers: { some: { merchantId: shop.id } } }
      : {
          ...liveWhere(now),
          ...(filter === "mine" ? { OR: [{ businessType: null }, { businessType: shop.businessType }] } : {}),
          ...(filter === "unanswered" ? { offers: { none: { status: { in: ["PENDING", "ACCEPTED"] } } }, createdAt: { lte: new Date(now.getTime() - 24 * 3_600_000) } } : {}),
        };
  const rows = await db.wantedRequest.findMany({
    where: { ...where, closedByAdminId: null, AND: filter === "direct" ? { targetMerchantId: shop.id } : { OR: [{ targetMerchantId: null }, { targetMerchantId: shop.id }] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { offers: { select: { merchantId: true, status: true, priceCents: true, deliveryFeeCents: true, prepMinutes: true } } },
  });
  return {
    shop: { id: shop.id, businessType: shop.businessType, ready: shop.status === "APPROVED" && isSubscribed(shop.membership, now) },
    items: rows.map((r) => {
      const live = r.offers.filter((o) => o.status === "PENDING" || o.status === "ACCEPTED");
      const mine = r.offers.find((o) => o.merchantId === shop.id) ?? null;
      return {
        id: r.id,
        number: r.number,
        title: r.title,
        description: r.description,
        quantity: r.quantity,
        businessType: r.businessType,
        areaLabel: r.areaLabel,
        hasImage: r.imageKey !== null,
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
        live: isLive(r, now),
        status: r.status,
        offerCount: live.length,
        direct: Boolean(r.targetMerchantId),
        matchesShop: r.businessType === null || r.businessType === shop.businessType,
        myOffer: mine,
      };
    }),
  };
}

export async function getWantedForShop(actor: Actor, requestId: string, now = new Date()) {
  const shop = await ownShop(actor);
  if (!shop) throw new NotFoundError();
  const r = await db.wantedRequest.findFirst({
    where: { id: requestId, closedByAdminId: null, AND: { OR: [{ targetMerchantId: null }, { targetMerchantId: shop.id }] }, OR: [liveWhere(now), { targetMerchantId: shop.id }, { offers: { some: { merchantId: shop.id } } }] },
    include: { offers: { select: { merchantId: true, status: true, priceCents: true, deliveryFeeCents: true, prepMinutes: true, note: true, updatedAt: true } } },
  });
  if (!r) throw new NotFoundError();
  return {
    id: r.id,
    number: r.number,
    title: r.title,
    description: r.description,
    quantity: r.quantity,
    businessType: r.businessType,
    areaLabel: r.areaLabel,
    hasImage: r.imageKey !== null,
    createdAt: r.createdAt,
    expiresAt: r.expiresAt,
    live: isLive(r, now),
    status: r.status,
    offerCount: r.offers.filter((o) => o.status === "PENDING" || o.status === "ACCEPTED").length, // never other shops' prices
    myOffer: r.offers.find((o) => o.merchantId === shop.id) ?? null,
    direct: Boolean(r.targetMerchantId),
    orderId: r.parentOrderId ? (await db.order.findFirst({
      where: { parentOrderId: r.parentOrderId, merchantId: shop.id }, select: { id: true },
    }))?.id : undefined,
    shopReady: shop.status === "APPROVED" && isSubscribed(shop.membership, now),
    defaultPrepMinutes: shop.prepMinutes,
  };
}

export interface OfferInput { priceEgp: unknown; deliveryFeeEgp: unknown; prepMinutes: unknown; note?: unknown }

const toCents = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(",", ".").trim());
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};

/** A shop offers on (or updates its offer on) a live request. The customer is told about every new or changed offer. */
export async function submitWantedOffer(actor: Actor, requestId: string, input: OfferInput, now = new Date()): Promise<WantedResult<{ offerId: string; updated: boolean }>> {
  const shop = await ownShop(actor);
  if (!shop) throw new NotFoundError();
  if (shop.status !== "APPROVED" || !isSubscribed(shop.membership, now)) return { ok: false, error: "OWN_SHOP_NOT_READY" };
  const price = toCents(input.priceEgp);
  const fee = input.deliveryFeeEgp === "" || input.deliveryFeeEgp === undefined ? 0 : toCents(input.deliveryFeeEgp);
  const prep = Number(input.prepMinutes);
  const note = cleanText(input.note, NOTE_MAX);
  if (!Number.isInteger(price) || price <= 0 || price > MAX_PRICE_CENTS) return { ok: false, error: "INVALID_REQUEST", field: "priceEgp" };
  if (!Number.isInteger(fee) || fee < 0 || fee > MAX_FEE_CENTS) return { ok: false, error: "INVALID_REQUEST", field: "deliveryFeeEgp" };
  if (!Number.isInteger(prep) || prep < 5 || prep > MAX_PREP_MINUTES) return { ok: false, error: "INVALID_REQUEST", field: "prepMinutes" };
  if (note.length > NOTE_MAX) return { ok: false, error: "INVALID_REQUEST", field: "note" };
  if (hasContactInfo(note)) return { ok: false, error: "CONTACT_INFO" };
  if (!(await consumeRateLimit(`wanted:offer:${actor.id}`, 60, 3600))) return { ok: false, error: "RATE_LIMITED" };

  return db.$transaction(async (tx) => {
    const r = await tx.wantedRequest.findFirst({ where: { id: requestId, closedByAdminId: null, OR: [{ targetMerchantId: null }, { targetMerchantId: shop.id }] } });
    if (!r) throw new NotFoundError();
    if (r.customerId === actor.id) throw new AuthorizationError();
    if (r.status !== "OPEN") return { ok: false, error: "NOT_OPEN" } as const;
    if (r.expiresAt <= now) return { ok: false, error: "EXPIRED" } as const;
    const active = await tx.wantedRequest.updateMany({ where: { id: r.id, status: "OPEN" }, data: { status: "OPEN" } });
    if (!active.count) return { ok: false, error: "NOT_OPEN" } as const;
    const before = await tx.wantedOffer.findUnique({ where: { requestId_merchantId: { requestId: r.id, merchantId: shop.id } } });
    const data = { priceCents: price, deliveryFeeCents: fee, prepMinutes: prep, note: note || null, status: "PENDING" as const };
    const offer = before ? await tx.wantedOffer.update({ where: { id: before.id }, data }) : await tx.wantedOffer.create({ data: { requestId: r.id, merchantId: shop.id, ...data } });
    const late = now.getTime() - r.createdAt.getTime() >= 24 * 3_600_000;
    await notifyInTx(tx, {
      userId: r.customerId,
      type: "WANTED_OFFER",
      title: before ? `${shop.name} عدّل عرضه` : late ? `أخيراً! ${shop.name} لقى طلبك` : `عرض جديد من ${shop.name}`,
      body: `على «${r.title}»: ${(price / 100).toLocaleString("ar-EG")} جنيه + توصيل ${(fee / 100).toLocaleString("ar-EG")} جنيه. راجع التفاصيل وأكّد طلبك.`,
      data: { href: `/account/wanted/${r.id}` },
      dedupeKey: `wanted-offer:${offer.id}:${offer.updatedAt.getTime()}`,
    });
    await writeAudit({ actorId: actor.id, action: before ? "WANTED_OFFER_UPDATED" : "WANTED_OFFER_CREATED", entityType: "WantedOffer", entityId: offer.id, before: before ? { priceCents: before.priceCents, deliveryFeeCents: before.deliveryFeeCents, prepMinutes: before.prepMinutes, status: before.status } : undefined, after: { requestId: r.id, priceCents: price, deliveryFeeCents: fee, prepMinutes: prep } }, tx);
    return { ok: true as const, offerId: offer.id, updated: before !== null };
  });
}

export async function withdrawWantedOffer(actor: Actor, requestId: string): Promise<WantedResult> {
  const shop = await ownShop(actor);
  if (!shop) throw new NotFoundError();
  const changed = await db.wantedOffer.updateMany({ where: { requestId, merchantId: shop.id, status: "PENDING" }, data: { status: "WITHDRAWN" } });
  if (changed.count === 0) return { ok: false, error: "OFFER_NOT_AVAILABLE" };
  await writeAudit({ actorId: actor.id, action: "WANTED_OFFER_WITHDRAWN", entityType: "WantedRequest", entityId: requestId, after: { merchantId: shop.id } });
  return { ok: true };
}

/** Live requests a shop could still answer (its kind or "any") that it has not offered on: for the dashboard tile. */
export async function countWantedForShop(merchantId: string, businessType: string, now = new Date()): Promise<{ open: number; unanswered: number }> {
  const base: Prisma.WantedRequestWhereInput = { ...liveWhere(now), closedByAdminId: null, OR: [{ targetMerchantId: merchantId }, { targetMerchantId: null, OR: [{ businessType: null }, { businessType }] }], offers: { none: { merchantId } } };
  const [open, unanswered] = await Promise.all([
    db.wantedRequest.count({ where: base }),
    db.wantedRequest.count({ where: { ...base, AND: [{ offers: { none: { status: { in: ["PENDING", "ACCEPTED"] } } } }], createdAt: { lte: new Date(now.getTime() - 24 * 3_600_000) } } }),
  ]);
  return { open, unanswered };
}

/**
 * A shop that has just been approved hears about the requests nobody could supply yet that match its kind: the reason
 * the Wanted list exists. Called from every approval path, inside its transaction.
 */
export async function tellNewShopAboutWanted(tx: Prisma.TransactionClient, merchantId: string, ownerId: string, businessType: string, now = new Date()): Promise<void> {
  const count = await tx.wantedRequest.count({
    where: { ...liveWhere(now), targetMerchantId: null, closedByAdminId: null, OR: [{ businessType: null }, { businessType }], offers: { none: { status: { in: ["PENDING", "ACCEPTED"] } } } },
  });
  if (count === 0) return;
  await notifyInTx(tx, {
    userId: ownerId,
    type: "WANTED_WAITING",
    title: `${count} عميل مستنيين حد يوفرلهم طلبهم`,
    body: "فيه طلبات في قائمة المطلوب محدش لقاها لسه. لو عندك أي حاجة منها قدّم عرض وابدأ بيع من أول يوم.",
    data: { href: "/merchant/wanted?show=unanswered" },
    dedupeKey: `wanted-waiting:${merchantId}`,
  });
}

// ───────────── public & admin ─────────────

/** The public Wanted list: what customers are looking for (title, photo, area, age; never who). */
export async function listPublicWanted(opts: { businessType?: string; unansweredOnly?: boolean } = {}, now = new Date()) {
  const rows = await db.wantedRequest.findMany({
    where: {
      ...liveWhere(now), targetMerchantId: null,
      closedByAdminId: null,
      ...(opts.businessType ? { businessType: opts.businessType } : {}),
      ...(opts.unansweredOnly ? { offers: { none: { status: { in: ["PENDING", "ACCEPTED"] } } } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { id: true, title: true, description: true, quantity: true, businessType: true, areaLabel: true, imageKey: true, createdAt: true, offers: { where: { status: { in: ["PENDING", "ACCEPTED"] } }, select: { id: true } } },
  });
  return rows.map(({ imageKey, offers, ...r }) => ({ ...r, hasImage: imageKey !== null, offerCount: offers.length }));
}

export async function listWantedForAdmin(actor: Actor) {
  if (actor.role !== "ADMIN" || !hasPermission(actor, "complaints.manage")) throw new AuthorizationError();
  return db.wantedRequest.findMany({
    orderBy: { createdAt: "desc" },
    where: { targetMerchantId: null },
    take: 200,
    select: { id: true, number: true, title: true, description: true, status: true, closedByAdminId: true, imageKey: true, createdAt: true, expiresAt: true, customer: { select: { name: true } }, _count: { select: { offers: true } } },
  });
}

/** An administrator hides a request (abuse, forbidden item). It leaves every list; pending offers are declined. */
export async function hideWantedByAdmin(actor: Actor, requestId: string): Promise<WantedResult> {
  if (actor.role !== "ADMIN" || !hasPermission(actor, "complaints.manage")) throw new AuthorizationError();
  return db.$transaction(async (tx) => {
    const r = await tx.wantedRequest.findFirst({ where: { id: requestId, targetMerchantId: null } });
    if (!r) throw new NotFoundError();
    if (r.status === "FULFILLED") return { ok: false, error: "NOT_OPEN" } as const;
    await tx.wantedRequest.update({ where: { id: r.id }, data: { status: "CLOSED", closedByAdminId: actor.id } });
    await declinePending(tx, r.id, r.title, null);
    await writeAudit({ actorId: actor.id, action: "WANTED_HIDDEN", entityType: "WantedRequest", entityId: r.id, before: { status: r.status } }, tx);
    return { ok: true } as const;
  });
}
