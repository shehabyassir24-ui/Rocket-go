/**
 * Admin controls added for launch: delete accounts, set a shop's subscription, add drivers with a vehicle type.
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { DEFAULT_MEMBERSHIP_PLANS } from "@/lib/memberships/rules";
import type { SessionUser } from "@/server/auth/session";
import { createDriverByAdmin, listAllDrivers } from "@/server/drivers/service";
import { AuthorizationError } from "@/server/errors";
import { setMembershipByAdmin } from "@/server/memberships/service";
import { deleteUserAccount } from "@/server/users/service";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for integration tests");

const admin: Actor = { id: "admin-1", role: "ADMIN", isSuperAdmin: false, permissions: ["users.manage", "users.view", "merchants.review"] };
const viewer: Actor = { id: "admin-2", role: "ADMIN", isSuperAdmin: false, permissions: ["users.view"] };
const subscribed = async (merchantId: string) => {
  const m = await db.membership.findUnique({ where: { merchantId } });
  return m !== null && m.expiresAt.getTime() > Date.now();
};
const session = (a: Actor): SessionUser => ({ sessionId: "s", user: { id: a.id, name: "A", phone: "+201000000099", role: "ADMIN", isSuperAdmin: a.isSuperAdmin, permissions: [...a.permissions] } });

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "Membership","MembershipPlan","Notification","AuditLog","Driver","StarAccount","Session","Merchant","BusinessType","User" RESTART IDENTITY CASCADE');
  await db.businessType.create({ data: { code: "restaurant", nameAr: "مطعم" } });
  for (const [i, p] of DEFAULT_MEMBERSHIP_PLANS.entries()) await db.membershipPlan.create({ data: { ...p, sortOrder: i } });
});

describe("admin adds drivers", () => {
  it("creates an active platform driver with the chosen vehicle; only with users.manage; phone is unique", async () => {
    const r = await createDriverByAdmin(admin, { name: "حسن", phone: "01012345678", password: "Driver-pass-2026", vehicleType: "TUKTUK" });
    expect(r.ok).toBe(true);
    const d = await db.driver.findFirstOrThrow({ include: { user: true } });
    expect(d).toMatchObject({ vehicleType: "TUKTUK", merchantId: null, isActive: true });
    expect(d.user).toMatchObject({ role: "DRIVER", status: "ACTIVE", phone: "+201012345678" });
    expect(await createDriverByAdmin(admin, { name: "تاني", phone: "01012345678", password: "Driver-pass-2026" })).toEqual({ ok: false, error: "PHONE_IN_USE" });
    expect(await createDriverByAdmin(admin, { name: "x", phone: "01012345679", password: "Driver-pass-2026", vehicleType: "PLANE" as never })).toEqual({ ok: false, error: "INVALID_REQUEST" });
    await expect(createDriverByAdmin(viewer, { name: "حسن", phone: "01112345678", password: "Driver-pass-2026" })).rejects.toBeInstanceOf(AuthorizationError);
    expect((await listAllDrivers(viewer)).map((x) => x.vehicleType)).toEqual(["TUKTUK"]);
  });
});

describe("admin deletes accounts", () => {
  it("empties personal data, frees the phone, blocks sign-in and hides the shop", async () => {
    const u = await db.user.create({ data: { phone: "+201055555555", email: "m@example.com", name: "تاجر", passwordHash: "x", role: "MERCHANT", status: "ACTIVE" } });
    const shop = await db.merchant.create({ data: { ownerId: u.id, name: "محل", businessType: "restaurant", status: "APPROVED" } });
    await deleteUserAccount(session(admin), u.id, "طلب صاحب الحساب", "unknown");
    const after = await db.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after).toMatchObject({ name: "حساب محذوف", email: null, status: "SUSPENDED" });
    expect(after.phone).not.toBe("+201055555555");
    expect(after.deletedAt).not.toBeNull();
    expect(after.passwordHash).not.toBe("x");
    expect((await db.merchant.findUniqueOrThrow({ where: { id: shop.id } })).status).toBe("SUSPENDED");
    expect(await db.auditLog.count({ where: { action: "USER_DELETED", entityId: u.id } })).toBe(1);
    // the number can sign up again
    await db.user.create({ data: { phone: "+201055555555", name: "جديد", passwordHash: "x", role: "CUSTOMER" } });
  });

  it("never deletes the main admin, the actor itself, or without permission", async () => {
    const boss = await db.user.create({ data: { phone: "+201066666666", name: "Boss", passwordHash: "x", role: "ADMIN", status: "ACTIVE", isSuperAdmin: true } });
    const c = await db.user.create({ data: { phone: "+201077777777", name: "C", passwordHash: "x", role: "CUSTOMER", status: "ACTIVE" } });
    await expect(deleteUserAccount(session(admin), boss.id, "سبب كافي", "unknown")).rejects.toBeInstanceOf(AuthorizationError);
    await expect(deleteUserAccount(session(viewer), c.id, "سبب كافي", "unknown")).rejects.toBeInstanceOf(AuthorizationError);
    await expect(deleteUserAccount(session({ ...admin, id: c.id }), c.id, "سبب كافي", "unknown")).rejects.toBeInstanceOf(AuthorizationError);
    expect((await db.user.findUniqueOrThrow({ where: { id: c.id } })).deletedAt).toBeNull();
  });
});

describe("admin sets a shop's subscription", () => {
  it("sets plan and length, lists or hides the shop, updates the tier, audits", async () => {
    const u = await db.user.create({ data: { phone: "+201088888888", name: "M", passwordHash: "x", role: "MERCHANT", status: "ACTIVE" } });
    const shop = await db.merchant.create({ data: { ownerId: u.id, name: "محل", businessType: "restaurant", status: "APPROVED" } });
    expect(await subscribed(shop.id)).toBe(false);
    expect(await setMembershipByAdmin(admin, shop.id, "premium_yearly", 365)).toEqual({ ok: true });
    expect(await subscribed(shop.id)).toBe(true);
    expect((await db.merchant.findUniqueOrThrow({ where: { id: shop.id } })).tier).toBe("BUSINESS");
    expect(await setMembershipByAdmin(admin, shop.id, "plus", 0)).toEqual({ ok: true });
    expect(await subscribed(shop.id)).toBe(false);
    expect((await db.merchant.findUniqueOrThrow({ where: { id: shop.id } })).tier).toBe("REGULAR");
    expect(await setMembershipByAdmin(admin, shop.id, "nope", 30)).toEqual({ ok: false, error: "PLAN_NOT_FOUND" });
    await expect(setMembershipByAdmin(viewer, shop.id, "plus", 30)).rejects.toBeInstanceOf(AuthorizationError);
    expect(await db.auditLog.count({ where: { action: "MEMBERSHIP_SET_BY_ADMIN" } })).toBe(2);
  });
});
