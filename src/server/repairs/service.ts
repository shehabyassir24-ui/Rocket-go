import "server-only";
import type { Prisma, RepairStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import type { Actor } from "@/lib/auth/permissions";
import { subscribedMerchantWhere } from "@/server/memberships/active";
import { notifyInTx } from "@/server/notifications/service";
import { activeReturnTrip, canOfferRepair, repairDate, repairLabels, repairMoney } from "@/lib/repairs/rules";

type Result = { ok: true; id: string } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });
const STALE = "الطلب غير متاح أو حالته اتغيّرت. حدّث الصفحة.";
const validId = (id: string) => id.length > 0 && id.length <= 64;
const text = (s: string, min: number, max: number) => s.length >= min && s.length <= max;
const visible = () => ({ status: "APPROVED", owner: { status: "ACTIVE" }, businessTypeRef: { isActive: true }, ...subscribedMerchantWhere(), OR: [{ businessType: "phone_repair" }, { businessType: "phones", phoneRepairEnabled: true }] }) satisfies Prisma.MerchantWhereInput;
const customerHref = "/account/repairs";
const merchantHref = "/merchant/repairs";

export async function getRepairShop(id: string) {
  if (!validId(id)) return null;
  return db.merchant.findFirst({ where: { id, ...visible() }, select: { id: true, name: true, address: true, businessType: true } });
}

export async function enableRepair(actor: Actor, enabled: boolean): Promise<Result> {
  if (actor.role !== "MERCHANT") return fail(STALE);
  return db.$transaction(async tx => {
    const shop = await tx.merchant.findFirst({ where: { ownerId: actor.id, status: "APPROVED", businessType: "phones", owner: { status: "ACTIVE" } }, select: { id: true } });
    if (!shop) return fail("الخيار لمحل موبايلات معتمد فقط.");
    await tx.merchant.update({ where: { id: shop.id }, data: { phoneRepairEnabled: enabled } });
    await writeAudit({ actorId: actor.id, action: "PHONE_REPAIR_VISIBILITY", entityType: "Merchant", entityId: shop.id, after: { enabled } }, tx);
    return { ok: true, id: shop.id };
  });
}

export async function requestRepair(actor: Actor, shopId: string, input: { device: string; issue: string; deviceValue: string }): Promise<Result> {
  if (actor.role !== "CUSTOMER" || !validId(shopId)) return fail(STALE);
  const device = input.device.trim(), issue = input.issue.trim(), raw = input.deviceValue.trim();
  const deviceValueCents = raw ? repairMoney(raw) : null;
  if (!text(device, 2, 100) || !text(issue, 3, 1000) || (raw && deviceValueCents === null)) return fail("راجع نوع الجهاز والعطل وقيمته التقديرية.");
  return db.$transaction(async tx => {
    const customer = await tx.user.findFirst({ where: { id: actor.id, role: "CUSTOMER", status: "ACTIVE" }, select: { id: true } });
    const shop = await tx.merchant.findFirst({ where: { id: shopId, ...visible() }, select: { id: true, ownerId: true } });
    if (!shop || !customer) return fail("خدمة الصيانة غير متاحة حالياً.");
    const open = await tx.repairTicket.count({ where: { customerId: actor.id, status: { notIn: ["RETURNED", "CANCELLED"] } } });
    if (open >= 10) return fail("عندك 10 أجهزة قيد المتابعة. أغلق أحد الطلبات أولاً.");
    const row = await tx.repairTicket.create({ data: { customerId: actor.id, merchantId: shop.id, device, issue, deviceValueCents } });
    await notifyInTx(tx, { userId: shop.ownerId, type: "REPAIR_UPDATE", title: "طلب صيانة جديد #" + row.number, body: "راجع طلب الجهاز وأكّد الاستلام الفعلي.", data: { href: merchantHref }, dedupeKey: "repair:" + row.id + ":REQUESTED" });
    await writeAudit({ actorId: actor.id, action: "REPAIR_REQUESTED", entityType: "RepairTicket", entityId: row.id }, tx);
    return { ok: true as const, id: row.id };
  }, { isolationLevel: "Serializable" }).catch((e: unknown) => {
    if (typeof e === "object" && e && "code" in e && e.code === "P2034") return fail("طلب تاني بيتحفظ. حاول مرة أخرى.");
    throw e;
  });
}

type Update = { op: string; condition?: string; diagnosis?: string; price?: string; date?: string; report?: string; expectedCost?: string; revision?: string };

export async function updateRepair(actor: Actor, id: string, input: Update): Promise<Result> {
  if (!validId(id) || (actor.role !== "MERCHANT" && actor.role !== "CUSTOMER")) return fail(STALE);
  const merchant = actor.role === "MERCHANT";
  return db.$transaction(async tx => {
    const row = await tx.repairTicket.findFirst({
      where: { id, ...(merchant ? { merchant: { ownerId: actor.id, status: "APPROVED", owner: { status: "ACTIVE" } } } : { customerId: actor.id, customer: { status: "ACTIVE" } }) },
      include: { merchant: { select: { ownerId: true } }, courierTrip: { select: { status: true } } },
    });
    if (!row) return fail(STALE);
    const { status: before } = row;
    const op = input.op;
    let status: RepairStatus;
    let data: Prisma.RepairTicketUpdateManyMutationInput = {};
    if (merchant && op === "receive" && before === "REQUESTED") {
      const condition = (input.condition ?? "").trim();
      if (!text(condition, 3, 1000)) return fail("اكتب حالة الجهاز وملحقاته وقت الاستلام.");
      status = "RECEIVED"; data = { intakeCondition: condition, receivedAt: new Date() };
    } else if (merchant && op === "quote" && (before === "RECEIVED" || before === "QUOTED")) {
      const diagnosis = (input.diagnosis ?? "").trim(), price = repairMoney(input.price ?? ""), date = repairDate(input.date ?? "");
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
      const today = ["year", "month", "day"].map(k => parts.find(p => p.type === k)?.value).join("-");
      if (!text(diagnosis, 3, 1500) || price === null || date === null || date.toISOString().slice(0,10) < today) return fail("اكتب التشخيص والتكلفة وموعد مستقبلي أو اليوم.");
      status = "QUOTED"; data = { diagnosis, repairCostCents: price, expectedReadyOn: date };
    } else if (!merchant && op === "approve" && before === "QUOTED") {
      if (row.repairCostCents === null || input.expectedCost !== String(row.repairCostCents) || input.revision !== row.updatedAt.toISOString()) return fail(STALE);
      status = "APPROVED"; data = { approvedAt: new Date() };
    } else if (!merchant && op === "return_without_repair" && (before === "RECEIVED" || before === "QUOTED")) {
      status = "RETURN_REQUESTED"; data = { repairCostCents: null, expectedReadyOn: null };
    } else if (merchant && op === "start" && before === "APPROVED") status = "IN_REPAIR";
    else if (merchant && op === "ready" && (before === "IN_REPAIR" || before === "RETURN_REQUESTED")) {
      const report = (input.report ?? "").trim();
      if (!text(report, 3, 4000)) return fail("اكتب التقرير النهائي وحالة الجهاز.");
      status = "READY"; data = { report };
    } else if (merchant && op === "return" && before === "READY" && !activeReturnTrip(row.courierTrip?.status)) {
      status = "RETURNED"; data = { returnedAt: new Date() };
    } else if (op === "cancel" && before === "REQUESTED") status = "CANCELLED";
    else return fail(STALE);

    const changed = await tx.repairTicket.updateMany({ where: { id, status: before, updatedAt: row.updatedAt, courierTripId: row.courierTripId }, data: { ...data, status } });
    if (!changed.count) return fail(STALE);
    await notifyInTx(tx, { userId: merchant ? row.customerId : row.merchant.ownerId, type: "REPAIR_UPDATE", title: "صيانة الجهاز #" + row.number, body: repairLabels[status], data: { href: merchant ? customerHref : merchantHref }, dedupeKey: "repair:" + id + ":" + status + ":" + row.updatedAt.toISOString() });
    await writeAudit({ actorId: actor.id, action: "REPAIR_" + status, entityType: "RepairTicket", entityId: id, before: { status: before }, after: { status, ...(op === "quote" ? { repairCostCents: data.repairCostCents as number } : {}) } }, tx);
    return { ok: true, id };
  });
}

export async function listCustomerRepairs(actor: Actor) {
  if (actor.role !== "CUSTOMER") return [];
  return db.repairTicket.findMany({ where: { customerId: actor.id }, orderBy: { createdAt: "desc" }, take: 100,
    include: { merchant: { select: { name: true, address: true } }, courierTrip: { select: { number: true, status: true, priceCents: true } } } });
}

export async function listMerchantRepairs(actor: Actor) {
  if (actor.role !== "MERCHANT") return [];
  return db.repairTicket.findMany({ where: { merchant: { ownerId: actor.id, status: "APPROVED" } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 150,
    include: { customer: { select: { name: true } }, courierTrip: { select: { number: true, status: true, priceCents: true } } } });
}

export { canOfferRepair };
