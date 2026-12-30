/**
 * One driver per multi-shop order, order chat, and live tracking (real PostgreSQL):  DATABASE_URL=... npm run test:integration
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";

// The 4-digit handoff code the customer reads to the driver (generated at pick-up).
const codeOf = async (orderId: string) => (await db.deliveryRecord.findUnique({ where: { orderId } }))?.handoffCode ?? "0000";
import type { Actor } from "@/lib/auth/permissions";
import { invalidateSettingsCache } from "@/lib/settings";
import { NotFoundError } from "@/server/errors";
import { getThread, sendMessage, unreadCounts } from "@/server/chat/service";
import { placeOrder } from "@/server/orders/checkout";
import { deliver, pickUp } from "@/server/orders/delivery";
import { claimOrder, listBoard, releaseOrder } from "@/server/orders/driver-board";
import { advanceOrder, confirmPayment, decideOrder, submitPayment } from "@/server/orders/lifecycle";
import { applyStarMove } from "@/server/stars/ledger";
import { getTracking, shareLocation } from "@/server/tracking/service";
import { etaForOrders } from "@/server/tracking/eta";
import { subscribeShop } from "@/test/subscribe";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

const past = new Date(Date.now() - 86_400_000);
let n = 0;
let uploads = 0;
let keyNo = 0;

async function user(role: "CUSTOMER" | "MERCHANT" | "DRIVER"): Promise<Actor> {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2016${String(n).padStart(8, "0")}`, name: `U${n} اسم`, passwordHash: "x", role, status: "ACTIVE" } });
  return { id: u.id, role, isSuperAdmin: false, permissions: [] };
}
const give = (userId: string, amount: number) => db.$transaction((tx) => applyStarMove(tx, { userId, amount, reason: "PURCHASE", idempotencyKey: `seed:${userId}` }));

let customer: Actor, stranger: Actor, ownerA: Actor, ownerB: Actor, driver: Actor, driver2: Actor;
let productA: string, productB: string, addressId: string;

beforeEach(async () => {
  await db.$executeRawUnsafe(
    'TRUNCATE "OrderMessage","DriverLocation","DeliveryRecord","Driver","Refund","Payment","ParentOrder","Order","StarLedgerEntry","StarAccount","PlatformSettingVersion","CommissionRate","PaymentMethodConfig","DeliveryFeeVersion","DeliveryZone","BusinessType","Category","AuditLog","Notification","ReceiptUpload","RateLimitHit","User" RESTART IDENTITY CASCADE',
  );
  invalidateSettingsCache();
  await db.businessType.create({ data: { code: "restaurant", nameAr: "مطعم" } });
  const category = await db.category.create({ data: { nameAr: "عام" } });
  await db.commissionRate.createMany({ data: [{ tier: "REGULAR", basisPoints: 800, effectiveFrom: past, createdById: "t" }, { tier: "BUSINESS", basisPoints: 500, effectiveFrom: past, createdById: "t" }] });
  await db.paymentMethodConfig.create({ data: { code: "instapay", nameAr: "انستا باي", isEnabled: true, receiverNumber: "01000000000" } });
  await db.platformSettingVersion.create({ data: { key: "orders.merchant_response_minutes", value: { v: 30 }, effectiveFrom: past, createdById: "test" } });
  invalidateSettingsCache();
  const zone = await db.deliveryZone.create({ data: { name: "المعادي" } });
  await db.deliveryFeeVersion.create({ data: { zoneId: zone.id, feeCents: 2000, effectiveFrom: past, createdById: "t" } });
  customer = await user("CUSTOMER");
  stranger = await user("CUSTOMER");
  ownerA = await user("MERCHANT");
  ownerB = await user("MERCHANT");
  driver = await user("DRIVER");
  driver2 = await user("DRIVER");
  addressId = (await db.address.create({ data: { userId: customer.id, line: "شارع 9", lat: 29.96, lng: 31.25, zoneId: zone.id } })).id;
  for (const u of [customer, ownerA, ownerB]) await give(u.id, 20);
  const a = await db.merchant.create({ data: { ownerId: ownerA.id, name: "مطعم أ", businessType: "restaurant", status: "APPROVED", lat: 29.97, lng: 31.26 } });
  await subscribeShop(db, a.id);
  const b = await db.merchant.create({ data: { ownerId: ownerB.id, name: "صيدلية ب", businessType: "restaurant", status: "APPROVED" } });
  await subscribeShop(db, b.id);
  productA = (await db.product.create({ data: { merchantId: a.id, categoryId: category.id, nameAr: "أكلة", priceCents: 5000 } })).id;
  productB = (await db.product.create({ data: { merchantId: b.id, categoryId: category.id, nameAr: "دوا", priceCents: 3000 } })).id;
});

/** One customer order from both shops, both paid and confirmed. Returns [subA, subB]. */
async function twoShopOrder(): Promise<[string, string]> {
  keyNo += 1;
  const r = await placeOrder(customer, { idempotencyKey: `two-${String(keyNo).padStart(8, "0")}`, addressId, lines: [{ productId: productA, quantity: 1 }, { productId: productB, quantity: 1 }] });
  if (!r.ok) throw new Error(`setup: ${JSON.stringify(r)}`);
  const subs = await db.order.findMany({ where: { id: { in: r.suborderIds } }, include: { merchant: true } });
  const subA = subs.find((s) => s.merchant.ownerId === ownerA.id)!.id;
  const subB = subs.find((s) => s.merchant.ownerId === ownerB.id)!.id;
  for (const [id, owner] of [[subA, ownerA], [subB, ownerB]] as const) {
    uploads += 1;
    const up = await db.receiptUpload.create({ data: { orderId: id, uploaderId: customer.id, storageKey: `receipts/${id}/${uploads}.jpg`, contentType: "image/jpeg", sizeBytes: 10, sha256: `s${uploads}` } });
    expect((await submitPayment(customer, id, { method: "instapay", referenceNo: `SREF-${uploads}000`, uploadId: up.id })).ok).toBe(true);
    expect((await confirmPayment(owner, id)).ok).toBe(true);
  }
  return [subA, subB];
}
const holder = async (orderId: string) => (await db.deliveryRecord.findUnique({ where: { orderId }, include: { driver: true } }))?.driver?.userId ?? null;

describe("one driver for a multi-shop order", () => {
  it("both shops accepted: the board shows one trip, and claiming it takes both", async () => {
    const [a, b] = await twoShopOrder();
    expect((await decideOrder(ownerA, a, "APPROVE")).ok).toBe(true);
    expect((await decideOrder(ownerB, b, "APPROVE")).ok).toBe(true);
    const board = await listBoard(driver);
    expect(board).toHaveLength(1);
    expect(board[0]!.stops.map((s) => s.shop).sort()).toEqual(["صيدلية ب", "مطعم أ"]);
    expect(board[0]!.feeCents).toBe(4000); // each shop's delivery fee, as charged at checkout
    expect((await claimOrder(driver, board[0]!.orderId)).ok).toBe(true);
    expect(await holder(a)).toBe(driver.id);
    expect(await holder(b)).toBe(driver.id);
    expect(await listBoard(driver2)).toHaveLength(0);
  });

  it("a shop that accepts after the driver took the other shop joins the same driver", async () => {
    const [a, b] = await twoShopOrder();
    expect((await decideOrder(ownerA, a, "APPROVE")).ok).toBe(true);
    expect((await claimOrder(driver, a)).ok).toBe(true);
    expect(await holder(b)).toBeNull();
    expect((await decideOrder(ownerB, b, "APPROVE")).ok).toBe(true);
    expect(await holder(b)).toBe(driver.id);
    expect((await db.order.findUniqueOrThrow({ where: { id: b } })).deliveryStatus).toBe("DRIVER_ASSIGNED");
    expect(await listBoard(driver2)).toHaveLength(0); // never offered to another driver
    expect(await db.notification.count({ where: { userId: driver.id, dedupeKey: { startsWith: "sibling-joined-driver:" } } })).toBe(1);
  });

  it("releasing gives back the shops not picked up yet", async () => {
    const [a, b] = await twoShopOrder();
    await decideOrder(ownerA, a, "APPROVE");
    await decideOrder(ownerB, b, "APPROVE");
    expect((await claimOrder(driver, a)).ok).toBe(true);
    expect((await releaseOrder(driver, a)).ok).toBe(true);
    expect(await holder(a)).toBeNull();
    expect(await holder(b)).toBeNull();
    expect((await listBoard(driver2))[0]!.stops).toHaveLength(2);
  });
});

describe("multi-shop driver bonus", () => {
  async function carryBoth(): Promise<[string, string]> {
    const [a, b] = await twoShopOrder();
    await decideOrder(ownerA, a, "APPROVE");
    await decideOrder(ownerB, b, "APPROVE");
    expect((await claimOrder(driver, a)).ok).toBe(true);
    for (const [id, owner] of [[a, ownerA], [b, ownerB]] as const) {
      await advanceOrder(owner, id, "PREPARING");
      await advanceOrder(owner, id, "READY");
      expect((await pickUp(driver, id)).ok).toBe(true);
    }
    return [a, b];
  }
  const bonuses = () => db.starLedgerEntry.findMany({ where: { reason: "DELIVERY_BONUS" }, include: { account: true } });

  it("the bonus is paid once, after the last shop is delivered", async () => {
    const [a, b] = await carryBoth();
    const onTheWay = await etaForOrders([a, b]);
    expect(onTheWay.get(a)).toEqual(onTheWay.get(b)); // same driver, same arrival
    expect(onTheWay.size).toBe(2);
    expect((await deliver(driver, a, { code: await codeOf(a), feeCollected: true })).ok).toBe(true);
    expect(await bonuses()).toHaveLength(0); // one shop still on the way
    expect((await deliver(driver, b, { code: await codeOf(b), feeCollected: true })).ok).toBe(true);
    const paid = await bonuses();
    expect(paid).toHaveLength(1);
    expect(paid[0]!.amount).toBe(1); // default: 1 star per extra shop
    expect(paid[0]!.account.userId).toBe(driver.id);
    expect(await db.notification.count({ where: { userId: driver.id, type: "DELIVERY_BONUS" } })).toBe(1);
  });

  it("no bonus when the admin sets it to 0", async () => {
    await db.platformSettingVersion.create({ data: { key: "stars.driver_multi_stop_bonus", value: { v: 0 }, effectiveFrom: past, createdById: "test" } });
    invalidateSettingsCache();
    const [a, b] = await carryBoth();
    await deliver(driver, a, { code: await codeOf(a), feeCollected: true });
    await deliver(driver, b, { code: await codeOf(b), feeCollected: true });
    expect(await bonuses()).toHaveLength(0);
  });
});

describe("order chat", () => {
  it("customer and shop talk; nobody else can read or write; unread counts and read marks follow", async () => {
    const [a] = await twoShopOrder();
    expect(await sendMessage(customer, a, "  ")).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect(await sendMessage(customer, a, "x".repeat(1001))).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect((await sendMessage(customer, a, "ممكن من غير بصل؟")).ok).toBe(true);
    await expect(sendMessage(stranger, a, "hi")).rejects.toBeInstanceOf(NotFoundError);
    await expect(sendMessage(ownerB, a, "hi")).rejects.toBeInstanceOf(NotFoundError);
    await expect(getThread(ownerB, a)).rejects.toBeInstanceOf(NotFoundError);

    expect((await unreadCounts(ownerA, [a])).get(a)).toBe(1);
    const seen = await getThread(ownerA, a);
    expect(seen.messages).toHaveLength(1);
    expect(seen.messages[0]!.mine).toBe(false);
    expect(seen.canSend).toBe(true);
    expect((await unreadCounts(ownerA, [a])).get(a)).toBeUndefined();

    expect((await sendMessage(ownerA, a, "تمام، من غير بصل")).ok).toBe(true);
    const mine = await getThread(customer, a);
    expect(mine.messages.map((m) => m.mine)).toEqual([true, false]);
    expect(mine.messages[0]!.read).toBe(true);
    expect(mine.otherName).toBe("مطعم أ");
    expect(await db.notification.count({ where: { userId: ownerA.id, type: "ORDER_MESSAGE" } })).toBe(1);
  });
});

describe("live tracking", () => {
  it("the driver's position is kept only while carrying, and seen only by that order's customer and shop", async () => {
    const [a] = await twoShopOrder();
    await decideOrder(ownerA, a, "APPROVE");
    expect(await shareLocation(driver, { lat: 29.98, lng: 31.27 })).toEqual({ ok: true, sharing: false }); // nothing carried yet
    expect((await claimOrder(driver, a)).ok).toBe(true);
    expect(await shareLocation(driver, { lat: 99, lng: 31 })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect(await shareLocation(driver, { lat: 29.98, lng: 31.27, accuracyM: 12 })).toEqual({ ok: true, sharing: true });

    const seen = await getTracking(customer, a);
    expect(seen.driver).toMatchObject({ lat: 29.98, lng: 31.27, accuracyM: 12 });
    expect(seen.eta).not.toBeNull();
    expect(seen.eta!.toMinutes).toBeGreaterThan(seen.eta!.fromMinutes);
    expect(seen.shop).toMatchObject({ lat: 29.97, lng: 31.26, name: "مطعم أ" });
    expect(seen.destination).toEqual({ lat: 29.96, lng: 31.25 });
    expect((await getTracking(ownerA, a)).driver).not.toBeNull();
    const driverRow = await db.driver.findUniqueOrThrow({ where: { userId: driver.id } });
    await db.driverLocation.update({ where: { driverId: driverRow.id }, data: { updatedAt: new Date(Date.now() - 120_000) } });
    expect((await getTracking(customer, a)).driver).toBeNull();
    expect((await shareLocation(driver, { lat: 29.98, lng: 31.27 })).ok).toBe(true);
    expect((await getTracking(customer, a)).driver).not.toBeNull();
    await expect(getTracking(stranger, a)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getTracking(ownerB, a)).rejects.toBeInstanceOf(NotFoundError);

    await advanceOrder(ownerA, a, "PREPARING");
    await advanceOrder(ownerA, a, "READY");
    expect((await pickUp(driver, a)).ok).toBe(true);
    expect((await deliver(driver, a, { code: await codeOf(a), feeCollected: true })).ok).toBe(true);
    expect((await getTracking(customer, a)).driver).toBeNull(); // delivered: no more live position
    expect((await getTracking(customer, a)).eta).toBeNull();
    expect(await shareLocation(driver, { lat: 29.99, lng: 31.28 })).toEqual({ ok: true, sharing: false });
    expect(await db.driverLocation.count()).toBe(0);
  });
});

describe("shop pause (busy)", () => {
  it("a paused shop takes no new orders until it resumes or the pause ends", async () => {
    const shopA = await db.merchant.findUniqueOrThrow({ where: { ownerId: ownerA.id } });
    await db.merchant.update({ where: { id: shopA.id }, data: { pausedUntil: new Date(Date.now() + 30 * 60_000) } });
    const r = await placeOrder(customer, { idempotencyKey: "pause-0000001", addressId, lines: [{ productId: productA, quantity: 1 }] });
    expect(r.ok).toBe(false);
    await db.merchant.update({ where: { id: shopA.id }, data: { pausedUntil: new Date(Date.now() - 1000) } }); // pause over
    expect((await placeOrder(customer, { idempotencyKey: "pause-0000002", addressId, lines: [{ productId: productA, quantity: 1 }] })).ok).toBe(true);
  });
});
