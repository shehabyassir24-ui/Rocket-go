import "server-only";
import { db } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { hasPermission, type Actor } from "@/lib/auth/permissions";
import { parsePoint } from "@/lib/geo-point";
import { notifyInTx } from "@/server/notifications/service";
import { z } from "zod";
import { activeReturnTrip } from "@/lib/repairs/rules";
import type { CourierStatus, Prisma } from "@prisma/client";

export const courierLabels: Record<CourierStatus, string> = {
  REQUESTED: "في انتظار مراجعة التغطية والسعر", QUOTED: "عرض سعر", ACCEPTED: "تم قبول السعر", ASSIGNED: "تم تعيين مندوب", PICKED_UP: "تم الاستلام", DELIVERED: "تم التسليم والتحصيل", CANCELLED: "ملغي",
};
type Result = { ok: true; id: string } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });
const STALE = "حالة الطلب اتغيّرت أو الطلب مش متاح. حدّث الصفحة.";
const canRequest = (a: Actor) => a.role === "CUSTOMER" || a.role === "MERCHANT";

async function notifyDispatch(tx: Prisma.TransactionClient, id: string, number: number, state: "REQUESTED" | "ACCEPTED" | "CANCELLED") {
  const admins = await tx.user.findMany({ where: { role: "ADMIN", status: "ACTIVE", OR: [{ isSuperAdmin: true }, { admin: { some: { permission: "settings.manage" } } }] }, select: { id: true } });
  await notifyInTx(tx, ...admins.map(a => ({ userId: a.id, type: "COURIER_UPDATE", title: "مشوار روكيت #" + number, body: courierLabels[state], data: { href: "/admin/courier" }, dedupeKey: `courier-admin:${id}:${state}:${a.id}` })));
}

const requestSchema = z.object({
  pickup: z.string().trim().min(5).max(200), dropoff: z.string().trim().min(5).max(200), detail: z.string().trim().min(3).max(300),
  pickupLat: z.string().max(32), pickupLng: z.string().max(32), dropoffLat: z.string().max(32), dropoffLng: z.string().max(32),
});
export async function createTrip(actor: Actor, input: unknown): Promise<Result> {
  return createTripInternal(actor, input);
}

/** The shop pickup is authoritative, not supplied by the customer. Normal quote/dispatch still applies. */
export async function createRepairReturn(actor: Actor, repairId: string, input: { dropoff: string; dropoffLat: string; dropoffLng: string }): Promise<Result> {
  if (actor.role !== "CUSTOMER" || !repairId || repairId.length > 64) return fail(STALE);
  return createTripInternal(actor, { pickup: "عنوان المحل", detail: "إرجاع جهاز", pickupLat: "", pickupLng: "", ...input }, repairId);
}

async function createTripInternal(actor: Actor, input: unknown, repairId?: string): Promise<Result> {
  if (!canRequest(actor)) return fail("الخدمة للعملاء والتجار.");
  const r = requestSchema.safeParse(input);
  if (!r.success) return fail("راجع العنوانين وتفاصيل المشوار.");
  const x = r.data;
  const a = parsePoint(x.pickupLat, x.pickupLng), b = parsePoint(x.dropoffLat, x.dropoffLng);
  if (!a.ok || !b.ok) return fail("راجع الموقع الجغرافي في العنوانين.");
  return db.$transaction(async tx => {
    // Serializable transaction protects the open-request cap under concurrent creates.
    const user = await tx.user.findUnique({ where: { id: actor.id }, select: { status: true } });
    if (user?.status !== "ACTIVE") return fail("الحساب غير متاح.");
    const open = await tx.courierTrip.count({ where: { userId: actor.id, status: { in: ["REQUESTED", "QUOTED", "ACCEPTED", "ASSIGNED", "PICKED_UP"] } } });
    if (open >= 10) return fail("عندك 10 مشاوير مفتوحة. خلّص أو الغي مشوار أولاً.");
    const repair = repairId ? await tx.repairTicket.findFirst({
      where: { id: repairId, customerId: actor.id, status: "READY" },
      include: { merchant: { select: { name: true, address: true, lat: true, lng: true } }, courierTrip: { select: { status: true } } },
    }) : null;
    if (repairId && (!repair || activeReturnTrip(repair.courierTrip?.status))) return fail("الجهاز مش جاهز أو فيه مشوار تسليم قائم.");
    if (repair && !repair.merchant.address?.trim()) return fail("عنوان المحل غير مكتمل. اطلب من المحل تحديث عنوانه.");
    const trip = await tx.courierTrip.create({ data: {
      userId: actor.id,
      pickup: repair ? (repair.merchant.name + " - " + repair.merchant.address).slice(0, 200) : x.pickup,
      dropoff: x.dropoff, detail: repair ? "إرجاع جهاز صيانة #" + repair.number + " — رسوم المشوار فقط" : x.detail,
      pickupLat: repair ? repair.merchant.lat : a.point?.lat, pickupLng: repair ? repair.merchant.lng : a.point?.lng,
      dropoffLat: b.point?.lat, dropoffLng: b.point?.lng,
    } });
    if (repair) {
      await tx.repairTicket.update({ where: { id: repair.id }, data: { courierTripId: trip.id } });
      await writeAudit({ actorId: actor.id, action: "REPAIR_RETURN_REQUESTED", entityType: "RepairTicket", entityId: repair.id, after: { courierTripId: trip.id } }, tx);
    }
    await notifyDispatch(tx, trip.id, trip.number, "REQUESTED");
    await writeAudit({ actorId: actor.id, action: "COURIER_REQUESTED", entityType: "CourierTrip", entityId: trip.id }, tx);
    return { ok: true as const, id: trip.id };
  }, { isolationLevel: "Serializable" }).catch((e: unknown) => {
    if (typeof e === "object" && e && "code" in e && e.code === "P2034") return fail("فيه طلب تاني بيتحفظ. راجع مشاويرك وحاول تاني.");
    throw e;
  });
}

export async function respondTrip(actor: Actor, id: string, action: "accept" | "cancel", price?: number): Promise<Result> {
  if (!canRequest(actor)) return fail(STALE);
  return db.$transaction(async tx => {
    const before = await tx.courierTrip.findFirst({ where: { id, userId: actor.id } });
    if (!before) return fail(STALE);
    const accept = action === "accept";
    if (accept && (before.status !== "QUOTED" || before.priceCents !== price || !price)) return fail(STALE);
    if (!accept && !["REQUESTED", "QUOTED"].includes(before.status)) return fail("اتواصل مع دعم روكيت لإلغاء المشوار بعد قبول السعر.");
    const status = accept ? "ACCEPTED" : "CANCELLED";
    const changed = await tx.courierTrip.updateMany({ where: { id, userId: actor.id, status: before.status, priceCents: before.priceCents }, data: { status } });
    if (!changed.count) return fail(STALE);
    await notifyDispatch(tx, id, before.number, status);
    await writeAudit({ actorId: actor.id, action: "COURIER_" + status, entityType: "CourierTrip", entityId: id }, tx);
    return { ok: true, id };
  });
}

export async function manageTrip(actor: Actor, id: string, input: { action: string; price?: number; rider?: number; driver?: string; confirmed?: boolean }): Promise<Result> {
  if (!hasPermission(actor, "settings.manage")) return fail(STALE);
  return db.$transaction(async tx => {
    const trip = await tx.courierTrip.findUnique({ where: { id } });
    if (!trip) return fail(STALE);
    const action = input.action;
    let status: CourierStatus;
    let extra: Prisma.CourierTripUpdateManyMutationInput = {};
    if (action === "quote" && trip.status === "REQUESTED") {
      const { price, rider } = input;
      if (!Number.isInteger(price) || price! < 1000 || price! > 1000000 || !Number.isInteger(rider) || rider! < 0 || rider! > price!) return fail("السعر من 10 جنيه إلى 10,000 جنيه. مستحق المندوب لا يتجاوز السعر.");
      status = "QUOTED"; extra = { priceCents: price, riderCents: rider };
    } else if (action === "assign" && trip.status === "ACCEPTED") {
      const name = input.driver?.trim();
      if (!name || name.length > 80) return fail("اكتب اسم المندوب الذي نسقت معه المشوار.");
      status = "ASSIGNED"; extra = { driverLabel: name };
    } else if (action === "pickup" && trip.status === "ASSIGNED" && input.confirmed) status = "PICKED_UP";
    else if (action === "deliver" && trip.status === "PICKED_UP" && input.confirmed) {
      status = "DELIVERED"; extra = { collectedAt: new Date() };
    } else if (action === "cancel" && ["REQUESTED", "QUOTED", "ACCEPTED", "ASSIGNED"].includes(trip.status) && input.confirmed) status = "CANCELLED";
    else return fail(STALE);
    const changed = await tx.courierTrip.updateMany({ where: { id, status: trip.status }, data: { status, ...extra } });
    if (!changed.count) return fail(STALE);
    if (status === "DELIVERED") {
      const repair = await tx.repairTicket.findUnique({ where: { courierTripId: id }, include: { merchant: { select: { ownerId: true } } } });
      if (repair && repair.status === "READY") {
        await tx.repairTicket.update({ where: { id: repair.id }, data: { status: "RETURNED", returnedAt: new Date() } });
        await notifyInTx(tx, { userId: repair.merchant.ownerId, type: "REPAIR_UPDATE", title: "تم تسليم الجهاز #" + repair.number, body: "تم تأكيد تسليم الجهاز للعميل عبر مشاوير روكيت.", data: { href: "/merchant/repairs" }, dedupeKey: "repair-courier-return:" + id });
        await writeAudit({ actorId: actor.id, action: "REPAIR_RETURNED", entityType: "RepairTicket", entityId: repair.id, after: { courierTripId: id } }, tx);
      }
    }
    await notifyInTx(tx, { userId: trip.userId, type: "COURIER_UPDATE", title: "مشوار روكيت #" + trip.number, body: courierLabels[status], data: { href: "/courier" }, dedupeKey: `courier:${id}:${status}` });
    await writeAudit({ actorId: actor.id, action: "COURIER_" + status, entityType: "CourierTrip", entityId: id, before: { status: trip.status }, after: { status, ...(action === "quote" ? { price: input.price, rider: input.rider } : {}) } }, tx);
    return { ok: true, id };
  });
}
