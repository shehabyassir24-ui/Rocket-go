import type { RepairStatus } from "@prisma/client";

export const repairLabels: Record<RepairStatus, string> = {
  REQUESTED: "طلب استلام", RECEIVED: "تم استلام الجهاز", QUOTED: "بانتظار موافقة العميل",
  APPROVED: "تمت الموافقة", IN_REPAIR: "قيد الصيانة", RETURN_REQUESTED: "طلب إرجاع بدون إصلاح",
  READY: "جاهز للتسليم", RETURNED: "تم تسليم الجهاز", CANCELLED: "ملغي قبل الاستلام",
};

export function canOfferRepair(shop: { businessType: string; phoneRepairEnabled: boolean }) {
  return shop.businessType === "phone_repair" || (shop.businessType === "phones" && shop.phoneRepairEnabled);
}

/** Exact Egyptian pounds -> integer piastres, zero is valid for a free repair. */
export function repairMoney(value: string): number | null {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) return null;
  const [pounds, fraction = ""] = value.split(".");
  const cents = Number(pounds) * 100 + Number(fraction.padEnd(2, "0"));
  return cents <= 100_000_000 ? cents : null;
}

export function repairDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value ? d : null;
}

export function activeReturnTrip(status: string | null | undefined) {
  return status != null && status !== "CANCELLED";
}
