/** Synthetic launch QA only. Never run this against a shared/production database. */
import { PrismaClient, type Role, type Prisma } from "@prisma/client";
import { writeFile } from "node:fs/promises";
import { hashPassword } from "../../src/lib/auth/password";
import { encryptSecret, parseEncryptionKey } from "../../src/lib/auth/secret-box";
import { alwaysOpenWeek } from "../../src/lib/catalog/opening-hours";
import { subscribeShop } from "../../src/test/subscribe";

const url = new URL(process.env.DATABASE_URL ?? "");
if (process.env.ROCKET_QA !== "1" || !["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_e2e_test")) throw new Error("Refusing non-disposable QA database");
const password = process.env.QA_PASSWORD;
const totp = process.env.QA_TOTP_HEX;
const key = process.env.DATA_ENCRYPTION_KEY;
if (!password || !totp || !key) throw new Error("Missing QA-only credentials");
const db = new PrismaClient();
async function main() {
  if (await db.user.count() !== 0) throw new Error("QA database must contain no users");
  const hash = await hashPassword(password!);
  const now = new Date();
  const past = new Date(now.getTime() - 86400000);
  async function account(role: Role, name: string, roleKey: string, number: number) {
    return db.user.create({ data: {
      role, name, phone: `+20100000${String(number).padStart(4, "0")}`, email: `${roleKey}@rocket-qa.example`,
      passwordHash: hash, status: "ACTIVE", emailVerifiedAt: now, phoneVerifiedAt: now,
      ...(role === "ADMIN" ? { isSuperAdmin: true, totpSecretEnc: encryptSecret(parseEncryptionKey(key!), Buffer.from(totp!, "hex")) } : {}),
    } });
  }
  const customer = await account("CUSTOMER", "عميل الاختبار", "customer", 101);
  const outsider = await account("CUSTOMER", "عميل مستقل", "outsider", 102);
  const merchant = await account("MERCHANT", "تاجر الاختبار", "merchant", 103);
  const repair = await account("MERCHANT", "فني الاختبار", "repair", 104);
  const pending = await account("MERCHANT", "تاجر جديد تجريبي", "pending", 105);
  const driver = await account("DRIVER", "مندوب الاختبار", "driver", 106);
  const admin = await account("ADMIN", "مشرف الاختبار", "admin", 107);
  const category = await db.category.create({ data: { nameAr: "منتجات اختبار" } });
  const shop = await db.merchant.create({ data: { ownerId: merchant.id, name: "متجر روكيت للاختبار فقط", description: "متجر تجريبي لا يستقبل طلبات حقيقية", businessType: "supermarket", status: "APPROVED", address: "عنوان اصطناعي للتجربة", lat: 31.4, lng: 31.6, openingHours: alwaysOpenWeek() as unknown as Prisma.InputJsonValue } });
  const repairShop = await db.merchant.create({ data: { ownerId: repair.id, name: "صيانة روكيت للاختبار فقط", businessType: "phone_repair", status: "APPROVED", phoneRepairEnabled: true, address: "عنوان اختبار الصيانة فقط", lat: 31.4, lng: 31.6, openingHours: alwaysOpenWeek() as unknown as Prisma.InputJsonValue } });
  await subscribeShop(db, shop.id); await subscribeShop(db, repairShop.id);
  // Both shops are in the free introductory month, deliberately with zero prepaid balance.
  await db.membership.updateMany({ where: { merchantId: { in: [shop.id, repairShop.id] } }, data: { trialEndsAt: new Date(now.getTime() + 30 * 86_400_000) } });
  const product = await db.product.create({ data: { nameAr: "شاي تجريبي", description: "منتج اصطناعي للاختبار", merchantId: shop.id, categoryId: category.id, priceCents: 5000, stockQuantity: 100, barcode: "5901234123457" } });
  await db.driver.create({ data: { userId: driver.id, isActive: true } });
  const zone = await db.deliveryZone.findFirstOrThrow({
    where: { name: "تفتيش كفر سعد", isActive: true },
    include: { fees: { where: { effectiveFrom: { lte: now } }, orderBy: { effectiveFrom: "desc" }, take: 1 } },
  });
  if (zone.fees[0]?.feeCents !== 1000) throw new Error("Expected active EGP 10 Taftish delivery after migration");
  await db.address.create({ data: { userId: customer.id, label: "عنوان الاختبار", line: "شارع تجريبي بدون عنوان حقيقي", zoneId: zone.id, lat: 31.4, lng: 31.6 } });
  await db.address.create({ data: { userId: outsider.id, label: "عنوان مستقل", line: "عنوان اصطناعي آخر", zoneId: zone.id } });
  await db.paymentMethodConfig.update({ where: { code: "instapay" }, data: { isEnabled: true, receiverNumber: "01000000000" } });
  for (const [k,v] of [["orders.merchant_response_minutes",30],["orders.rocket_rider_percent",80]] as const) await db.platformSettingVersion.create({ data: { key: k, value: { v }, effectiveFrom: past, createdById: admin.id } });
  const wanted = await db.wantedRequest.create({ data: { customerId: customer.id, title: "قطعة تجريبية للطلب", businessType: "supermarket", quantity: 1, expiresAt: new Date(Date.now() + 86400000 * 10) } });
  // Values are synthetic and never sent to a real payment or communications provider.
  const users = Object.fromEntries(Object.entries({customer,outsider,merchant,repair,pending,driver,admin}).map(([role,u])=>[role,{id:u.id,email:u.email,phone:u.phone}]));
  await writeFile(process.env.QA_FIXTURE ?? "/tmp/rocket-e2e-fixture.json", JSON.stringify({users,shopId:shop.id,repairShopId:repairShop.id,productId:product.id,categoryId:category.id,wantedId:wanted.id,zoneId:zone.id}));
  console.log("Isolated QA fixtures created: 7 roles/accounts, 2 shops, 1 product, 1 wanted request");
}
main().catch(error => { console.error(error); process.exitCode=1; }).finally(()=>db.$disconnect());
