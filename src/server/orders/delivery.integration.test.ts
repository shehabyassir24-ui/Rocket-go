/**
 * Cancellation-request, drivers and delivery integration tests (real PostgreSQL):  DATABASE_URL=... npm run test:integration
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";

// The 4-digit handoff code the customer reads to the driver (generated at pick-up).
const codeOf = async (orderId: string) => (await db.deliveryRecord.findUnique({ where: { orderId } }))?.handoffCode ?? "0000";
import type { Actor } from "@/lib/auth/permissions";
import { invalidateSettingsCache } from "@/lib/settings";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { createDriver, listMyDrivers, setDriverActive } from "@/server/drivers/service";
import { placeOrder } from "@/server/orders/checkout";
import { getOrderForActor } from "@/server/orders/read";
import { fileComplaint } from "@/server/complaints/service";
import { createAddress } from "@/server/addresses/service";
import { assignDriver, deliver, listMyDeliveries, pickUp, reportFailure } from "@/server/orders/delivery";
import { claimOrder, listBoard, releaseOrder } from "@/server/orders/driver-board";
import { advanceOrder, cancelOrder, confirmPayment, decideOrder, requestCancellation, resolveCancellation, submitPayment } from "@/server/orders/lifecycle";
import { applyStarMove, getStarBalance } from "@/server/stars/ledger";
import { subscribeShop } from "@/test/subscribe";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

const past = new Date(Date.now() - 86_400_000);
let n = 0;
let uploads = 0;

async function user(role: "CUSTOMER" | "MERCHANT" | "DRIVER"): Promise<Actor> {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2015${String(n).padStart(8, "0")}`, name: `U${n}`, passwordHash: "x", role, status: "ACTIVE" } });
  return { id: u.id, role, isSuperAdmin: false, permissions: [] };
}
const give = (userId: string, amount: number) => db.$transaction((tx) => applyStarMove(tx, { userId, amount, reason: "PURCHASE", idempotencyKey: `seed:${userId}` }));

interface World {
  customer: Actor;
  stranger: Actor;
  owner: Actor;
  otherOwner: Actor;
  shopId: string;
  otherShopId: string;
  productId: string;
  addressId: string;
}
let w: World;

beforeEach(async () => {
  await db.$executeRawUnsafe(
    'TRUNCATE "DeliveryRecord","Driver","Refund","Payment","ParentOrder","Order","StarLedgerEntry","StarAccount","PlatformSettingVersion","CommissionRate","PaymentMethodConfig","DeliveryFeeVersion","DeliveryZone","BusinessType","Category","AuditLog","Notification","ReceiptUpload","User" RESTART IDENTITY CASCADE',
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
  const customer = await user("CUSTOMER");
  const stranger = await user("CUSTOMER");
  const owner = await user("MERCHANT");
  const otherOwner = await user("MERCHANT");
  const address = await db.address.create({ data: { userId: customer.id, line: "شارع 9", zoneId: zone.id } });
  for (const u of [customer, owner, otherOwner]) await give(u.id, 20);
  const shop = await db.merchant.create({ data: { ownerId: owner.id, name: "A", businessType: "restaurant", status: "APPROVED" } });
  await subscribeShop(db, shop.id);
  const other = await db.merchant.create({ data: { ownerId: otherOwner.id, name: "B", businessType: "restaurant", status: "APPROVED" } });
  await subscribeShop(db, other.id);
  const product = await db.product.create({ data: { merchantId: shop.id, categoryId: category.id, nameAr: "منتج", priceCents: 5000 } });
  w = { customer, stranger, owner, otherOwner, shopId: shop.id, otherShopId: other.id, productId: product.id, addressId: address.id };
});

let keyNo = 0;
/** A paid order, still waiting for the shop's decision. */
async function paidOrder(): Promise<string> {
  keyNo += 1;
  const r = await placeOrder(w.customer, { idempotencyKey: `key-${String(keyNo).padStart(8, "0")}`, addressId: w.addressId, lines: [{ productId: w.productId, quantity: 2 }] });
  if (!r.ok) throw new Error("setup");
  const id = r.suborderIds[0]!;
  uploads += 1;
  const up = await db.receiptUpload.create({ data: { orderId: id, uploaderId: w.customer.id, storageKey: `receipts/${id}/${uploads}.jpg`, contentType: "image/jpeg", sizeBytes: 10, sha256: `d${uploads}` } });
  expect((await submitPayment(w.customer, id, { method: "instapay", referenceNo: `DREF-${keyNo}000`, uploadId: up.id })).ok).toBe(true);
  expect((await confirmPayment(w.owner, id)).ok).toBe(true);
  return id;
}
const approvedOrder = async () => {
  const id = await paidOrder();
  expect((await decideOrder(w.owner, id, "APPROVE")).ok).toBe(true);
  return id;
};
const status = async (id: string) => (await db.order.findUniqueOrThrow({ where: { id } })).orderStatus;

describe("cancellation request", () => {
  it("customer asks, shop accepts: stars go back to both once, refund opens, repeats do nothing", async () => {
    const id = await approvedOrder();
    expect(await getStarBalance(db, w.customer.id)).toBe(20);
    expect(await cancelOrder(w.customer, id, "غيرت رأيي")).toEqual({ ok: false, error: "WRONG_STATE" }); // direct cancel is closed after acceptance
    expect((await requestCancellation(w.customer, id, "غيرت رأيي")).ok).toBe(true);
    expect(await status(id)).toBe("CANCELLATION_REQUESTED");
    expect(await requestCancellation(w.customer, id, "مرة تانية")).toEqual({ ok: false, error: "WRONG_STATE" });
    await expect(requestCancellation(w.stranger, id, "x yz")).rejects.toBeInstanceOf(NotFoundError);
    await expect(resolveCancellation(w.otherOwner, id, "ACCEPT")).rejects.toBeInstanceOf(NotFoundError);

    const both = await Promise.all([resolveCancellation(w.owner, id, "ACCEPT"), resolveCancellation(w.owner, id, "ACCEPT")]);
    expect(both.filter((r) => r.ok).length).toBe(1);
    expect(await status(id)).toBe("CANCELLED");
    expect(await getStarBalance(db, w.customer.id)).toBe(20);
    expect(await getStarBalance(db, w.owner.id)).toBe(20);
    expect(await db.starLedgerEntry.count({ where: { orderId: id, reason: "ORDER_REFUND" } })).toBe(1);
    expect(await db.refund.count({ where: { orderId: id } })).toBe(1);
    expect(await resolveCancellation(w.owner, id, "ACCEPT")).toEqual({ ok: false, error: "WRONG_STATE" });
    expect(await cancelOrder(w.owner, id, "تاني")).toEqual({ ok: false, error: "WRONG_STATE" });
    expect(await getStarBalance(db, w.customer.id)).toBe(20);
    expect(await db.notification.count({ where: { userId: w.owner.id, type: "ORDER_CANCEL_REQUESTED" } })).toBe(1);
    expect(await db.auditLog.count({ where: { entityId: id, action: "ORDER_CANCEL_ACCEPTED" } })).toBe(1);
  });

  it("decline needs a reason, returns the order to its earlier stage, and keeps the stars charged", async () => {
    const id = await approvedOrder();
    await advanceOrder(w.owner, id, "PREPARING");
    expect((await requestCancellation(w.customer, id, "تأخرت")).ok).toBe(true);
    expect(await resolveCancellation(w.owner, id, "DECLINE")).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect((await resolveCancellation(w.owner, id, "DECLINE", "بدأ التجهيز فعلاً")).ok).toBe(true);
    expect(await status(id)).toBe("PREPARING");
    expect(await getStarBalance(db, w.customer.id)).toBe(20);
    expect(await db.notification.count({ where: { userId: w.customer.id, type: "ORDER_CANCEL_DECLINED" } })).toBe(1);
    expect((await requestCancellation(w.customer, id, "تاني مرة")).ok).toBe(true); // a new request is a new request
    expect(await db.notification.count({ where: { userId: w.owner.id, type: "ORDER_CANCEL_REQUESTED" } })).toBe(2);
  });

  it("cannot be requested before acceptance or once the order is out for delivery", async () => {
    const early = await paidOrder();
    expect(await requestCancellation(w.customer, early, "مبكر")).toEqual({ ok: false, error: "WRONG_STATE" });
    const id = await approvedOrder();
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    await advanceOrder(w.owner, id, "OUT_FOR_DELIVERY");
    expect(await requestCancellation(w.customer, id, "متأخر")).toEqual({ ok: false, error: "WRONG_STATE" });
    expect(await requestCancellation(w.customer, "x".repeat(10), "")).toEqual({ ok: false, error: "INVALID_REQUEST" });
  });

  it("the shop may also cancel a requested order directly, stars refunded once", async () => {
    const id = await approvedOrder();
    await requestCancellation(w.customer, id, "عايز ألغي");
    expect((await cancelOrder(w.owner, id, "تم الاتفاق")).ok).toBe(true);
    expect(await getStarBalance(db, w.customer.id)).toBe(20);
    expect(await db.starLedgerEntry.count({ where: { orderId: id, reason: "ORDER_REFUND" } })).toBe(1);
  });
});

describe("drivers", () => {
  it("a shop creates drivers tied to itself; weak password, duplicate phone and non-shops are refused", async () => {
    const ok = await createDriver(w.owner, { name: "سواق ١", phone: "01011112222", password: "Sturdy-pass-91" });
    expect(ok.ok).toBe(true);
    const user = await db.user.findUniqueOrThrow({ where: { phone: "+201011112222" } });
    expect(user).toMatchObject({ role: "DRIVER", status: "ACTIVE" }); // the shop vouches for its driver; no SMS code exists
    expect(await db.starAccount.count({ where: { userId: user.id } })).toBe(1);
    expect(await db.driver.count({ where: { merchantId: w.shopId } })).toBe(1);
    expect(await createDriver(w.owner, { name: "سواق ٢", phone: "01011112222", password: "Sturdy-pass-91" })).toEqual({ ok: false, error: "PHONE_IN_USE" });
    expect(await createDriver(w.owner, { name: "سواق ٣", phone: "01022223333", password: "12345678" })).toEqual({ ok: false, error: "WEAK_PASSWORD" });
    expect(await createDriver(w.owner, { name: "x", phone: "123", password: "Sturdy-pass-91" })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    await expect(createDriver(w.customer, { name: "سواق", phone: "01033334444", password: "Sturdy-pass-91" })).rejects.toBeInstanceOf(AuthorizationError);
    expect((await listMyDrivers(w.owner)).length).toBe(1);
    expect((await listMyDrivers(w.otherOwner)).length).toBe(0);
    const id = (await db.driver.findFirstOrThrow()).id;
    await expect(setDriverActive(w.otherOwner, id, false)).rejects.toBeInstanceOf(NotFoundError);
    await setDriverActive(w.owner, id, false);
    expect(await db.auditLog.count({ where: { action: "DRIVER_ACTIVE_CHANGED" } })).toBe(1);
  });
});

async function driverOf(owner: Actor, shopId: string): Promise<{ actor: Actor; driverId: string }> {
  const actor = await user("DRIVER");
  const d = await db.driver.create({ data: { userId: actor.id, merchantId: shopId } });
  void owner;
  return { actor, driverId: d.id };
}

describe("delivery", () => {
  it("assign -> pickup -> deliver: states follow, the cash fee is recorded, nothing repeats", async () => {
    const id = await approvedOrder();
    const d = await driverOf(w.owner, w.shopId);
    expect((await assignDriver(w.owner, id, d.driverId)).ok).toBe(true);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).deliveryStatus).toBe("DRIVER_ASSIGNED");
    expect(await pickUp(d.actor, id)).toEqual({ ok: false, error: "WRONG_STATE" }); // the shop has not finished preparing
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    expect((await pickUp(d.actor, id)).ok).toBe(true);
    expect(await status(id)).toBe("OUT_FOR_DELIVERY");
    expect(await pickUp(d.actor, id)).toEqual({ ok: false, error: "WRONG_STATE" });
    expect(await advanceOrder(w.owner, id, "DELIVERED")).toEqual({ ok: false, error: "WRONG_STATE" }); // only the driver confirms delivery now
    expect(await deliver(d.actor, id, { code: await codeOf(id), feeCollected: false })).toEqual({ ok: false, error: "INVALID_REQUEST" });

    const both = await Promise.all([deliver(d.actor, id, { code: await codeOf(id), feeCollected: true }), deliver(d.actor, id, { code: await codeOf(id), feeCollected: true })]);
    expect(both.filter((r) => r.ok).length).toBe(1);
    expect(await status(id)).toBe("DELIVERED");
    const rec = await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: id } });
    expect(rec).toMatchObject({ collectionStatus: "COLLECTED", feeExpectedCents: 2000 });
    expect(rec.deliveredAt).not.toBeNull();
    expect(await db.orderEvent.count({ where: { orderId: id, field: "orderStatus", toValue: "DELIVERED" } })).toBe(1); // what settlements read
    expect(await db.notification.count({ where: { userId: w.customer.id, type: "ORDER_DELIVERED" } })).toBe(1);
    expect((await listMyDeliveries(d.actor, "HISTORY")).length).toBe(1);
    expect((await listMyDeliveries(d.actor, "ACTIVE")).length).toBe(0);
  });

  it("an uncollected fee is recorded as an exception with a note", async () => {
    const id = await approvedOrder();
    const d = await driverOf(w.owner, w.shopId);
    await assignDriver(w.owner, id, d.driverId);
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    await pickUp(d.actor, id);
    expect((await deliver(d.actor, id, { code: await codeOf(id), feeCollected: false, note: "العميل رفض الدفع" })).ok).toBe(true);
    expect(await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: id } })).toMatchObject({ collectionStatus: "EXCEPTION", exceptionNote: "العميل رفض الدفع" });
  });

  it("only the shop's own active, verified drivers can be assigned; others cannot see or act on the order", async () => {
    const id = await approvedOrder();
    const foreign = await driverOf(w.otherOwner, w.otherShopId);
    const mine = await driverOf(w.owner, w.shopId);
    expect(await assignDriver(w.owner, id, foreign.driverId)).toEqual({ ok: false, error: "DRIVER_NOT_AVAILABLE" });
    await setDriverActive(w.owner, mine.driverId, false);
    expect(await assignDriver(w.owner, id, mine.driverId)).toEqual({ ok: false, error: "DRIVER_NOT_AVAILABLE" });
    await setDriverActive(w.owner, mine.driverId, true);
    await db.user.update({ where: { id: mine.actor.id }, data: { status: "PENDING" } });
    expect(await assignDriver(w.owner, id, mine.driverId)).toEqual({ ok: false, error: "DRIVER_NOT_AVAILABLE" });
    await db.user.update({ where: { id: mine.actor.id }, data: { status: "ACTIVE" } });
    await expect(assignDriver(w.otherOwner, id, foreign.driverId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(assignDriver(w.customer, id, mine.driverId)).rejects.toBeInstanceOf(NotFoundError);
    expect((await assignDriver(w.owner, id, mine.driverId)).ok).toBe(true);
    await expect(pickUp(foreign.actor, id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(pickUp(w.owner, id)).rejects.toBeInstanceOf(AuthorizationError);
    expect((await listMyDeliveries(foreign.actor, "ACTIVE")).length).toBe(0);
    expect((await listMyDeliveries(mine.actor, "ACTIVE")).map((x) => x.orderId)).toEqual([id]);
  });

  it("refuses assignment before payment is confirmed, and a failed delivery can be reassigned", async () => {
    keyNo += 1;
    const placed = await placeOrder(w.customer, { idempotencyKey: `key-${String(keyNo).padStart(8, "0")}`, addressId: w.addressId, lines: [{ productId: w.productId, quantity: 1 }] });
    if (!placed.ok) throw new Error("setup");
    const d1 = await driverOf(w.owner, w.shopId);
    const d2 = await driverOf(w.owner, w.shopId);
    expect(await assignDriver(w.owner, placed.suborderIds[0]!, d1.driverId)).toEqual({ ok: false, error: "WRONG_STATE" });

    const id = await approvedOrder();
    await assignDriver(w.owner, id, d1.driverId);
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    await pickUp(d1.actor, id);
    expect(await reportFailure(d1.actor, id, "")).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect((await reportFailure(d1.actor, id, "العميل مش بيرد")).ok).toBe(true);
    expect(await db.notification.count({ where: { userId: w.owner.id, type: "DELIVERY_FAILED" } })).toBe(1);
    expect(await deliver(d1.actor, id, { code: await codeOf(id), feeCollected: true })).toEqual({ ok: false, error: "WRONG_STATE" });
    expect((await assignDriver(w.owner, id, d2.driverId)).ok).toBe(true);
    await expect(pickUp(d1.actor, id)).rejects.toBeInstanceOf(NotFoundError); // no longer theirs
    expect((await pickUp(d2.actor, id)).ok).toBe(true);
    expect(await status(id)).toBe("OUT_FOR_DELIVERY"); // moved once, not again
    expect((await deliver(d2.actor, id, { code: await codeOf(id), feeCollected: true })).ok).toBe(true);
    expect(await db.orderEvent.count({ where: { orderId: id, field: "orderStatus", toValue: "OUT_FOR_DELIVERY" } })).toBe(1);
  });
});

describe("open driver board", () => {
  it("shows only accepted+paid orders, hides the customer's details, and refuses non-drivers", async () => {
    const waiting = await paidOrder(); // paid but the shop has not accepted yet
    const accepted = await approvedOrder();
    const d = await user("DRIVER");
    const rows = await listBoard(d);
    expect(rows.map((r) => r.orderId)).toEqual([accepted]);
    expect(rows[0]).toMatchObject({ shop: "A", zone: "المعادي", feeCents: 2000 });
    expect(JSON.stringify(rows)).not.toContain("شارع 9");
    expect(JSON.stringify(rows)).not.toContain("+2015");
    expect(rows.some((r) => r.orderId === waiting)).toBe(false);
    await expect(listBoard(w.customer)).rejects.toBeInstanceOf(AuthorizationError);
    await expect(claimOrder(w.owner, accepted)).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("the first driver wins, the shop and customer are told his name, the next driver is told who took it", async () => {
    const id = await approvedOrder();
    const a = await user("DRIVER");
    const b = await user("DRIVER");
    expect(await claimOrder(a, id)).toEqual({ ok: true });
    const first = await db.user.findUniqueOrThrow({ where: { id: a.id } });
    expect(await claimOrder(b, id)).toEqual({ ok: false, error: "TAKEN", takenBy: first.name });
    expect(await claimOrder(a, id)).toEqual({ ok: false, error: "TAKEN", takenBy: first.name }); // not twice
    expect((await listBoard(b)).length).toBe(0);
    const row = await db.order.findUniqueOrThrow({ where: { id } });
    expect(row.deliveryStatus).toBe("DRIVER_ASSIGNED");
    for (const userId of [w.owner.id, w.customer.id]) {
      const notes = await db.notification.findMany({ where: { userId, type: "DELIVERY_ASSIGNED" } });
      expect(notes.some((x) => x.body.includes(first.name))).toBe(true);
    }
    expect(await db.auditLog.count({ where: { action: "DELIVERY_CLAIMED", entityId: id } })).toBe(1);
    expect(await db.deliveryRecord.count({ where: { orderId: id } })).toBe(1);
  });

  it("simultaneous drivers: exactly one gets the order, every other one is told the same name", async () => {
    const id = await approvedOrder();
    const drivers = await Promise.all([user("DRIVER"), user("DRIVER"), user("DRIVER"), user("DRIVER")]);
    const results = await Promise.all(drivers.map((d) => claimOrder(d, id)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const winner = drivers[results.findIndex((r) => r.ok)]!;
    const winnerName = (await db.user.findUniqueOrThrow({ where: { id: winner.id } })).name;
    for (const r of results) if (!r.ok) expect(r).toMatchObject({ error: "TAKEN", takenBy: winnerName });
    expect(await db.notification.count({ where: { userId: w.customer.id, type: "DELIVERY_ASSIGNED" } })).toBe(1);
  });

  it("a driver may hold several orders for the same customer; a paused or unverified account cannot claim", async () => {
    const d = await user("DRIVER");
    const ids: string[] = [];
    for (let i = 0; i < 5; i += 1) ids.push(await approvedOrder());
    for (const id of ids.slice(0, 4)) expect(await claimOrder(d, id)).toEqual({ ok: true }); // one customer
    const fifth = ids[4]!;
    expect(await claimOrder(d, fifth)).toEqual({ ok: true });
    const paused = await user("DRIVER");
    await db.driver.create({ data: { userId: paused.id, merchantId: null, isActive: false } });
    await expect(claimOrder(paused, fifth)).rejects.toBeInstanceOf(AuthorizationError);
    const pending = await user("DRIVER");
    await db.user.update({ where: { id: pending.id }, data: { status: "PENDING" } });
    await expect(claimOrder(pending, fifth)).rejects.toBeInstanceOf(AuthorizationError);
  });

  it("releasing puts the order back on the board for others; only the holder can release, and not after pickup", async () => {
    const id = await approvedOrder();
    const a = await user("DRIVER");
    const b = await user("DRIVER");
    await claimOrder(a, id);
    await expect(releaseOrder(b, id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await releaseOrder(a, id)).toEqual({ ok: true });
    expect((await listBoard(b)).map((r) => r.orderId)).toEqual([id]);
    expect(await claimOrder(b, id)).toEqual({ ok: true });
    await expect(releaseOrder(a, id)).rejects.toBeInstanceOf(NotFoundError); // no longer hers
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    expect((await pickUp(b, id)).ok).toBe(true);
    expect(await releaseOrder(b, id)).toEqual({ ok: false, error: "WRONG_STATE" });
  });

  it("the holder completes the delivery and alone sees the customer's address and phone", async () => {
    const id = await approvedOrder();
    const a = await user("DRIVER");
    const b = await user("DRIVER");
    await claimOrder(a, id);
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    await expect(pickUp(b, id)).rejects.toBeInstanceOf(AuthorizationError); // b has never held an order, so no driver profile exists yet
    expect(await listMyDeliveries(b, "ACTIVE")).toEqual([]);
    expect((await pickUp(a, id)).ok).toBe(true);
    const mine = await listMyDeliveries(a, "ACTIVE");
    expect(mine[0]).toMatchObject({ orderId: id, address: expect.objectContaining({ line: "شارع 9" }) });
    expect((await deliver(a, id, { code: await codeOf(id), feeCollected: true })).ok).toBe(true);
    expect((await db.order.findUniqueOrThrow({ where: { id } })).orderStatus).toBe("DELIVERED");
    expect((await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: id } })).collectionStatus).toBe("COLLECTED");
  });
});

// ───────────── what people complain about in delivery apps (reviews pack) ─────────────

async function onTheWay(): Promise<{ id: string; d: { actor: Actor; driverId: string } }> {
  const id = await approvedOrder();
  const d = await driverOf(w.owner, w.shopId);
  expect((await assignDriver(w.owner, id, d.driverId)).ok).toBe(true);
  await advanceOrder(w.owner, id, "PREPARING");
  await advanceOrder(w.owner, id, "READY");
  expect((await pickUp(d.actor, id)).ok).toBe(true);
  return { id, d };
}

describe("handoff code (no more fake 'delivered')", () => {
  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "RateLimitHit","Complaint" RESTART IDENTITY CASCADE');
  });

  it("is made at pick-up, shown only to the customer, and required to close the order", async () => {
    const { id, d } = await onTheWay();
    const code = await codeOf(id);
    expect(code).toMatch(/^[1-9]\d{3}$/);
    expect((await getOrderForActor(w.customer, id)).handoffCode).toBe(code);
    expect((await getOrderForActor(w.owner, id)).handoffCode).toBeNull(); // the shop never sees it
    expect(await db.notification.count({ where: { userId: w.customer.id, type: "ORDER_OUT_FOR_DELIVERY", body: { contains: code } } })).toBe(1);

    expect(await deliver(d.actor, id, { feeCollected: true })).toEqual({ ok: false, error: "HANDOFF_CODE_REQUIRED" });
    const wrong = code === "1234" ? "4321" : "1234";
    expect(await deliver(d.actor, id, { code: wrong, feeCollected: true })).toEqual({ ok: false, error: "HANDOFF_CODE_WRONG" });
    expect(await status(id)).toBe("OUT_FOR_DELIVERY");
    expect((await deliver(d.actor, id, { code, feeCollected: true })).ok).toBe(true);
    expect(await status(id)).toBe("DELIVERED");
    expect((await getOrderForActor(w.customer, id)).handoffCode).toBeNull(); // gone once delivered
  });

  it("cannot be guessed: a few wrong tries per hour, and other drivers learn nothing", async () => {
    const { id, d } = await onTheWay();
    const code = await codeOf(id);
    const other = await driverOf(w.owner, w.shopId);
    await expect(deliver(other.actor, id, { code: "1111", feeCollected: true })).rejects.toBeInstanceOf(NotFoundError);
    const wrong = code === "1234" ? "4321" : "1234";
    for (let i = 0; i < 5; i++) expect(await deliver(d.actor, id, { code: wrong, feeCollected: true })).toEqual({ ok: false, error: "HANDOFF_CODE_WRONG" });
    expect(await deliver(d.actor, id, { code: wrong, feeCollected: true })).toEqual({ ok: false, error: "RATE_LIMITED" });
    expect((await deliver(d.actor, id, { code, feeCollected: true })).ok).toBe(true); // the right code still works
  });
});

describe("automatic late compensation", () => {
  it("an order delivered well after the promised time earns the customer points and an apology, once", async () => {
    const { id, d } = await onTheWay();
    await db.order.update({ where: { id }, data: { approvedAt: new Date(Date.now() - 3 * 3_600_000) } }); // accepted 3 hours ago
    const before = await getStarBalance(db, w.customer.id);
    expect((await deliver(d.actor, id, { code: await codeOf(id), feeCollected: true })).ok).toBe(true);
    expect(await getStarBalance(db, w.customer.id)).toBe(before + 10 + 2); // 10 compensation + the usual 2 points per delivered order
    expect(await db.starLedgerEntry.count({ where: { reason: "LATE_COMPENSATION", account: { userId: w.customer.id } } })).toBe(1);
    const sorry = await db.notification.findFirstOrThrow({ where: { userId: w.customer.id, dedupeKey: `late-compensation:${id}` } });
    expect(sorry.title).toContain("آسفين");
    const audit = await db.auditLog.findFirstOrThrow({ where: { entityId: id, action: "DELIVERY_DELIVERED" } });
    expect(audit.after).toMatchObject({ late: true, handoffConfirmed: true });
  });

  it("on time pays nothing, and the admin can switch it off", async () => {
    const { id, d } = await onTheWay();
    expect((await deliver(d.actor, id, { code: await codeOf(id), feeCollected: true })).ok).toBe(true);
    expect(await db.starLedgerEntry.count({ where: { reason: "LATE_COMPENSATION" } })).toBe(0);

    await db.platformSettingVersion.create({ data: { key: "points.late_compensation", value: { v: 0 }, effectiveFrom: past, createdById: "test" } });
    invalidateSettingsCache();
    const late = await onTheWay();
    await db.order.update({ where: { id: late.id }, data: { approvedAt: new Date(Date.now() - 3 * 3_600_000) } });
    expect((await deliver(late.d.actor, late.id, { code: await codeOf(late.id), feeCollected: true })).ok).toBe(true);
    expect(await db.starLedgerEntry.count({ where: { reason: "LATE_COMPENSATION" } })).toBe(0);
  });
});

describe("complaint types and delivery directions", () => {
  beforeEach(async () => {
    await db.$executeRawUnsafe('TRUNCATE "RateLimitHit","Complaint" RESTART IDENTITY CASCADE');
  });

  it("a problem type is enough as a title, a short detail is enough; unknown types are refused", async () => {
    const id = await approvedOrder();
    const r = await fileComplaint(w.customer, { orderId: id, category: "MISSING_ITEM", details: "ناقص بيبسي" });
    expect(r.ok).toBe(true);
    const row = await db.complaint.findFirstOrThrow({ where: { orderId: id } });
    expect(row).toMatchObject({ category: "MISSING_ITEM", subject: "صنف ناقص" });
    expect(await fileComplaint(w.customer, { orderId: id, category: "HACK", details: "xxxxxxxxxxxx" })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    expect(await fileComplaint(w.customer, { orderId: id, details: "قصير" })).toEqual({ ok: false, error: "INVALID_REQUEST" }); // "other" needs a title and more detail
    expect((await fileComplaint(w.customer, { orderId: id, subject: "مشكلة", details: "شرح كفاية للمشكلة دي" })).ok).toBe(true);
    expect((await db.complaint.findFirstOrThrow({ where: { orderId: id, subject: "مشكلة" } })).category).toBe("OTHER");
  });

  it("a landmark and instructions are saved with the address and travel with the order to the driver", async () => {
    const zone = await db.deliveryZone.findFirstOrThrow();
    const made = await createAddress(w.customer, { line: "شارع 10 عمارة 5", landmark: "جنب صيدلية العزبي", notes: "الدور التالت، اتصل قبل ما توصل", zoneId: zone.id });
    if (!made.ok) throw new Error("address");
    expect(await createAddress(w.customer, { line: "شارع 11", landmark: "x".repeat(101), zoneId: zone.id })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    const r = await placeOrder(w.customer, { idempotencyKey: "key-landmark-1", addressId: made.addressId, lines: [{ productId: w.productId, quantity: 1 }] });
    if (!r.ok) throw new Error("order");
    const order = await db.order.findUniqueOrThrow({ where: { id: r.suborderIds[0]! } });
    expect(order.addressSnap).toMatchObject({ landmark: "جنب صيدلية العزبي", notes: "الدور التالت، اتصل قبل ما توصل" });
  });

  it("the customer never pays more than the total they saw", async () => {
    const lines = [{ productId: w.productId, quantity: 1 }];
    expect(await placeOrder(w.customer, { idempotencyKey: "key-total-01", addressId: w.addressId, lines, expectedTotalCents: 6000 })).toMatchObject({ ok: false, error: "TOTAL_CHANGED" }); // 50 + 20 fee = 70
    expect((await placeOrder(w.customer, { idempotencyKey: "key-total-02", addressId: w.addressId, lines, expectedTotalCents: 7000 })).ok).toBe(true);
    expect((await placeOrder(w.customer, { idempotencyKey: "key-total-03", addressId: w.addressId, lines, expectedTotalCents: 9000 })).ok).toBe(true); // cheaper than shown is fine
  });
});

describe("independent Rocket rider settlements", () => {
  const admin: Actor = { id: "finance-admin", role: "ADMIN", isSuperAdmin: false, permissions: ["settlements.manage"] };
  it("freezes the shown 80% quote, separates cash and receivable, settles only once", async () => {
    const { confirmRocketReceipt, deliveryFinanceOverview, myDeliveryEarnings } = await import("@/server/delivery-finance/service");
    const driver = await user("DRIVER");
    const id = await approvedOrder();
    await db.platformSettingVersion.create({ data: { key: "orders.rocket_rider_percent", value: { v: 80 }, effectiveFrom: past, createdById: "test" } });
    invalidateSettingsCache();
    expect((await listBoard(driver)).find(r => r.orderId === id)).toMatchObject({ riderPercent: 80, rocketShareCents: 400 });
    expect(await claimOrder(driver, id, null)).toEqual({ ok: false, error: "RATE_CHANGED" });
    expect(await claimOrder(driver, id, 80)).toEqual({ ok: true });
    const row = await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: id } });
    expect(row).toMatchObject({ rocketRiderPercent: 80, rocketShareCents: 400, rocketSettledAt: null });
    expect(await confirmRocketReceipt(admin, row.id, "test cash")).toBe(false);
    await db.platformSettingVersion.create({ data: { key: "orders.rocket_rider_percent", value: { v: 90 }, effectiveFrom: new Date(Date.now()-1000), createdById: "test" } });
    invalidateSettingsCache();
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    expect((await pickUp(driver, id)).ok).toBe(true);
    expect((await deliver(driver, id, { code: await codeOf(id), feeCollected: true })).ok).toBe(true);
    expect((await myDeliveryEarnings(driver)).open._sum.rocketShareCents).toBe(400);
    const { adminWorkQueue } = await import("@/server/platform/work-queue");
    expect(await adminWorkQueue(admin)).toMatchObject([{ href: "/admin/delivery-finance", count: 1 }]);
    await expect(adminWorkQueue(driver)).rejects.toBeInstanceOf(AuthorizationError);
    expect((await myDeliveryEarnings(await user("DRIVER"))).open._count).toBe(0);
    await expect(confirmRocketReceipt(w.customer, row.id, "test cash")).rejects.toBeInstanceOf(AuthorizationError);
    expect(await confirmRocketReceipt(admin, row.id, " ")).toBe(false);
    const results = await Promise.all([confirmRocketReceipt(admin, row.id, "cash-001"), confirmRocketReceipt(admin, row.id, "cash-002")]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const overview = await deliveryFinanceOverview(admin);
    expect(overview.open._count).toBe(0);
    expect(await adminWorkQueue(admin)).toMatchObject([{ href: "/admin/delivery-finance", count: 0 }]);
    expect(overview.paid._sum.rocketShareCents).toBe(400);
    expect(overview.collected._sum.feeExpectedCents).toBe(2000);
    expect(await db.auditLog.count({ where: { action: "ROCKET_DELIVERY_SHARE_RECEIVED", entityId: row.id } })).toBe(1);
  });

  it("does not charge noncollected deliveries, and never backfills disabled or shop-assigned deliveries", async () => {
    const { confirmRocketReceipt, deliveryFinanceOverview } = await import("@/server/delivery-finance/service");
    const driver = await user("DRIVER");
    const legacyId = await approvedOrder();
    expect((await claimOrder(driver, legacyId)).ok).toBe(true);
    expect((await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: legacyId } })).rocketShareCents).toBeNull();
    await db.platformSettingVersion.create({ data: { key: "orders.rocket_rider_percent", value: { v: 80 }, effectiveFrom: past, createdById: "test" } });
    invalidateSettingsCache();
    const id = await approvedOrder();
    expect((await claimOrder(driver, id, 80)).ok).toBe(true);
    await advanceOrder(w.owner, id, "PREPARING");
    await advanceOrder(w.owner, id, "READY");
    expect((await pickUp(driver, id)).ok).toBe(true);
    expect((await deliver(driver, id, { code: await codeOf(id), feeCollected: false, note: "not collected" })).ok).toBe(true);
    const row = await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: id } });
    expect(await confirmRocketReceipt(admin, row.id, "cash pending")).toBe(false);
    expect((await deliveryFinanceOverview(admin)).reviewCount).toBe(1);
    expect((await deliveryFinanceOverview(admin)).open._count).toBe(0);
    const shopDriver = await user("DRIVER");
    const shopDriverRow = await db.driver.create({ data: { userId: shopDriver.id, merchantId: w.shopId } });
    const ownId = await approvedOrder();
    expect((await assignDriver(w.owner, ownId, shopDriverRow.id)).ok).toBe(true);
    expect((await db.deliveryRecord.findUniqueOrThrow({ where: { orderId: ownId } })).rocketShareCents).toBeNull();
  });
});

describe("three distinct active delivery customers", () => {
  it("serializes claims for the last slot and frees capacity after release", async () => {
    const d = await user("DRIVER");
    const zone = await db.deliveryZone.findFirstOrThrow();
    const first = await approvedOrder();
    const again = await approvedOrder();
    const next = async () => {
      const customer = await user("CUSTOMER");
      await give(customer.id,20);
      const address = await db.address.create({data:{userId:customer.id,zoneId:zone.id,line:"شارع ١٢"}});
      w = {...w, customer, addressId:address.id};
      return approvedOrder();
    };
    const second = await next(), third = await next(), fourth = await next();
    expect(await claimOrder(d,first)).toEqual({ok:true});
    expect(await claimOrder(d,second)).toEqual({ok:true});
    const results = await Promise.all([claimOrder(d,third),claimOrder(d,fourth)]);
    expect(results.filter(r=>r.ok)).toHaveLength(1);
    expect(results).toContainEqual({ok:false,error:"CAPACITY"});
    expect(await claimOrder(d,again)).toEqual({ok:true});
    const pending = results[0]!.ok ? fourth : third;
    expect(await releaseOrder(d,first)).toEqual({ok:true});
    expect(await claimOrder(d,pending)).toEqual({ok:false,error:"CAPACITY"});
    expect(await releaseOrder(d,second)).toEqual({ok:true});
    expect(await claimOrder(d,pending)).toEqual({ok:true});
  });
});
