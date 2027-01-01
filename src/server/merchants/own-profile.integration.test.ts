import sharp from "sharp";
import { alwaysOpenWeek, emptyWeek } from "@/lib/catalog/opening-hours";
/**
 * Merchant's own profile extras (real PostgreSQL):  DATABASE_URL=... npm run test:integration
 * WARNING: they TRUNCATE tables (including "User"). Use a throwaway database.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth/permissions";
import { AuthorizationError } from "@/server/errors";
import { readOwnShopImage, saveOwnMerchant, uploadOwnShopImage } from "./service";

process.env.APP_URL ??= "http://localhost:3000";
process.env.SESSION_SECRET ??= "s".repeat(48);
process.env.DATA_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString("base64");

let n = 0;
async function merchant() {
  n += 1;
  const u = await db.user.create({ data: { phone: `+2012${String(n).padStart(8, "0")}`, name: "Owner", passwordHash: "x", role: "MERCHANT", status: "ACTIVE", phoneVerifiedAt: new Date() } });
  return { u, actor: { id: u.id, role: "MERCHANT", isSuperAdmin: false, permissions: [] } as Actor };
}
const base = { name: "مطعم التجربة", description: "مشويات", businessType: "restaurant", phone: "", address: "", lat: "", lng: "" };
const png = () => sharp({ create: { width: 100, height: 100, channels: 3, background: "#ffaa00" } }).png().toBuffer();

beforeEach(async () => {
  await db.$executeRawUnsafe('TRUNCATE "AuditLog","RateLimitHit","Merchant","BusinessType","User" RESTART IDENTITY CASCADE');
  await db.businessType.create({ data: { code: "restaurant", nameAr: "مطعم" } });
});

describe("merchant's own profile", () => {
  it("defaults new shops to a full 24-hour week and preserves explicitly edited hours", async () => {
    const { actor, u } = await merchant();
    expect(await saveOwnMerchant(actor, base, null)).toEqual({ ok: true, created: true });
    expect((await db.merchant.findUniqueOrThrow({ where: { ownerId: u.id } })).openingHours).toEqual(alwaysOpenWeek());
    const changed = { ...alwaysOpenWeek(), "5": [] };
    expect((await saveOwnMerchant(actor, base, changed)).ok).toBe(true);
    expect((await saveOwnMerchant(actor, base, null)).ok).toBe(true);
    expect((await db.merchant.findUniqueOrThrow({ where: { ownerId: u.id } })).openingHours).toEqual(changed);
    expect((await saveOwnMerchant(actor, base, emptyWeek())).ok).toBe(true);
    expect((await db.merchant.findUniqueOrThrow({ where: { ownerId: u.id } })).openingHours).toEqual(emptyWeek());
  });
  it("saves and clears WhatsApp, extra phones and social links, and rejects bad links", async () => {
    const { actor, u } = await merchant();
    expect(await saveOwnMerchant(actor, base, null)).toEqual({ ok: true, created: true });

    const bad = await saveOwnMerchant(actor, base, null, { facebook: "https://evil.example/page", whatsapp: "123" });
    expect(bad.ok).toBe(false);

    expect(await saveOwnMerchant(actor, base, null, { whatsapp: "01012345678", phones: "0223456789\n01112345678", instagram: "https://instagram.com/rocket" })).toEqual({ ok: true, created: false });
    let shop = await db.merchant.findUniqueOrThrow({ where: { ownerId: u.id } });
    expect(shop.contactPhones).toEqual(["0223456789", "+201112345678"]);
    expect(shop.socialLinks).toEqual({ whatsapp: "+201012345678", instagram: "https://instagram.com/rocket" });

    await saveOwnMerchant(actor, base, null, { phones: "" });
    shop = await db.merchant.findUniqueOrThrow({ where: { ownerId: u.id } });
    expect(shop.contactPhones).toEqual([]);
    expect(shop.socialLinks).toBeNull();
  });

  it("lets the owner upload and read back their shop picture, only an image, only when editable", async () => {
    const { actor, u } = await merchant();
    expect(await uploadOwnShopImage(actor, await png())).toEqual({ ok: false, error: "NO_SHOP" });
    await saveOwnMerchant(actor, base, null);

    expect(await uploadOwnShopImage(actor, new Uint8Array(64))).toEqual({ ok: false, error: "INVALID_FILE" });
    expect(await uploadOwnShopImage(actor, await png())).toEqual({ ok: true });
    const image = await readOwnShopImage(actor);
    expect(image?.contentType).toBe("image/webp");
    expect(await sharp(image!.bytes).metadata()).toMatchObject({ width: 960, height: 540 });
    expect(image!.bytes.length).toBeLessThanOrEqual(180 * 1024);
    expect(await db.auditLog.count({ where: { action: "MERCHANT_IMAGE_SET" } })).toBe(1);

    await db.merchant.update({ where: { ownerId: u.id }, data: { status: "SUSPENDED" } });
    expect(await uploadOwnShopImage(actor, await png())).toEqual({ ok: false, error: "LOCKED" });

    const customer: Actor = { id: "c1", role: "CUSTOMER", isSuperAdmin: false, permissions: [] };
    await expect(uploadOwnShopImage(customer, await png())).rejects.toBeInstanceOf(AuthorizationError);
  });
});
