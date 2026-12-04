/**
 * "ادعي صاحبك" invites and saved shops (real PostgreSQL). WARNING: TRUNCATEs tables (including "User").
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { registerAccount } from "@/server/auth/auth-service";
import { setEmailSenderForTests } from "@/server/auth/email-sender";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { isFavoriteShop, listFavoriteShopIds, toggleFavoriteShop } from "@/server/favorites/service";
import { findReferrer, getOrCreateReferralCode, normalizeReferralCode, referralSummary, settleReferralOnDelivery } from "@/server/referrals/service";

process.env.APP_URL ??= "http://localhost:3000";
process.env.SESSION_SECRET ??= "s".repeat(48);
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

let n = 0;
async function person(role: "CUSTOMER" | "MERCHANT" | "DRIVER", extra: Record<string, unknown> = {}): Promise<Actor> {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2016${String(n).padStart(8, "0")}`, name: `صاحب ${n}`, passwordHash: "x", role, status: "ACTIVE", ...extra } });
  return { id: u.id, role, isSuperAdmin: false, permissions: [] };
}
const balance = async (userId: string) => (await db.starAccount.findUnique({ where: { userId } }))?.balance ?? 0;
const deliver = (customerId: string, id = `order-${customerId}`) => db.$transaction((tx) => settleReferralOnDelivery(tx, { id, customerId }, "system"));

beforeEach(async () => {
  setEmailSenderForTests({ send: async () => undefined });
  await db.$executeRawUnsafe('TRUNCATE "FavoriteShop","StarLedgerEntry","StarAccount","EmailCode","Notification","RateLimitHit","AuditLog","Merchant","User" RESTART IDENTITY CASCADE');
});
afterEach(() => setEmailSenderForTests(undefined));

describe("invite codes", () => {
  it("are short, readable, stable per customer, and only an active customer's code counts", async () => {
    const c = await person("CUSTOMER");
    const code = await getOrCreateReferralCode(c.id);
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(await getOrCreateReferralCode(c.id)).toBe(code);
    expect(normalizeReferralCode(` ${code.toLowerCase()} `)).toBe(code);
    expect(normalizeReferralCode("ABC")).toBeNull();
    expect(await findReferrer(code.toLowerCase())).toEqual({ id: c.id });
    await db.user.update({ where: { id: c.id }, data: { status: "SUSPENDED" } });
    expect(await findReferrer(code)).toBeNull();
  });

  it("links a new customer to the inviter at sign-up; bad codes and shop sign-ups are ignored", async () => {
    const inviter = await person("CUSTOMER");
    const code = await getOrCreateReferralCode(inviter.id);
    const base = { password: "Sturdy-pass-91", name: "جديد" };
    await registerAccount({ ...base, phone: "+201011111111", email: "a@example.com", role: "CUSTOMER", referralCode: code }, "unknown");
    await registerAccount({ ...base, phone: "+201022222222", email: "b@example.com", role: "CUSTOMER", referralCode: "ZZZZZZ" }, "unknown");
    await registerAccount({ ...base, phone: "+201033333333", email: "c@example.com", role: "MERCHANT", referralCode: code }, "unknown");
    const by = async (phone: string) => (await db.user.findUniqueOrThrow({ where: { phone } })).referredById;
    expect(await by("+201011111111")).toBe(inviter.id);
    expect(await by("+201022222222")).toBeNull();
    expect(await by("+201033333333")).toBeNull();
  });
});

describe("invite rewards", () => {
  it("pays both sides once, on the first delivered order, and notifies them", async () => {
    const inviter = await person("CUSTOMER");
    const friend = await person("CUSTOMER", { referredById: inviter.id });
    await deliver(friend.id, "o1");
    await deliver(friend.id, "o2"); // a second order pays nothing more
    expect(await balance(friend.id)).toBe(20);
    expect(await balance(inviter.id)).toBe(20);
    expect(await db.notification.count({ where: { userId: { in: [friend.id, inviter.id] } } })).toBe(2);
    expect(await referralSummary(inviter.id)).toMatchObject({ joined: 1, rewarded: 1, pointsEarned: 20, bonus: 20 });
  });

  it("pays nothing without an inviter, and only the newcomer when the inviter's account is no longer active", async () => {
    const loner = await person("CUSTOMER");
    await deliver(loner.id);
    expect(await balance(loner.id)).toBe(0);
    const gone = await person("CUSTOMER", { status: "SUSPENDED" });
    const friend = await person("CUSTOMER", { referredById: gone.id });
    await deliver(friend.id);
    expect(await balance(friend.id)).toBe(20);
    expect(await balance(gone.id)).toBe(0);
  });

  it("stops rewarding an inviter after the monthly limit", async () => {
    const inviter = await person("CUSTOMER");
    for (let i = 0; i < 11; i += 1) {
      const f = await person("CUSTOMER", { referredById: inviter.id });
      await deliver(f.id);
    }
    expect(await balance(inviter.id)).toBe(200); // 10 × 20, the 11th friend still gets their own bonus
  });
});

describe("favorite shops", () => {
  it("a customer saves and removes shops; others cannot; unknown shops are refused", async () => {
    const c = await person("CUSTOMER");
    const owner = await person("MERCHANT");
    await db.businessType.upsert({ where: { code: "restaurant" }, update: {}, create: { code: "restaurant", nameAr: "مطعم" } });
    const shop = await db.merchant.create({ data: { ownerId: owner.id, name: "S", businessType: "restaurant", status: "APPROVED" } });
    expect(await toggleFavoriteShop(c, shop.id)).toEqual({ favorite: true });
    expect(await isFavoriteShop(c.id, shop.id)).toBe(true);
    expect(await listFavoriteShopIds(c)).toEqual([shop.id]);
    expect(await toggleFavoriteShop(c, shop.id)).toEqual({ favorite: false });
    expect(await listFavoriteShopIds(c)).toEqual([]);
    await expect(toggleFavoriteShop(c, "nope")).rejects.toBeInstanceOf(NotFoundError);
    await expect(toggleFavoriteShop(owner, shop.id)).rejects.toBeInstanceOf(AuthorizationError);
  });
});
