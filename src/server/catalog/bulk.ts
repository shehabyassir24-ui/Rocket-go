import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { bulkSchema, validateRows, type RowProblem } from "@/lib/catalog/bulk";
import { normalizeBarcode, validateProductInput } from "@/lib/catalog/product-input";
import { requireOwnApprovedMerchant } from "./products";
import { subscribedMerchantWhere } from "@/server/memberships/active";

type Result = { ok: true; created: number; updated: number } | { ok: false; problems: RowProblem[] };
class BulkConflict extends Error {}

export async function saveCatalogBatch(actor: Actor, raw: unknown): Promise<Result> {
  await requireOwnApprovedMerchant(actor, db);
  const input = bulkSchema.safeParse(raw);
  if (!input.success) return { ok: false, problems: [{ row: 0, message: "بيانات غير صحيحة أو أكثر من 1000 منتج." }] };
  const rows = input.data.rows;
  const problems = validateRows(rows);
  if (problems.length) return { ok: false, problems };
  try {
    return await db.$transaction(async (tx): Promise<Result> => {
      const shop = await requireOwnApprovedMerchant(actor, tx);
      // Serialize competing bulk imports for one shop and reject stale edits, not last-write-wins.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${"catalog:" + shop.id})::bigint)`;
      const categoryIds = [...new Set(rows.map(r => r.categoryId))];
      const categories = new Set((await tx.category.findMany({ where: {
        id: { in: categoryIds }, isActive: true, archivedAt: null,
        OR: [{ parentId: null }, { parent: { isActive: true, archivedAt: null } }],
      }, select: { id: true } })).map(c => c.id));
      const existing = await tx.product.findMany({ where: { merchantId: shop.id }, select: { id: true, nameAr: true, categoryId: true, barcode: true, archivedAt: true, updatedAt: true } });
      const byId = new Map(existing.map(p => [p.id, p]));
      const byCode = new Map(existing.filter(p => p.barcode).map(p => [p.barcode!, p]));
      const nameKey = (name: string, category: string) => category + "\u0000" + name.toLowerCase().trim();
      const names = new Set(existing.filter(p => !p.archivedAt).map(p => nameKey(p.nameAr, p.categoryId)));
      const updates: { id: string; version: string; nameAr: string; description: string | null; priceCents: number; categoryId: string; isAvailable: boolean; barcode: string | null; stockQuantity: number | null }[] = [];
      const creates: Prisma.ProductCreateManyInput[] = [];
      rows.forEach((row, i) => {
        const add = (message: string) => problems.push({ row: i + 1, message });
        const parsed = validateProductInput(row);
        if (!parsed.ok) { add("بيانات غير صحيحة."); return; }
        const v = { ...parsed.value, barcode: parsed.value.barcode ?? null, stockQuantity: parsed.value.stockQuantity ?? null };
        const current = row.id ? byId.get(row.id) : null;
        if (row.id && (!current || current.archivedAt || current.updatedAt.toISOString() !== row.version)) { add("المنتج غير موجود أو تغيّر مؤخرًا؛ حدّث القائمة."); return; }
        if (!categories.has(row.categoryId) && current?.categoryId !== row.categoryId) { add("اختر تصنيفًا متاحًا."); return; }
        const duplicate = v.barcode && byCode.get(v.barcode);
        if (duplicate && duplicate.id !== row.id) { add("الباركود مستخدم بالفعل؛ عدّل المنتج الموجود بدل إضافته مرة أخرى."); return; }
        if (row.id) updates.push({ id: row.id, version: row.version!, ...v });
        else {
          const k = nameKey(v.nameAr, v.categoryId);
          if (names.has(k)) { add("يوجد منتج بنفس الاسم والتصنيف. عدّله من الكتالوج أو ميّز الاسم."); return; }
          names.add(k);
          creates.push({ merchantId: shop.id, ...v });
        }
      });
      if (problems.length) return { ok: false, problems };
      if (updates.length) {
        // One parameterized update instead of hundreds of round trips. Owner and optimistic version checked in SQL.
        const changed = await tx.$executeRaw`
          UPDATE "Product" p SET "nameAr" = r."nameAr", "description" = r.description,
             "priceCents" = r."priceCents", "categoryId" = r."categoryId", "isAvailable" = r."isAvailable",
             "barcode" = r.barcode, "stockQuantity" = r."stockQuantity", "updatedAt" = GREATEST(clock_timestamp() AT TIME ZONE 'UTC', p."updatedAt" + interval '1 millisecond')
          FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS r(
             id text, version text, "nameAr" text, description text, "priceCents" integer,
             "categoryId" text, "isAvailable" boolean, barcode text, "stockQuantity" integer)
          WHERE p.id = r.id AND p."merchantId" = ${shop.id} AND p."archivedAt" IS NULL
          AND p."updatedAt" = (r.version::timestamptz AT TIME ZONE 'UTC')`;
        if (changed !== updates.length) throw new BulkConflict();
      }
      if (creates.length) await tx.product.createMany({ data: creates });
      await writeAudit({ actorId: actor.id, action: "CATALOG_BATCH_SAVED", entityType: "Merchant", entityId: shop.id,
        after: { created: creates.length, updated: updates.length, ids: updates.map(r => r.id) } }, tx);
      return { ok: true, created: creates.length, updated: updates.length };
    }, { timeout: 30000 });
  } catch (error) {
    if (error instanceof BulkConflict || error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2010", "P2034"].includes(error.code)) {
      return { ok: false, problems: [{ row: 0, message: "البيانات تغيّرت أو يوجد باركود مكرر. لم يُحفظ أي تغيير؛ حدّث القائمة وراجعها." }] };
    }
    throw error;
  }
}

/** Only own or already public product names; never expose another shop's stock or unpublished data. */
export async function lookupCatalogBarcode(actor: Actor, input: string) {
  const shop = await requireOwnApprovedMerchant(actor, db);
  const barcode = normalizeBarcode(input);
  const own = await db.product.findFirst({ where: { merchantId: shop.id, barcode }, select: { id: true, archivedAt: true } });
  if (own) return { ownId: own.id, archived: !!own.archivedAt, name: null };
  const other = await db.product.findFirst({ where: {
    barcode, archivedAt: null, isAvailable: true, merchant: { status: "APPROVED", owner: { status: "ACTIVE" }, ...subscribedMerchantWhere() },
    category: { isActive: true, archivedAt: null, OR: [{ parentId: null }, { parent: { isActive: true, archivedAt: null } }] },
  }, select: { nameAr: true } });
  return { ownId: null, archived: false, name: other?.nameAr ?? null };
}
