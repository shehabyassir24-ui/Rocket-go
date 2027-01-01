/**
 * «مطلوب» (real PostgreSQL):  DATABASE_URL=... npm run test:integration
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { dispatchAlerts, setAlerts } from "@/server/notifications/whatsapp";
import { getThread, sendMessage } from "@/server/chat/direct";
import type { Actor } from "@/lib/auth/permissions";
import { invalidateSettingsCache } from "@/lib/settings";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { reviewMerchant } from "@/server/merchants/service";
import { getOrderForActor } from "@/server/orders/read";
import { cancelOrder } from "@/server/orders/lifecycle";
import { applyStarMove } from "@/server/stars/ledger";
import { subscribeShop } from "@/test/subscribe";
import {
  acceptWantedOffer,
  closeWanted,
  countWantedForShop,
  createWantedRequest,
  createDirectRequest,
  getMyWanted,
  getWantedForShop,
  hideWantedByAdmin,
  listMyWanted,
  listPublicWanted,
  listWantedBoard,
  readWantedImage,
  reopenWanted,
  setWantedImage,
  submitWantedOffer,
  withdrawWantedOffer,
} from "./service";

process.env.APP_URL ??= "http://localhost:3000";
process.env.SESSION_SECRET ??= "s".repeat(48);
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");

const past = new Date(Date.now() - 86_400_000);
const admin: Actor = { id: "admin-1", role: "ADMIN", isSuperAdmin: true, permissions: [] };
let n = 0;

async function user(role: "CUSTOMER" | "MERCHANT"): Promise<Actor> {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2016${String(n).padStart(8, "0")}`, name: `U${n} Family`, passwordHash: "x", role, status: "ACTIVE", phoneVerifiedAt: new Date() } });
  await db.$transaction((tx) => applyStarMove(tx, { userId: u.id, amount: 20, reason: "PURCHASE", idempotencyKey: `seed:${u.id}` }));
  return { id: u.id, role, isSuperAdmin: false, permissions: [] };
}

async function shop(owner: Actor, type = "parts", name = `shop${n}`) {
  const s = await db.merchant.create({ data: { ownerId: owner.id, name, businessType: type, status: "APPROVED" } });
  await subscribeShop(db, s.id);
  return s;
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137]);

beforeEach(async () => {
  await db.$executeRawUnsafe(
    'TRUNCATE "WantedOffer","WantedRequest","ParentOrder","Order","StarLedgerEntry","StarAccount","PlatformSettingVersion","CommissionRate","DeliveryFeeVersion","DeliveryZone","Address","RateLimitHit","Notification","AuditLog","Merchant","BusinessType","User" RESTART IDENTITY CASCADE',
  );
  await db.businessType.createMany({ data: [{ code: "parts", nameAr: "قطع غيار" }, { code: "restaurant", nameAr: "مطعم" }] });
  await db.commissionRate.createMany({ data: [{ tier: "REGULAR", basisPoints: 0, effectiveFrom: past, createdById: "t" }, { tier: "BUSINESS", basisPoints: 0, effectiveFrom: past, createdById: "t" }] });
  await db.platformSettingVersion.create({ data: { key: "orders.merchant_response_minutes", value: { v: 30 }, effectiveFrom: past, createdById: "test" } });
  invalidateSettingsCache();
});

async function world() {
  const customer = await user("CUSTOMER");
  const zone = await db.deliveryZone.create({ data: { name: "مدينة نصر" } });
  const address = await db.address.create({ data: { userId: customer.id, line: "شارع عباس العقاد", zoneId: zone.id } });
  const ownerA = await user("MERCHANT");
  const ownerB = await user("MERCHANT");
  const ownerFood = await user("MERCHANT");
  const a = await shop(ownerA, "parts", "قطع غيار الأمل");
  const b = await shop(ownerB, "parts", "الحرية للسيارات");
  await shop(ownerFood, "restaurant");
  return { customer, address, ownerA, ownerB, ownerFood, a, b };
}

describe("«مطلوب» requests", () => {
  it("validates, hides contact info, notifies matching shops and shows on the public list without the customer", async () => {
    const w = await world();
    expect(await createWantedRequest(w.customer, { title: "x" })).toMatchObject({ ok: false, field: "title" });
    expect(await createWantedRequest(w.customer, { title: "فلتر زيت", quantity: 0 })).toMatchObject({ ok: false, field: "quantity" });
    expect(await createWantedRequest(w.customer, { title: "فلتر زيت", description: "كلمني 01012345678" })).toEqual({ ok: false, error: "CONTACT_INFO" });
    await expect(createWantedRequest(w.ownerA, { title: "فلتر زيت" })).rejects.toBeInstanceOf(AuthorizationError);

    const r = await createWantedRequest(w.customer, { title: "فلتر زيت كورولا 2016", quantity: 2, businessType: "parts", addressId: w.address.id });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const row = await db.wantedRequest.findUniqueOrThrow({ where: { id: r.id } });
    expect(row.areaLabel).toBe("مدينة نصر"); // the area only, never the street
    expect(await db.notification.count({ where: { type: "WANTED_NEW" } })).toBe(2); // the two parts shops, not the restaurant
    expect(await db.notification.count({ where: { type: "WANTED_NEW", userId: w.ownerFood.id } })).toBe(0);

    const pub = await listPublicWanted();
    expect(pub).toHaveLength(1);
    expect(JSON.stringify(pub)).not.toContain(w.customer.id);
    expect(pub[0]).toMatchObject({ title: "فلتر زيت كورولا 2016", areaLabel: "مدينة نصر", offerCount: 0 });

    expect(await setWantedImage(w.customer, r.id, new Uint8Array([1, 2, 3]))).toEqual({ ok: false, error: "INVALID_FILE" });
    const stranger = await user("CUSTOMER");
    await expect(setWantedImage(stranger, r.id, PNG)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("offers, comparison, accept → a normal order; others declined; shops never see each other's prices", async () => {
    const w = await world();
    const r = await createWantedRequest(w.customer, { title: "طرمبة بنزين", businessType: "parts" });
    if (!r.ok) throw new Error("create failed");

    expect(await submitWantedOffer(w.ownerA, r.id, { priceEgp: "abc", deliveryFeeEgp: 30, prepMinutes: 60 })).toMatchObject({ ok: false, field: "priceEgp" });
    expect(await submitWantedOffer(w.ownerA, r.id, { priceEgp: 900, deliveryFeeEgp: 30, prepMinutes: 60, note: "واتساب 01099999999" })).toEqual({ ok: false, error: "CONTACT_INFO" });
    const offerA = await submitWantedOffer(w.ownerA, r.id, { priceEgp: 950, deliveryFeeEgp: 30, prepMinutes: 60, note: "أصلي ياباني" });
    const offerB = await submitWantedOffer(w.ownerB, r.id, { priceEgp: "850", deliveryFeeEgp: "50", prepMinutes: 1440 });
    expect(offerA).toMatchObject({ ok: true, updated: false });
    if (!offerA.ok || !offerB.ok) throw new Error("offers failed");
    expect(await submitWantedOffer(w.ownerA, r.id, { priceEgp: 880, deliveryFeeEgp: 30, prepMinutes: 60 })).toMatchObject({ ok: true, updated: true }); // edit
    expect(await db.notification.count({ where: { userId: w.customer.id, type: "WANTED_OFFER" } })).toBe(3);

    const forB = await getWantedForShop(w.ownerB, r.id);
    expect(forB.offerCount).toBe(2);
    expect(JSON.stringify(forB)).not.toContain("88000"); // A's price is not shown to B

    const mine = await getMyWanted(w.customer, r.id);
    expect(mine.offers.map((o) => [o.merchantName, o.totalCents, o.badges])).toEqual([
      ["الحرية للسيارات", 90_000, ["cheapest"]],
      ["قطع غيار الأمل", 91_000, ["fastest"]],
    ]);

    const stranger = await user("CUSTOMER");
    await expect(acceptWantedOffer(stranger, { offerId: offerA.offerId, addressId: w.address.id })).rejects.toBeInstanceOf(NotFoundError);
    const strangerAddress = await db.address.create({ data: { userId: stranger.id, line: "x" } });
    expect(await acceptWantedOffer(w.customer, { offerId: offerA.offerId, addressId: strangerAddress.id })).toEqual({ ok: false, error: "ADDRESS_NOT_FOUND" });

    const accepted = await acceptWantedOffer(w.customer, { offerId: offerA.offerId, addressId: w.address.id });
    expect(accepted).toMatchObject({ ok: true, replayed: false });
    if (!accepted.ok) return;
    expect(await acceptWantedOffer(w.customer, { offerId: offerA.offerId, addressId: w.address.id })).toEqual({ ok: true, parentOrderId: accepted.parentOrderId, replayed: true });
    expect(await acceptWantedOffer(w.customer, { offerId: offerB.offerId, addressId: w.address.id })).toEqual({ ok: false, error: "NOT_OPEN" });

    const order = await db.order.findFirstOrThrow({ where: { parentOrderId: accepted.parentOrderId }, include: { items: true } });
    expect(order).toMatchObject({ merchantId: w.a.id, subtotalCents: 88_000, deliveryFeeCents: 3_000, totalCents: 91_000, orderStatus: "AWAITING_PAYMENT" });
    expect(order.items).toMatchObject([{ productId: null, nameSnapshot: "طرمبة بنزين", lineTotalCents: 88_000 }]);
    expect(await getOrderForActor(w.ownerA, order.id)).toBeTruthy(); // the shop sees it like any order
    expect((await db.wantedOffer.findUniqueOrThrow({ where: { id: offerB.offerId } })).status).toBe("DECLINED");
    expect(await db.notification.count({ where: { userId: w.ownerB.id, type: "WANTED_DECLINED" } })).toBe(1);
    expect(await db.notification.count({ where: { userId: w.ownerA.id, type: "WANTED_ACCEPTED" } })).toBe(1);
    expect(await listPublicWanted()).toHaveLength(0); // fulfilled: off the Wanted list
    expect((await listMyWanted(w.customer))[0]).toMatchObject({ status: "FULFILLED", parentOrderId: accepted.parentOrderId });

    // The order is cancelled → the customer can put the request back and pick another shop.
    expect(await reopenWanted(w.customer, r.id)).toEqual({ ok: false, error: "INVALID_REQUEST" });
    await cancelOrder(w.customer, order.id, "غيرت رأيي");
    expect((await getMyWanted(w.customer, r.id)).orderCancelled).toBe(true);
    expect(await reopenWanted(w.customer, r.id)).toEqual({ ok: true });
    expect(await listPublicWanted()).toHaveLength(1);
  });

  it("a shop that joins later sees unanswered requests, is told about them, and can still offer", async () => {
    const w = await world();
    const old = await createWantedRequest(w.customer, { title: "مراية جانبية لانسر 2010", businessType: "parts" });
    if (!old.ok) throw new Error("create failed");
    await db.wantedRequest.update({ where: { id: old.id }, data: { createdAt: new Date(Date.now() - 3 * 86_400_000) } });

    expect((await listWantedBoard(w.ownerA, "unanswered")).items.map((i) => i.id)).toEqual([old.id]);
    expect(await countWantedForShop(w.a.id, "parts")).toEqual({ open: 1, unanswered: 1 });
    expect((await listPublicWanted({ unansweredOnly: true }))).toHaveLength(1);

    // A brand-new parts shop gets approved → it is told there are requests waiting for it.
    const newOwner = await user("MERCHANT");
    const fresh = await db.merchant.create({ data: { ownerId: newOwner.id, name: "مخزن الشروق", businessType: "parts", status: "PENDING_REVIEW" } });
    expect((await reviewMerchant(admin, fresh.id, "APPROVE")).ok).toBe(true);
    const told = await db.notification.findFirstOrThrow({ where: { userId: newOwner.id, type: "WANTED_WAITING" } });
    expect(told.title).toContain("1");

    const late = await submitWantedOffer(newOwner, old.id, { priceEgp: 1200, deliveryFeeEgp: 0, prepMinutes: 120 });
    expect(late.ok).toBe(true);
    const n1 = await db.notification.findFirstOrThrow({ where: { userId: w.customer.id, type: "WANTED_OFFER" } });
    expect(n1.title).toContain("أخيراً");
    expect((await listWantedBoard(w.ownerA, "unanswered")).items).toHaveLength(0);
    expect((await listWantedBoard(newOwner, "offered")).items[0]!.myOffer).toMatchObject({ priceCents: 120_000, status: "PENDING" });

    expect(await withdrawWantedOffer(newOwner, old.id)).toEqual({ ok: true });
    expect(await withdrawWantedOffer(newOwner, old.id)).toEqual({ ok: false, error: "OFFER_NOT_AVAILABLE" });
  });

  it("expiry, closing, admin hiding, and the photo's visibility", async () => {
    const w = await world();
    const r = await createWantedRequest(w.customer, { title: "كتاب نادر طبعة قديمة" });
    if (!r.ok) throw new Error("create failed");
    expect(await setWantedImage(w.customer, r.id, PNG)).toEqual({ ok: true });
    expect(await readWantedImage(null, r.id)).toMatchObject({ contentType: "image/png" }); // public while on the list

    await db.wantedRequest.update({ where: { id: r.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await submitWantedOffer(w.ownerA, r.id, { priceEgp: 100, deliveryFeeEgp: 0, prepMinutes: 60 })).toEqual({ ok: false, error: "EXPIRED" });
    expect(await listPublicWanted()).toHaveLength(0);
    expect(await readWantedImage(null, r.id)).toBeNull(); // no longer public
    expect(await readWantedImage(w.customer, r.id)).toMatchObject({ contentType: "image/png" }); // still the customer's
    expect((await listMyWanted(w.customer))[0]!.expired).toBe(true);
    expect(await reopenWanted(w.customer, r.id)).toEqual({ ok: true });
    expect(await listPublicWanted()).toHaveLength(1);

    const offer = await submitWantedOffer(w.ownerA, r.id, { priceEgp: 100, deliveryFeeEgp: 0, prepMinutes: 60 });
    expect(offer.ok).toBe(true);
    expect(await closeWanted(w.customer, r.id)).toEqual({ ok: true });
    expect(await db.wantedOffer.count({ where: { status: "DECLINED" } })).toBe(1);

    const bad = await createWantedRequest(w.customer, { title: "حاجة ممنوعة" });
    if (!bad.ok) throw new Error("create failed");
    await expect(hideWantedByAdmin({ ...admin, isSuperAdmin: false, permissions: ["users.view"] }, bad.id)).rejects.toBeInstanceOf(AuthorizationError);
    expect(await hideWantedByAdmin(admin, bad.id)).toEqual({ ok: true });
    expect(await listPublicWanted()).toHaveLength(0);
    await expect(getMyWanted(w.customer, bad.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(await reopenWanted(w.customer, bad.id).catch((e) => e)).toBeInstanceOf(NotFoundError); // a hidden request stays hidden
  });
});

describe("private shop requests", () => {
  const body = "محتاج فلتر زيت والتوصيل للتفتيش";
  const key = "unique-direct-key-123";
  const quote = { priceEgp: "100", deliveryFeeEgp: 10, prepMinutes: 15 };

  it("keeps messages, offers and images between the selected shop and customer, then converts a reviewed quote once", async () => {
    const w = await world();
    const other = await user("CUSTOMER");
    await db.membership.update({ where: { merchantId: w.a.id }, data: { trialEndsAt: new Date(Date.now() + 86_400_000) } });
    await db.$transaction(tx => applyStarMove(tx, { userId: w.ownerA.id, amount: -20, reason: "PURCHASE", idempotencyKey: "trial-wanted-drain" }));
    const r = await createDirectRequest(w.customer, w.a.id, body, key);
    if (!r.ok) throw Error(r.error);
    expect(await createDirectRequest(w.customer, w.a.id, body, key)).toEqual(r);
    expect(await db.merchantAlert.count()).toBe(0);
    expect(await db.notification.findMany()).toMatchObject([{ userId: w.ownerA.id, data: { href: `/merchant/wanted/${r.id}` } }]);
    expect(await listPublicWanted()).toEqual([]);
    expect((await listWantedBoard(w.ownerB, "all")).items).toEqual([]);
    expect((await countWantedForShop(w.b.id, "parts")).open).toBe(0);
    expect((await listWantedBoard(w.ownerA, "direct")).items).toMatchObject([{ id: r.id, direct: true }]);
    await expect(getWantedForShop(w.ownerB, r.id)).rejects.toBeInstanceOf(NotFoundError);
    await expect(submitWantedOffer(w.ownerB, r.id, quote)).rejects.toBeInstanceOf(NotFoundError);
    await expect(getMyWanted(other, r.id)).rejects.toBeInstanceOf(NotFoundError);
    for (const stranger of [other, w.ownerB, admin]) {
      await expect(getThread(stranger, r.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(sendMessage(stranger, r.id, "hello")).rejects.toBeInstanceOf(NotFoundError);
    }
    expect((await setWantedImage(w.customer, r.id, PNG)).ok).toBe(true);
    expect(await readWantedImage(null, r.id)).toBeNull();
    expect(await readWantedImage(w.ownerB, r.id)).toBeNull();
    expect(await readWantedImage(w.ownerA, r.id)).not.toBeNull();
    expect((await getThread(w.ownerA, r.id)).messages).toMatchObject([{ body, mine: false }]);
    expect(await sendMessage(w.ownerA, r.id, "موجود")).toEqual({ ok: true });
    expect((await getThread(w.customer, r.id)).messages).toMatchObject([{ read: true }, { body: "موجود" }]);
    const offer = await submitWantedOffer(w.ownerA, r.id, quote);
    if (!offer.ok) throw Error(offer.error);
    const input = { offerId: offer.offerId, addressId: w.address.id };
    expect(await acceptWantedOffer(w.customer, { ...input, version: "old" })).toMatchObject({ ok: false, error: "OFFER_NOT_AVAILABLE" });
    const version = (await getMyWanted(w.customer, r.id)).offers[0]!.updatedAt.toISOString();
    const placed = await acceptWantedOffer(w.customer, { ...input, version });
    expect(placed.ok).toBe(true);
    expect(await acceptWantedOffer(w.customer, { ...input, version })).toMatchObject({ ok: true, replayed: true });
    expect(await db.order.findMany()).toMatchObject([{ merchantId: w.a.id, totalCents: 11000, merchantTrialFeeWaived: true, commissionCents: 0 }]);
    const shopDetail = await getWantedForShop(w.ownerA, r.id);
    expect(shopDetail.orderId).toBe((await db.order.findFirstOrThrow()).id);
    expect(await sendMessage(w.customer, r.id, "تعديل")).toMatchObject({ error: "CLOSED" });
  });

  it("does not confuse public posts with a shop chat or fall back to broadcasting", async () => {
    const w = await world();
    const post = await createWantedRequest(w.customer, { title: body });
    if (!post.ok) throw Error(post.error);
    await expect(getThread(w.customer, post.id)).rejects.toBeInstanceOf(NotFoundError);
    expect((await createDirectRequest(w.customer, "", body, key)).ok).toBe(false);
    expect((await createDirectRequest(w.customer, "no-shop", body, key)).ok).toBe(false);
    expect((await listPublicWanted()).length).toBe(1);
  });

  it("claims once, sends a URL suffix only, retries transient rejection and respects opt-out", async () => {
    const w = await world();
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429 })).mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("WHATSAPP_TOKEN", "test");
    vi.stubEnv("WHATSAPP_GRAPH_VERSION", "v23.0");
    vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "1234");
    vi.stubEnv("WHATSAPP_TEMPLATE", "rocket_shop_activity");
    try {
      await db.user.update({ where: { id: w.ownerA.id }, data: { phone: "+201012345678" } });
      expect(await setAlerts(w.ownerA, true)).toBe(true);
      const r = await createDirectRequest(w.customer, w.a.id, body, key);
      if (!r.ok) throw Error(r.error);
      await createDirectRequest(w.customer, w.a.id, body, key);
      await Promise.all([dispatchAlerts(), dispatchAlerts()]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const sent = fetchMock.mock.calls[0]![1].body;
      expect(sent).not.toContain(body);
      expect(JSON.parse(sent)).toMatchObject({ to: "201012345678", template: { components: [{ parameters: [{ text: `wanted-${r.id}` }] }] } });
      expect(await db.merchantAlert.count({ where: { lastError: "HTTP_429", dueAt: { not: null } } })).toBe(1);
      await db.merchantAlert.updateMany({ data: { dueAt: past } });
      await dispatchAlerts();
      expect(await db.merchantAlert.count({ where: { acceptedAt: { not: null } } })).toBe(1);
      await createDirectRequest(w.customer, w.a.id, body, key + "2");
      await setAlerts(w.ownerA, false);
      await dispatchAlerts();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(await db.merchantAlert.count({ where: { lastError: "SKIPPED" } })).toBe(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
