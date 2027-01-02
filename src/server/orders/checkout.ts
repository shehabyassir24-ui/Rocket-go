import { isFreeTrialAt } from "@/lib/memberships/rules";
import "server-only";
import { tripFee } from "@/lib/orders/trip-fee";
import { queueAlert } from "@/server/notifications/whatsapp";
import { notifyInTx } from "@/server/notifications/service";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { isOpenAt, validateOpeningHours } from "@/lib/catalog/opening-hours";
import { buildCheckoutQuote, type CartLineInput, type CheckoutError, type CheckoutQuote, type PricedProduct } from "@/lib/orders/checkout";
import { getSetting } from "@/lib/settings";
import { AuthorizationError } from "@/server/errors";
import { buildCommissionSnapshot } from "@/server/commissions/service";
import { resolveZoneFee, ZoneUnavailableError } from "@/server/delivery/zones";
import { resolveOfferDiscounts } from "@/server/offers/service";
import { applyStarMove, getStarBalance, InsufficientStarsError } from "@/server/stars/ledger";
import { isSubscribed } from "@/server/memberships/active";
import { pointsRules, type RewardKind } from "@/server/points/service";
import { getOrderBalanceRequired, isPaused } from "@/server/merchants/availability";

export type PlaceOrderError =
  | CheckoutError
  | "INVALID_REQUEST"
  | "ACCOUNT_NOT_ACTIVE"
  | "ADDRESS_NOT_FOUND"
  | "ZONE_UNAVAILABLE"
  | "TRADING_NOT_CONFIGURED"
  | "POINTS_TOO_LOW"
  | "REWARD_NOT_APPLICABLE"
  | "MERCHANT_UNAVAILABLE"
  | "TOTAL_CHANGED"
  | "CHECKOUT_BUSY";

export type PlaceOrderResult =
  | { ok: true; parentOrderId: string; suborderIds: string[]; quote: CheckoutQuote; replayed: boolean }
  | { ok: false; error: PlaceOrderError; productId?: string; merchantId?: string };

export interface PlaceOrderInput {
  /** Client-generated, 8-64 chars. The same key always returns the same parent order (safe to retry). */
  idempotencyKey: string;
  addressId: string;
  lines: CartLineInput[];
  /** Spend points on this checkout (optional). Applied to the biggest shop of the order. */
  reward?: RewardKind | null;
  /**
   * "السعر اللي تشوفه هو اللي تدفعه": the total the customer saw on the confirm screen. If the server's total comes out
   * HIGHER (a fee or price changed meanwhile), nothing is placed and the customer reviews the new total first. A lower
   * total (an offer started) is fine. Optional for API clients that don't show a total.
   */
  expectedTotalCents?: number | null;
}

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

class Abort extends Error {
  constructor(readonly failure: Extract<PlaceOrderResult, { ok: false }>) {
    super(failure.error);
  }
}

async function existingParent(customerId: string, idempotencyKey: string): Promise<PlaceOrderResult | null> {
  const parent = await db.parentOrder.findUnique({
    where: { customerId_idempotencyKey: { customerId, idempotencyKey } },
    include: { suborders: { select: { id: true } } },
  });
  if (!parent) return null;
  return {
    ok: true,
    replayed: true,
    parentOrderId: parent.id,
    suborderIds: parent.suborders.map((s) => s.id),
    quote: { suborders: [], subtotalCents: parent.subtotalCents, deliveryFeeCents: parent.deliveryFeeCents, totalCents: parent.totalCents },
  };
}

/**
 * Creates one ParentOrder and one suborder per merchant, all in ONE transaction: either everything is stored or nothing is.
 * Every price, fee, merchant tier and commission is read here on the server; nothing financial comes from the client.
 */
export async function placeOrder(actor: Actor, input: PlaceOrderInput): Promise<PlaceOrderResult> {
  if (actor.role !== "CUSTOMER") throw new AuthorizationError();
  if (!KEY_PATTERN.test(input.idempotencyKey) || typeof input.addressId !== "string" || !Array.isArray(input.lines)) {
    return { ok: false, error: "INVALID_REQUEST" };
  }
  try {
    return await placeOrderOnce(actor, input);
  } catch (error) {
    // Pool exhaustion and transaction conflicts are temporary. The caller retries with the
    // SAME key; if the prior attempt committed, existingParent returns that order.
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2024", "P2028", "P2034"].includes(error.code)) {
      console.warn("checkout temporarily busy", error.code);
      return { ok: false, error: "CHECKOUT_BUSY" };
    }
    throw error;
  }
}

async function placeOrderOnce(actor: Actor, input: PlaceOrderInput): Promise<PlaceOrderResult> {
  const replay = await existingParent(actor.id, input.idempotencyKey);
  if (replay) return replay;

  try {
    return await db.$transaction(async (tx): Promise<PlaceOrderResult> => {
      const fail = (error: PlaceOrderError, extra: { productId?: string; merchantId?: string } = {}): never => {
        throw new Abort({ ok: false, error, ...extra });
      };
      const now = new Date();

      const user = await tx.user.findUnique({ where: { id: actor.id } });
      if (!user || user.status !== "ACTIVE" || user.role !== "CUSTOMER") fail("ACCOUNT_NOT_ACTIVE");

      // Trading stays closed until the business sets the merchant response window (docs/PHASE2.md, decision 4).
      if ((await getSetting("orders.merchant_response_minutes", tx)) === null) fail("TRADING_NOT_CONFIGURED");

      const reward = input.reward ?? null;
      if (reward !== null && reward !== "FREE_DELIVERY" && reward !== "DISCOUNT") fail("INVALID_REQUEST");

      const address = await tx.address.findFirst({ where: { id: input.addressId, userId: actor.id } }); // owner-scoped (IDOR)
      if (!address) fail("ADDRESS_NOT_FOUND");
      if (!address!.zoneId) fail("ZONE_UNAVAILABLE");
      let zone: Awaited<ReturnType<typeof resolveZoneFee>>;
      try {
        zone = await resolveZoneFee(address!.zoneId!, now, tx);
      } catch (error) {
        if (error instanceof ZoneUnavailableError) return fail("ZONE_UNAVAILABLE");
        throw error;
      }

      const ids = [...new Set(input.lines.map((l) => (typeof l?.productId === "string" ? l.productId : "")))].filter(Boolean);
      // Lock stock rows in a stable order before reading prices/stock. Merchant edits and simultaneous carts serialize.
      if (ids.length) await tx.$queryRaw`SELECT id FROM "Product" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
      const rows = await tx.product.findMany({
        where: { id: { in: ids } },
        include: { merchant: { include: { owner: true, membership: true } }, category: { include: { parent: true } } },
      });

      // A product is only purchasable if its shop is approved, open, and its category is visible.
      const minMerchant = await getOrderBalanceRequired(tx);
      const merchantOk = new Map<string, boolean>();
      const products = new Map<string, PricedProduct>();
      for (const row of rows) {
        let ok = merchantOk.get(row.merchantId);
        if (ok === undefined) {
          const hours = row.merchant.openingHours === null ? null : validateOpeningHours(row.merchant.openingHours);
          ok =
            row.merchant.status === "APPROVED" &&
            row.merchant.owner.status === "ACTIVE" &&
            isSubscribed(row.merchant.membership, now) && // monthly subscription (or free first month) running
            isOpenAt(hours?.ok ? hours.value : null, now) &&
            !isPaused(row.merchant.pausedUntil, now) && // the shop pressed "busy"
            (isFreeTrialAt(row.merchant.membership, now) || (await getStarBalance(tx, row.merchant.ownerId)) >= minMerchant);
          merchantOk.set(row.merchantId, ok);
        }
        const categoryVisible = row.category.isActive && !row.category.archivedAt && (!row.category.parent || (row.category.parent.isActive && !row.category.parent.archivedAt));
        products.set(row.id, {
          id: row.id,
          merchantId: row.merchantId,
          nameAr: row.nameAr,
          priceCents: row.priceCents,
          isAvailable: row.isAvailable && ok && categoryVisible && row.stockQuantity !== 0,
          isArchived: row.archivedAt !== null,
        });
      }

      // Running offers: the discount is decided here, on the server, from fresh prices inside this transaction.
      const discounts = await resolveOfferDiscounts(tx, rows.map((r) => ({ id: r.id, priceCents: r.priceCents })), now);
      for (const [id, d] of discounts) {
        const priced = products.get(id);
        if (priced) products.set(id, { ...priced, unitDiscountCents: d.unitDiscountCents, offerId: d.offerId });
      }

      // Distinguish "shop cannot trade now" from a merely paused product for a clearer message.
      for (const line of input.lines) {
        const p = products.get(line.productId);
        if (p && merchantOk.get(p.merchantId) === false) fail("MERCHANT_UNAVAILABLE", { productId: p.id, merchantId: p.merchantId });
      }

      const built = buildCheckoutQuote({ lines: input.lines, products, feeForMerchant: () => zone.feeCents });
      if (!built.ok) return fail(built.error, built.productId ? { productId: built.productId } : {});
      const pricing = tripFee(built.quote.suborders, zone.feeCents);
      const quote: CheckoutQuote = {
        subtotalCents: built.quote.subtotalCents,
        deliveryFeeCents: pricing.total,
        totalCents: built.quote.subtotalCents + pricing.total,
        suborders: built.quote.suborders.map(sub => {
          const fee = pricing.forShop(sub.merchantId);
          return { ...sub, deliveryFeeCents: fee, totalCents: sub.subtotalCents + fee };
        }),
      };

      // Points reward: one per checkout, on the shop with the biggest basket. Priced here from settings, never by the client.
      let rewardFor: { merchantId: string; kind: RewardKind; valueCents: number; cost: number } | null = null;
      if (reward) {
        const rules = await pointsRules(tx);
        const target = [...quote.suborders].sort((a, b) => b.subtotalCents - a.subtotalCents)[0]!;
        const cost = reward === "FREE_DELIVERY" ? rules.freeDeliveryCost : rules.discountCost;
        const valueCents = reward === "FREE_DELIVERY" ? target.deliveryFeeCents : Math.min(rules.discountCents, target.subtotalCents);
        if (valueCents <= 0) fail("REWARD_NOT_APPLICABLE");
        if ((await getStarBalance(tx, actor.id)) < cost) fail("POINTS_TOO_LOW");
        rewardFor = { merchantId: target.merchantId, kind: reward, valueCents, cost };
      }
      const rewardCents = rewardFor?.valueCents ?? 0;
      if (typeof input.expectedTotalCents === "number" && quote.totalCents - rewardCents > input.expectedTotalCents) fail("TOTAL_CHANGED");

      // Quote merges duplicate lines; reserve each tracked quantity once, atomically with the order.
      const tracked = new Set<string>();
      for (const item of quote.suborders.flatMap(s => s.items).sort((a,b) => a.productId.localeCompare(b.productId))) {
        const row = rows.find(r => r.id === item.productId)!;
        if (row.stockQuantity === null) continue;
        if (row.stockQuantity < item.quantity) fail("PRODUCT_UNAVAILABLE", { productId: row.id });
        const updated = await tx.product.updateMany({ where: { id: row.id, stockQuantity: { gte: item.quantity } }, data: { stockQuantity: { decrement: item.quantity } } });
        if (updated.count !== 1) fail("PRODUCT_UNAVAILABLE", { productId: row.id });
        tracked.add(row.id);
      }

      const parent = await tx.parentOrder.create({
        data: {
          customerId: actor.id,
          idempotencyKey: input.idempotencyKey,
          subtotalCents: quote.subtotalCents,
          deliveryFeeCents: quote.deliveryFeeCents,
          discountCents: rewardCents,
          totalCents: quote.totalCents - rewardCents,
          addressSnap: { label: address!.label, line: address!.line, landmark: address!.landmark, notes: address!.notes, lat: address!.lat, lng: address!.lng, zoneId: zone.zoneId },
        },
      });

      const suborderIds: string[] = [];
      for (const sub of quote.suborders) {
        const merchant = rows.find((r) => r.merchantId === sub.merchantId)!.merchant;
        const merchantTrialFeeWaived = isFreeTrialAt(merchant.membership, now);
        const commission = await buildCommissionSnapshot(merchant.tier, sub.subtotalCents, now, tx, merchantTrialFeeWaived);
        const rewarded = rewardFor?.merchantId === sub.merchantId ? rewardFor : null;
        const order = await tx.order.create({
          data: {
            parentOrderId: parent.id,
            customerId: actor.id,
            merchantId: sub.merchantId,
            subtotalCents: sub.subtotalCents,
            deliveryFeeCents: sub.deliveryFeeCents,
            discountCents: rewarded?.valueCents ?? 0,
            totalCents: sub.totalCents - (rewarded?.valueCents ?? 0),
            rewardKind: rewarded?.kind ?? null,
            rewardPoints: rewarded?.cost ?? 0,
            merchantTierSnap: commission.merchantTierSnap,
            commissionBp: commission.commissionBp,
            merchantTrialFeeWaived,
            commissionBaseCents: commission.commissionBaseCents,
            commissionCents: commission.commissionCents,
            deliveryRuleSnap: { zoneId: zone.zoneId, feeVersionId: zone.feeVersionId, feeCents: sub.deliveryFeeCents, baseFeeCents: zone.feeCents, additionalShop: sub.merchantId !== pricing.primary },
            addressSnap: { label: address!.label, line: address!.line, landmark: address!.landmark, notes: address!.notes, lat: address!.lat, lng: address!.lng, zoneId: zone.zoneId },
            items: {
              create: sub.items.map((i) => ({
                productId: i.productId,
                nameSnapshot: i.nameSnapshot,
                unitPriceCents: i.unitPriceCents,
                unitDiscountCents: i.unitDiscountCents,
                discountCents: i.discountCents,
                offerId: i.offerId,
                quantity: i.quantity,
                stockReserved: tracked.has(i.productId),
                lineTotalCents: i.lineTotalCents,
              })),
            },
            events: { create: [{ field: "orderStatus", toValue: "AWAITING_PAYMENT", actorId: actor.id, note: "created" }] },
          },
        });
        suborderIds.push(order.id);
        await notifyInTx(tx, {
          userId: merchant.ownerId, type: "ORDER_NEW", title: `طلب جديد رقم ${order.number}`,
          body: "الطلب في انتظار الدفع. افتح التفاصيل لو محتاج تراجع حاجة مع العميل.",
          data: { orderId: order.id, href: `/merchant/orders/${order.id}` }, dedupeKey: `order-new:${order.id}`,
        });
        await queueAlert(tx, merchant, `orders/${order.id}`);
        if (rewarded) {
          await applyStarMove(tx, { userId: actor.id, amount: -rewarded.cost, reason: "POINTS_REDEEMED", orderId: order.id, actorId: actor.id, idempotencyKey: `points-redeemed:${order.id}`, note: rewarded.kind });
        }
      }

      await writeAudit({ actorId: actor.id, action: "ORDER_PLACED", entityType: "ParentOrder", entityId: parent.id, after: { suborders: suborderIds, totalCents: quote.totalCents - rewardCents, reward: rewardFor } }, tx);
      const finalQuote: CheckoutQuote = rewardFor
        ? { ...quote, totalCents: quote.totalCents - rewardCents, suborders: quote.suborders.map((q) => (q.merchantId === rewardFor!.merchantId ? { ...q, totalCents: q.totalCents - rewardCents } : q)) }
        : quote;
      return { ok: true, parentOrderId: parent.id, suborderIds, quote: finalQuote, replayed: false };
    }, { maxWait: 10_000, timeout: 15_000 });
  } catch (error) {
    if (error instanceof Abort) {
      // A concurrent retry with the same key can reach a sold-out row AFTER the first transaction reserved it.
      // The committed parent still wins: retries must return the original order, not a false sold-out error.
      return (await existingParent(actor.id, input.idempotencyKey)) ?? error.failure;
    }
    if (error instanceof InsufficientStarsError) return { ok: false, error: "POINTS_TOO_LOW" }; // points spent elsewhere meanwhile
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const again = await existingParent(actor.id, input.idempotencyKey); // a concurrent retry won the race
      if (again) return again;
    }
    throw error;
  }
}
